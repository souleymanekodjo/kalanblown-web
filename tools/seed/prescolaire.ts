import type {
  CandidatExamen,
  Eleve,
  EvaluationDeveloppement,
  EvenementCreche,
  Incident,
  NiveauDeveloppement,
  VoeuxOrientation,
} from '../../src/app/ms-scolarite/util-modeles/modeles';
import { AUJOURDHUI, DEF_CLASSES, TITULAIRES } from './structure';
import { Prng, pad } from './prng';

const MENUS = ['Riz au poisson', 'Tô et sauce gombo', 'Riz sauce arachide', 'Couscous aux légumes', 'Purée de patate douce', 'Bouillie de mil'];
const QUANTITES = ['rien', '¼', '½', '¾', 'tout'];
const HUMEURS = ['Joyeux', 'Calme', 'Fatigué', 'Grincheux', 'Joyeux'];
const ACTIVITES = ['Peinture au doigt', 'Comptines et danses', 'Jeux de construction', 'Motricité au jardin', 'Histoire du griot', 'Pâte à modeler'];

const hm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

export function genererJournalCreche(rng: Prng, eleves: Eleve[], classeDe: Map<string, string>, absentsParJour: Map<string, Set<string>>): EvenementCreche[] {
  const evts: EvenementCreche[] = [];
  let n = 0;
  const ajouter = (e: Omit<EvenementCreche, 'id'>) => evts.push({ id: `ev-cr-${++n}`, ...e });
  for (const c of DEF_CLASSES.filter((x) => x.cycle === 'creche')) {
    const enfants = eleves.filter((e) => classeDe.get(e.id) === c.id);
    for (const date of ['2026-11-19', '2026-11-20', '2026-11-23', AUJOURDHUI]) {
      const absents = absentsParJour.get(`${c.id}|${date}`) ?? new Set();
      const partiel = date === AUJOURDHUI; // 08:40 : seulement les arrivées
      for (const enfant of enfants) {
        if (absents.has(enfant.id)) continue;
        const arrivee = 7 * 60 + 25 + rng.entier(0, 65);
        const accompagnant = rng.choisir(enfant.personnesAutorisees);
        ajouter({ eleveId: enfant.id, date, heure: hm(arrivee), type: 'arrivee', valeur: 'Arrivée', personne: accompagnant?.nom, auteurId: TITULAIRES[c.id] });
        ajouter({ eleveId: enfant.id, date, heure: hm(arrivee + 2), type: 'humeur', valeur: rng.choisir(HUMEURS), auteurId: TITULAIRES[c.id] });
        if (partiel) continue;
        ajouter({ eleveId: enfant.id, date, heure: '09:30', type: 'activite', valeur: rng.choisir(ACTIVITES), auteurId: TITULAIRES[c.id] });
        if (c.niveauId === 'niv-cr2') ajouter({ eleveId: enfant.id, date, heure: '10:00', type: 'biberon', valeur: `${rng.choisir([120, 150, 180, 210])} ml`, auteurId: TITULAIRES[c.id] });
        ajouter({ eleveId: enfant.id, date, heure: '10:30', type: 'change', valeur: 'Change', auteurId: TITULAIRES[c.id] });
        ajouter({ eleveId: enfant.id, date, heure: '12:00', type: 'repas', valeur: rng.choisir(QUANTITES.slice(1)), detail: rng.choisir(MENUS), auteurId: TITULAIRES[c.id] });
        const debutSieste = 12 * 60 + 45 + rng.entier(0, 30);
        ajouter({ eleveId: enfant.id, date, heure: hm(debutSieste), type: 'sieste_debut', valeur: 'Début de sieste', auteurId: TITULAIRES[c.id] });
        ajouter({ eleveId: enfant.id, date, heure: hm(debutSieste + rng.entier(60, 130)), type: 'sieste_fin', valeur: 'Réveil', auteurId: TITULAIRES[c.id] });
        ajouter({ eleveId: enfant.id, date, heure: '15:15', type: 'change', valeur: 'Change', auteurId: TITULAIRES[c.id] });
        if (date !== '2026-11-23' || rng.proba(0.9)) ajouter({ eleveId: enfant.id, date, heure: hm(16 * 60 + rng.entier(0, 40)), type: 'depart', valeur: 'Départ', personne: accompagnant?.nom, auteurId: TITULAIRES[c.id] });
      }
    }
  }
  return evts;
}

const OBSERVATIONS: Record<NiveauDeveloppement, string[]> = {
  acquis: ['Montre une belle aisance.', 'Très à l\'aise, aime partager.', 'Progrès remarquables ce trimestre.'],
  en_cours: ['Progresse bien, à encourager.', 'En bonne voie, demande encore un peu d\'aide.', 'Gagne en confiance chaque semaine.'],
  a_renforcer: ['À accompagner au quotidien.', 'Besoin de repères réguliers.', 'Travail à poursuivre avec la famille.'],
};

export function genererDeveloppement(rng: Prng, eleves: Eleve[], classeDe: Map<string, string>, aptitude: Map<string, number>): EvaluationDeveloppement[] {
  const res: EvaluationDeveloppement[] = [];
  const domaines = ['Langage', 'Motricité', 'Socialisation', 'Autonomie', 'Cognition', 'Émotions'];
  for (const e of eleves) {
    const c = DEF_CLASSES.find((x) => x.id === classeDe.get(e.id))!;
    if (c.cycle !== 'creche' && c.cycle !== 'maternelle') continue;
    if (rng.proba(0.15)) continue; // carnet pas encore renseigné
    for (const d of domaines) {
      const a = (aptitude.get(e.id) ?? 0.5) + rng.normale(0, 0.18);
      const niveau: NiveauDeveloppement = a > 0.62 ? 'acquis' : a > 0.35 ? 'en_cours' : 'a_renforcer';
      res.push({ id: `dev-${e.id}-t1-${d.slice(0, 3)}`, eleveId: e.id, periodeId: 'per-t1', domaine: d, niveau, observation: rng.proba(0.5) ? rng.choisir(OBSERVATIONS[niveau]) : '', auteurId: TITULAIRES[c.id] });
    }
  }
  return res;
}

export function genererIncidents(rng: Prng, eleves: Eleve[], classeDe: Map<string, string>): Incident[] {
  const choisir = (classeId: string) => rng.choisir(eleves.filter((e) => classeDe.get(e.id) === classeId));
  const base: Omit<Incident, 'id' | 'eleveId'>[] = [
    { dateHeure: '2026-11-24T08:10', type: 'Chute légère', lieu: 'Cour de récréation', description: 'Chute en courant, égratignure au genou.', soins: 'Nettoyage et pansement', declarantId: 'mb-sylla', statut: 'declare', signatureDemandee: false },
    { dateHeure: '2026-11-23T10:20', type: 'Fièvre', lieu: 'Salle de classe', description: 'Température à 38,4 °C, enfant abattu.', soins: 'Repos, hydratation, parents appelés', declarantId: 'mb-dembele', statut: 'lu', signatureDemandee: false, famillePrevenueLe: '2026-11-23T10:35', luLe: '2026-11-23T10:50' },
    { dateHeure: '2026-11-20T15:05', type: 'Morsure', lieu: 'Salle de jeux', description: 'Morsure légère au bras lors d\'un jeu.', soins: 'Désinfection, glace', declarantId: 'mb-diakite', statut: 'famille_prevenue', signatureDemandee: true, famillePrevenueLe: '2026-11-20T15:30' },
    { dateHeure: '2026-11-19T11:00', type: 'Petite blessure', lieu: 'Terrain de sport', description: 'Coupure à la main (éclat de bois).', soins: 'Désinfection et pansement', declarantId: 'mb-doumbia', statut: 'clos', signatureDemandee: true, famillePrevenueLe: '2026-11-19T11:20', luLe: '2026-11-19T12:10' },
    { dateHeure: '2026-11-18T09:40', type: 'Malaise', lieu: 'Salle de classe', description: 'Vertige après la gym.', soins: 'Allongé à l\'infirmerie, eau sucrée', declarantId: 'mb-camara', statut: 'lu', signatureDemandee: false, famillePrevenueLe: '2026-11-18T09:55', luLe: '2026-11-18T10:30' },
    { dateHeure: '2026-11-17T14:10', type: 'Bagarre', lieu: 'Cour', description: 'Altercation entre deux élèves.', soins: 'Aucun', declarantId: 'mb-toure', statut: 'famille_prevenue', signatureDemandee: true, famillePrevenueLe: '2026-11-17T15:00', discipline: { faits: 'Coups échangés dans la cour.', mesure: 'convocation', suivi: 'Parents convoqués le 26/11.' } },
    { dateHeure: '2026-11-12T10:10', type: 'Comportement', lieu: 'Salle 14', description: 'Perturbation répétée du cours.', soins: 'Aucun', declarantId: 'mb-ens-maths', statut: 'clos', signatureDemandee: false, famillePrevenueLe: '2026-11-12T12:00', luLe: '2026-11-12T18:00', discipline: { faits: 'Bavardages et refus de consigne.', mesure: 'avertissement', suivi: 'Entretien avec le censeur.' } },
    { dateHeure: '2026-11-10T09:15', type: 'Chute légère', lieu: 'Escalier', description: 'Glissade sans gravité.', soins: 'Aucun', declarantId: 'mb-bagayoko', statut: 'clos', signatureDemandee: false, famillePrevenueLe: '2026-11-10T09:30', luLe: '2026-11-10T09:45' },
  ];
  const classes = ['cls-ma-ps', 'cls-cr-papillons', 'cls-cr-colibris', 'cls-p3a', 'cls-c8a', 'cls-c9b', 'cls-c7a', 'cls-ma-ms'];
  return base.map((b, i) => ({ id: `inc-${pad(i + 1, 3)}`, eleveId: choisir(classes[i]).id, ...b }));
}

export function genererLycee(rng: Prng, eleves: Eleve[], classeDe: Map<string, string>): { voeux: VoeuxOrientation[]; candidats: CandidatExamen[] } {
  const voeux: VoeuxOrientation[] = [];
  const candidats: CandidatExamen[] = [];
  for (const e of eleves) {
    const cls = classeDe.get(e.id);
    if (cls === 'cls-lT-tse') {
      const repondu = rng.proba(0.62);
      voeux.push({ id: `vx-${e.id}`, eleveId: e.id, voeux: repondu ? rng.melanger(['Faculté des sciences et techniques', 'École normale supérieure', 'Faculté de médecine', 'Institut polytechnique rural', 'École d\'ingénieurs', 'Études à l\'étranger']).slice(0, 3) : [], repondule: repondu ? '2026-11-1' + rng.entier(0, 9) : undefined });
      candidats.push({ id: `ca-${e.id}`, eleveId: e.id, examen: 'Bac', dossierComplet: rng.proba(0.8), identiteVerifiee: rng.proba(0.9) });
    } else if (cls === 'cls-l10a') {
      const repondu = rng.proba(0.55);
      voeux.push({ id: `vx-${e.id}`, eleveId: e.id, voeux: repondu ? rng.melanger(['TSE', 'TSExp', 'TSEco']).slice(0, 2) : [], repondule: repondu ? '2026-11-1' + rng.entier(0, 9) : undefined });
    } else if (cls === 'cls-c9a' || cls === 'cls-c9b') {
      candidats.push({ id: `ca-${e.id}`, eleveId: e.id, examen: 'DEF', dossierComplet: rng.proba(0.85), identiteVerifiee: rng.proba(0.92) });
    }
  }
  return { voeux, candidats };
}
