import type { Fonction, Membre } from '../../src/app/ms-scolarite/util-modeles/acces';
import type {
  Affectation,
  AnneeScolaire,
  Classe,
  Creneau,
  CycleConfig,
  Etablissement,
  Frais,
  Matiere,
  MatiereNiveau,
  Niveau,
  Parametres,
  Periode,
  Salle,
} from '../../src/app/ms-scolarite/util-modeles/modeles';
import type { CycleCode } from '../../src/app/ms-scolarite/util-modeles/cycles';
import { FONCTIONS_PAR_DEFAUT } from '../../src/app/ms-scolarite/util-acces/fonctions';
import { Prng } from './prng';

export const ANNEE_ID = 'an-2026';
export const MAINTENANT = '2026-11-24T08:40';
export const AUJOURDHUI = '2026-11-24';
export const MOT_DE_PASSE_DEMO = 'kalanblown';

export const ETABLISSEMENT: Etablissement = {
  id: 'etab-baobabs',
  nom: 'Groupe scolaire privé Les Baobabs',
  nomCourt: 'GS Les Baobabs',
  statut: 'prive_laic',
  numeroAutorisation: 'AUT-2014-0187/MEN',
  ae: 'AE de Bamako Rive Droite',
  cap: 'CAP de Torokorobougou',
  commune: 'Commune V',
  quartier: 'Torokorobougou',
  telephone: '+22320291234',
  email: 'contact@baobabs.example.ml',
  devise: 'Un Peuple – Un But – Une Foi',
  expediteurSms: 'BAOBABS',
  whatsapp: '+22376001122',
};

export const ANNEE: AnneeScolaire = { id: ANNEE_ID, libelle: '2026-2027', debut: '2026-10-01', fin: '2027-06-30', active: true, decoupage: 'trimestres' };

export const PERIODES: Periode[] = [
  { id: 'per-t1', anneeId: ANNEE_ID, ordre: 1, libelle: '1er trimestre', debut: '2026-10-01', fin: '2026-12-11', clotureNotes: '2026-12-04', conseil: '2026-12-10', remiseBulletins: '2026-12-18' },
  { id: 'per-t2', anneeId: ANNEE_ID, ordre: 2, libelle: '2e trimestre', debut: '2027-01-04', fin: '2027-03-26', clotureNotes: '2027-03-19', conseil: '2027-03-25', remiseBulletins: '2027-04-02' },
  { id: 'per-t3', anneeId: ANNEE_ID, ordre: 3, libelle: '3e trimestre', debut: '2027-04-12', fin: '2027-06-30', clotureNotes: '2027-06-18', conseil: '2027-06-24', remiseBulletins: '2027-06-30' },
];

export const CYCLES_CONFIG: CycleConfig[] = [
  { code: 'creche', actif: true },
  { code: 'maternelle', actif: true },
  { code: 'primaire', actif: true },
  { code: 'college', actif: true },
  { code: 'lycee', actif: true, seriesOuvertes: ['TSE', 'TSExp', 'TSEco'] },
];

export const NIVEAUX: Niveau[] = [
  { id: 'niv-cr2', cycle: 'creche', libelle: '2 ans', ordre: 1, ageMin: 2 },
  { id: 'niv-cr3', cycle: 'creche', libelle: '3 ans', ordre: 2, ageMin: 2 },
  { id: 'niv-ma1', cycle: 'maternelle', libelle: 'Petite section', ordre: 1, ageMin: 3 },
  { id: 'niv-ma2', cycle: 'maternelle', libelle: 'Moyenne section', ordre: 2, ageMin: 4 },
  { id: 'niv-ma3', cycle: 'maternelle', libelle: 'Grande section', ordre: 3, ageMin: 5 },
  { id: 'niv-p1', cycle: 'primaire', libelle: '1re année', ordre: 1, ageMin: 6 },
  { id: 'niv-p2', cycle: 'primaire', libelle: '2e année', ordre: 2 },
  { id: 'niv-p3', cycle: 'primaire', libelle: '3e année', ordre: 3 },
  { id: 'niv-p4', cycle: 'primaire', libelle: '4e année', ordre: 4 },
  { id: 'niv-p5', cycle: 'primaire', libelle: '5e année', ordre: 5 },
  { id: 'niv-p6', cycle: 'primaire', libelle: '6e année', ordre: 6 },
  { id: 'niv-c7', cycle: 'college', libelle: '7e année', ordre: 7 },
  { id: 'niv-c8', cycle: 'college', libelle: '8e année', ordre: 8 },
  { id: 'niv-c9', cycle: 'college', libelle: '9e année', ordre: 9, examen: 'DEF' },
  { id: 'niv-l10', cycle: 'lycee', libelle: '10e année', ordre: 10 },
  { id: 'niv-l11', cycle: 'lycee', libelle: '11e année', ordre: 11 },
  { id: 'niv-lT', cycle: 'lycee', libelle: 'Terminale', ordre: 12, examen: 'Bac' },
];

export const SALLES: Salle[] = [
  ...Array.from({ length: 16 }, (_, i): Salle => ({ id: `sal-${i + 1}`, nom: `Salle ${i + 1}`, capacite: 40, type: 'classe' })),
  { id: 'sal-lab', nom: 'Laboratoire', capacite: 35, type: 'laboratoire' },
  { id: 'sal-sport', nom: 'Terrain de sport', capacite: 80, type: 'sport' },
];

interface DefClasse {
  id: string;
  niveauId: string;
  cycle: CycleCode;
  nom: string;
  lettre: string;
  effectif: number;
  capacite: number;
  salle: string;
  serie?: 'TSE';
}

/** 18 classes, 486 élèves (maquettes : effectifs 38 · 92 · 186 · 105 · 65). */
export const DEF_CLASSES: DefClasse[] = [
  { id: 'cls-cr-papillons', niveauId: 'niv-cr2', cycle: 'creche', nom: 'Les Papillons', lettre: '', effectif: 18, capacite: 20, salle: 'sal-1' },
  { id: 'cls-cr-colibris', niveauId: 'niv-cr3', cycle: 'creche', nom: 'Les Colibris', lettre: '', effectif: 20, capacite: 22, salle: 'sal-2' },
  { id: 'cls-ma-ps', niveauId: 'niv-ma1', cycle: 'maternelle', nom: 'Petite section A', lettre: 'A', effectif: 23, capacite: 25, salle: 'sal-3' },
  { id: 'cls-ma-ms', niveauId: 'niv-ma2', cycle: 'maternelle', nom: 'Moyenne section A', lettre: 'A', effectif: 23, capacite: 25, salle: 'sal-4' },
  { id: 'cls-ma-gs-a', niveauId: 'niv-ma3', cycle: 'maternelle', nom: 'Grande section A', lettre: 'A', effectif: 23, capacite: 25, salle: 'sal-5' },
  { id: 'cls-ma-gs-b', niveauId: 'niv-ma3', cycle: 'maternelle', nom: 'Grande section B', lettre: 'B', effectif: 23, capacite: 24, salle: 'sal-6' },
  { id: 'cls-p1a', niveauId: 'niv-p1', cycle: 'primaire', nom: '1re année A', lettre: 'A', effectif: 31, capacite: 35, salle: 'sal-7' },
  { id: 'cls-p2b', niveauId: 'niv-p2', cycle: 'primaire', nom: '2e année B', lettre: 'B', effectif: 31, capacite: 35, salle: 'sal-8' },
  { id: 'cls-p3a', niveauId: 'niv-p3', cycle: 'primaire', nom: '3e année A', lettre: 'A', effectif: 31, capacite: 35, salle: 'sal-9' },
  { id: 'cls-p4a', niveauId: 'niv-p4', cycle: 'primaire', nom: '4e année A', lettre: 'A', effectif: 31, capacite: 35, salle: 'sal-10' },
  { id: 'cls-p5a', niveauId: 'niv-p5', cycle: 'primaire', nom: '5e année A', lettre: 'A', effectif: 31, capacite: 35, salle: 'sal-11' },
  { id: 'cls-p6a', niveauId: 'niv-p6', cycle: 'primaire', nom: '6e année A', lettre: 'A', effectif: 31, capacite: 35, salle: 'sal-12' },
  { id: 'cls-c7a', niveauId: 'niv-c7', cycle: 'college', nom: '7e année A', lettre: 'A', effectif: 26, capacite: 40, salle: 'sal-13' },
  { id: 'cls-c8a', niveauId: 'niv-c8', cycle: 'college', nom: '8e année A', lettre: 'A', effectif: 26, capacite: 40, salle: 'sal-14' },
  { id: 'cls-c9a', niveauId: 'niv-c9', cycle: 'college', nom: '9e année A', lettre: 'A', effectif: 27, capacite: 40, salle: 'sal-15' },
  { id: 'cls-c9b', niveauId: 'niv-c9', cycle: 'college', nom: '9e année B', lettre: 'B', effectif: 26, capacite: 40, salle: 'sal-16' },
  { id: 'cls-l10a', niveauId: 'niv-l10', cycle: 'lycee', nom: '10e année A', lettre: 'A', effectif: 32, capacite: 40, salle: 'sal-13' },
  { id: 'cls-lT-tse', niveauId: 'niv-lT', cycle: 'lycee', nom: 'Terminale TSE', lettre: '', serie: 'TSE', effectif: 33, capacite: 40, salle: 'sal-14' },
];

export function classes(): Classe[] {
  return DEF_CLASSES.map((c) => ({
    id: c.id,
    anneeId: ANNEE_ID,
    niveauId: c.niveauId,
    cycle: c.cycle,
    nom: c.nom,
    lettre: c.lettre,
    serie: c.serie,
    capacite: c.capacite,
    salleId: c.salle,
    titulaireId: TITULAIRES[c.id],
  }));
}

// ----------------------------------------------------------------- Matières
export const MATIERES: Matiere[] = [
  { id: 'mat-lecture', nom: 'Lecture', abrege: 'Lect.' },
  { id: 'mat-expression', nom: 'Expression écrite', abrege: 'Expr.' },
  { id: 'mat-calcul', nom: 'Calcul', abrege: 'Calc.' },
  { id: 'mat-bamanankan', nom: 'Bamanankan', abrege: 'Bam.' },
  { id: 'mat-sciences', nom: "Sciences d'observation", abrege: 'Sc. obs.' },
  { id: 'mat-ecm', nom: 'Éducation civique et morale', abrege: 'ECM' },
  { id: 'mat-dessin', nom: 'Dessin et activités pratiques', abrege: 'Dessin' },
  { id: 'mat-eps', nom: 'Éducation physique', abrege: 'EPS' },
  { id: 'mat-hg', nom: 'Histoire-géographie', abrege: 'H-G' },
  { id: 'mat-francais', nom: 'Français', abrege: 'Fr.' },
  { id: 'mat-maths', nom: 'Mathématiques', abrege: 'Maths' },
  { id: 'mat-pc', nom: 'Physique-chimie', abrege: 'P-C' },
  { id: 'mat-bio', nom: 'Biologie', abrege: 'Bio.' },
  { id: 'mat-anglais', nom: 'Anglais', abrege: 'Angl.' },
  { id: 'mat-philo', nom: 'Philosophie', abrege: 'Philo' },
];

/** [matière, coefficient, heures/semaine]. Annexe B du SFD pour la 2e année, la 7e année et la Terminale TSE. */
const PROGRAMMES: Record<string, [string, number, number][]> = {
  p123: [['mat-lecture', 3, 5], ['mat-expression', 2, 3], ['mat-calcul', 3, 5], ['mat-bamanankan', 2, 2], ['mat-sciences', 1, 2], ['mat-ecm', 1, 1], ['mat-dessin', 1, 2], ['mat-eps', 1, 2]],
  p456: [['mat-lecture', 3, 4], ['mat-expression', 2, 3], ['mat-calcul', 3, 5], ['mat-bamanankan', 2, 2], ['mat-sciences', 2, 2], ['mat-hg', 2, 2], ['mat-ecm', 1, 1], ['mat-eps', 1, 2]],
  c: [['mat-francais', 4, 6], ['mat-maths', 4, 6], ['mat-pc', 2, 3], ['mat-bio', 2, 3], ['mat-hg', 2, 3], ['mat-anglais', 2, 3], ['mat-ecm', 1, 1], ['mat-bamanankan', 1, 1], ['mat-eps', 1, 2]],
  l: [['mat-francais', 3, 4], ['mat-maths', 4, 6], ['mat-pc', 3, 5], ['mat-bio', 2, 3], ['mat-philo', 2, 3], ['mat-anglais', 2, 3], ['mat-hg', 2, 3], ['mat-eps', 1, 2]],
  tse: [['mat-maths', 5, 7], ['mat-pc', 4, 6], ['mat-bio', 2, 3], ['mat-francais', 2, 4], ['mat-philo', 2, 3], ['mat-anglais', 2, 3], ['mat-hg', 1, 2], ['mat-eps', 1, 2]],
};

function programmeDe(niveauId: string): [string, number, number][] | null {
  if (['niv-p1', 'niv-p2', 'niv-p3'].includes(niveauId)) return PROGRAMMES['p123'];
  if (['niv-p4', 'niv-p5', 'niv-p6'].includes(niveauId)) return PROGRAMMES['p456'];
  if (['niv-c7', 'niv-c8', 'niv-c9'].includes(niveauId)) return PROGRAMMES['c'];
  if (['niv-l10', 'niv-l11'].includes(niveauId)) return PROGRAMMES['l'];
  if (niveauId === 'niv-lT') return PROGRAMMES['tse'];
  return null;
}

export function matieresNiveau(): MatiereNiveau[] {
  const res: MatiereNiveau[] = [];
  for (const n of NIVEAUX) {
    const prog = programmeDe(n.id);
    if (!prog) continue;
    for (const [matiereId, coefficient, heures] of prog) {
      res.push({
        id: `mn-${n.id}-${matiereId.slice(4)}`,
        niveauId: n.id,
        matiereId,
        serie: n.id === 'niv-lT' ? 'TSE' : undefined,
        coefficient,
        heures,
        noteSur: 20,
        compteComposition: true,
      });
    }
  }
  return res;
}

// ----------------------------------------------------------------- Équipe
export const FONCTIONS: Fonction[] = FONCTIONS_PAR_DEFAUT;

function membre(id: string, prenom: string, nom: string, tel: string, fonctionId: string, perimetre: CycleCode[], extra: Partial<Membre> = {}): Membre {
  return {
    id,
    prenom,
    nom,
    telephone: tel,
    email: `${prenom}.${nom}`.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z.]/g, '') + '@baobabs.example.ml',
    fonctionId,
    perimetre,
    statut: 'actif',
    derniereConnexion: '2026-11-23T17:10',
    ajustements: [],
    permissionsAjoutees: [],
    permissionsRetirees: [],
    motDePasse: MOT_DE_PASSE_DEMO,
    creeLe: '2026-09-01',
    ...extra,
  };
}

/** Titulaires et enseignants : id de classe → membre. */
export const TITULAIRES: Record<string, string> = {
  'cls-cr-papillons': 'mb-dembele',
  'cls-cr-colibris': 'mb-diakite',
  'cls-ma-ps': 'mb-sylla',
  'cls-ma-ms': 'mb-bagayoko',
  'cls-ma-gs-a': 'mb-fofana',
  'cls-ma-gs-b': 'mb-sacko',
  'cls-p1a': 'mb-doumbia',
  'cls-p2b': 'mb-sissoko',
  'cls-p3a': 'mb-kone',
  'cls-p4a': 'mb-samake',
  'cls-p5a': 'mb-maiga',
  'cls-p6a': 'mb-haidara',
  'cls-c7a': 'mb-ens-francais',
  'cls-c8a': 'mb-ens-maths',
  'cls-c9a': 'mb-ens-pc',
  'cls-c9b': 'mb-ens-hg',
  'cls-l10a': 'mb-ens-anglais',
  'cls-lT-tse': 'mb-ens-philo',
};

/** Enseignants spécialistes du collège et du lycée : matière → membre. */
export const SPECIALISTES: Record<string, string> = {
  'mat-francais': 'mb-ens-francais',
  'mat-maths': 'mb-ens-maths',
  'mat-pc': 'mb-ens-pc',
  'mat-bio': 'mb-ens-bio',
  'mat-hg': 'mb-ens-hg',
  'mat-anglais': 'mb-ens-anglais',
  'mat-philo': 'mb-ens-philo',
  'mat-eps': 'mb-ens-eps',
  'mat-ecm': 'mb-ens-ecm',
  'mat-bamanankan': 'mb-ens-ecm',
};

export function membres(): Membre[] {
  const m: Membre[] = [
    membre('mb-keita', 'Mariam', 'Keïta', '+22370112233', 'fn-direction', [], { derniereConnexion: '2026-11-24T07:52', email: 'mariam.keita@baobabs.example.ml' }),
    membre('mb-sidibe', 'Fatoumata', 'Sidibé', '+22366445566', 'fn-secretariat', [], { derniereConnexion: '2026-11-24T07:30' }),
    membre('mb-diarra', 'Seydou', 'Diarra', '+22376889900', 'fn-comptabilite', [], { derniereConnexion: '2026-11-24T08:05' }),
    membre('mb-konate', 'Boubacar', 'Konaté', '+22379112244', 'fn-directeur-cycle', ['primaire']),
    membre('mb-coulibaly', 'Aminata', 'Coulibaly', '+22365778899', 'fn-resp-pedagogique', ['creche', 'maternelle']),
    membre('mb-camara', 'Ibrahim', 'Camara', '+22377001133', 'fn-censeur', ['college', 'lycee']),
    membre('mb-toure', 'Adama', 'Touré', '+22370554433', 'fn-surveillant', ['college']),
    membre('mb-dembele', 'Oumou', 'Dembélé', '+22372010203', 'fn-educatrice', ['creche']),
    membre('mb-diakite', 'Rokia', 'Diakité', '+22372030405', 'fn-educatrice', ['creche', 'maternelle'], {
      ajustements: [{ cycle: 'creche', domaine: 'finances', niveau: 'gerer', auteurId: 'mb-keita', date: '2026-10-02' }, { cycle: 'maternelle', domaine: 'finances', niveau: 'gerer', auteurId: 'mb-keita', date: '2026-10-02' }],
      permissionsAjoutees: ['finances.caisse_partagee'],
    }),
    membre('mb-sylla', 'Awa', 'Sylla', '+22372060708', 'fn-enseignant', ['maternelle']),
    membre('mb-bagayoko', 'Salimata', 'Bagayoko', '+22372091011', 'fn-enseignant', ['maternelle']),
    membre('mb-fofana', 'Hawa', 'Fofana', '+22372121314', 'fn-enseignant', ['maternelle']),
    membre('mb-sacko', 'Nana', 'Sacko', '+22372151617', 'fn-enseignant', ['maternelle']),
    membre('mb-doumbia', 'Mamadou', 'Doumbia', '+22372181920', 'fn-enseignant', ['primaire']),
    membre('mb-sissoko', 'Kadiatou', 'Sissoko', '+22372212223', 'fn-enseignant', ['primaire'], { absentAujourdhui: true }),
    membre('mb-kone', 'Moussa', 'Koné', '+22372242526', 'fn-enseignant', ['primaire']),
    membre('mb-samake', 'Bintou', 'Samaké', '+22372272829', 'fn-enseignant', ['primaire']),
    membre('mb-maiga', 'Abdoulaye', 'Maïga', '+22372303132', 'fn-enseignant', ['primaire']),
    membre('mb-haidara', 'Fanta', 'Haïdara', '+22372333435', 'fn-enseignant', ['primaire'], { statut: 'invitation', invitationEnvoyeeLe: '2026-11-22T10:00', derniereConnexion: undefined, motDePasse: undefined }),
    membre('mb-ens-francais', 'Yacouba', 'Tangara', '+22372363738', 'fn-enseignant', ['college', 'lycee']),
    membre('mb-ens-maths', 'Drissa', 'Cissé', '+22372394041', 'fn-enseignant', ['college', 'lycee']),
    membre('mb-ens-pc', 'Lassana', 'Berthé', '+22372424344', 'fn-enseignant', ['college', 'lycee']),
    membre('mb-ens-bio', 'Safiatou', 'Théra', '+22372454647', 'fn-enseignant', ['college', 'lycee']),
    membre('mb-ens-hg', 'Sékou', 'Dolo', '+22372484950', 'fn-enseignant', ['college', 'lycee']),
    membre('mb-ens-anglais', 'Mariétou', 'Guindo', '+22372515253', 'fn-enseignant', ['college', 'lycee']),
    membre('mb-ens-philo', 'Cheick', 'Kanouté', '+22372545556', 'fn-enseignant', ['college', 'lycee']),
    membre('mb-ens-eps', 'Issa', 'Togola', '+22372575859', 'fn-enseignant', ['college', 'lycee'], { statut: 'suspendu' }),
    membre('mb-ens-ecm', 'Ramata', 'Konta', '+22372606162', 'fn-enseignant', ['college', 'lycee']),
  ];
  return m;
}

export function affectations(classesListe: Classe[], matNiv: MatiereNiveau[]): Affectation[] {
  const res: Affectation[] = [];
  for (const c of classesListe) {
    const titulaire = TITULAIRES[c.id];
    const specialisee = c.cycle === 'college' || c.cycle === 'lycee';
    res.push({ id: `af-${c.id}-t`, membreId: titulaire, classeId: c.id, role: specialisee ? 'principal' : 'titulaire' });
    if (specialisee) {
      for (const mn of matNiv.filter((x) => x.niveauId === c.niveauId)) {
        res.push({ id: `af-${c.id}-${mn.matiereId.slice(4)}`, membreId: SPECIALISTES[mn.matiereId], classeId: c.id, matiereId: mn.matiereId, role: 'professeur' });
      }
    } else if (c.cycle === 'primaire') {
      for (const mn of matNiv.filter((x) => x.niveauId === c.niveauId)) {
        res.push({ id: `af-${c.id}-${mn.matiereId.slice(4)}`, membreId: titulaire, classeId: c.id, matiereId: mn.matiereId, role: 'titulaire' });
      }
    }
  }
  return res;
}

// ----------------------------------------------------------------- Emploi du temps
const SLOTS_COURS: [string, string][] = [['08:00', '09:00'], ['09:00', '10:00'], ['10:15', '11:15'], ['11:15', '12:15'], ['14:00', '15:00'], ['15:00', '16:00']];
const SLOTS_PRIMAIRE: [string, string][] = [['08:00', '09:00'], ['09:00', '10:00'], ['10:15', '11:15'], ['11:15', '12:15'], ['14:00', '15:00'], ['15:00', '16:00']];

export function creneaux(classesListe: Classe[], matNiv: MatiereNiveau[], rng: Prng): Creneau[] {
  const res: Creneau[] = [];
  const occupe = new Set<string>(); // enseignant|jour|debut
  const salleOcc = new Set<string>();
  for (const c of classesListe) {
    if (c.cycle === 'creche' || c.cycle === 'maternelle') continue;
    const slots = c.cycle === 'primaire' ? SLOTS_PRIMAIRE : SLOTS_COURS;
    const matieres = matNiv.filter((m) => m.niveauId === c.niveauId).map((m) => ({ ...m, reste: Math.min(m.heures, 6) }));
    const cases: { jour: 1 | 2 | 3 | 4 | 5 | 6; debut: string; fin: string }[] = [];
    for (const jour of [1, 2, 3, 4, 5] as const) for (const [debut, fin] of slots) cases.push({ jour, debut, fin });
    for (const [debut, fin] of slots.slice(0, 2)) cases.push({ jour: 6, debut, fin });
    const parJour = new Map<string, number>();
    for (const cs of rng.melanger(cases)) {
      const candidats = matieres.filter((m) => m.reste > 0).sort((a, b) => b.reste - a.reste);
      for (const m of candidats) {
        const ens = c.cycle === 'primaire' ? TITULAIRES[c.id] : SPECIALISTES[m.matiereId];
        const cle = `${ens}|${cs.jour}|${cs.debut}`;
        const cleJour = `${c.id}|${cs.jour}|${m.matiereId}`;
        if (occupe.has(cle) || (parJour.get(cleJour) ?? 0) >= 2) continue;
        occupe.add(cle);
        parJour.set(cleJour, (parJour.get(cleJour) ?? 0) + 1);
        m.reste--;
        let salleId = c.salleId;
        if (m.matiereId === 'mat-eps') salleId = 'sal-sport';
        else if ((m.matiereId === 'mat-pc' || m.matiereId === 'mat-bio') && !salleOcc.has(`lab|${cs.jour}|${cs.debut}`)) {
          salleId = 'sal-lab';
          salleOcc.add(`lab|${cs.jour}|${cs.debut}`);
        }
        res.push({ id: `cr-${c.id}-${cs.jour}-${cs.debut.replace(':', '')}`, classeId: c.id, jour: cs.jour, debut: cs.debut, fin: cs.fin, matiereId: m.matiereId, enseignantId: ens, salleId });
        break;
      }
    }
  }
  return res;
}

// ----------------------------------------------------------------- Frais
const ECHEANCES_TRIM = [
  { libelle: '1er trimestre', date: '2026-10-15' },
  { libelle: '2e trimestre', date: '2027-01-15' },
  { libelle: '3e trimestre', date: '2027-04-15' },
];
const MOIS = ['Octobre', 'Novembre', 'Décembre', 'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin'];
const ECHEANCES_MOIS = MOIS.map((m, i) => {
  const mois = ((9 + i) % 12) + 1;
  const annee = mois >= 10 ? 2026 : 2027;
  return { libelle: m, date: `${annee}-${String(mois).padStart(2, '0')}-05` };
});

export function frais(): Frais[] {
  const niv = (cycle: CycleCode) => NIVEAUX.filter((n) => n.cycle === cycle).map((n) => n.id);
  const res: Frais[] = [];
  const insc: Record<CycleCode, number> = { creche: 20_000, maternelle: 20_000, primaire: 30_000, college: 35_000, lycee: 35_000 };
  for (const cycle of ['creche', 'maternelle', 'primaire', 'college', 'lycee'] as CycleCode[]) {
    res.push({ id: `fr-insc-${cycle}`, libelle: "Frais d'inscription", type: 'inscription', cycle, niveauIds: niv(cycle), montant: insc[cycle], periodicite: 'unique', echeances: [{ libelle: 'À l\'inscription', date: '2026-09-30' }], optionnel: false });
  }
  res.push({ id: 'fr-scol-creche', libelle: 'Scolarité crèche', type: 'scolarite', cycle: 'creche', niveauIds: niv('creche'), montant: 45_000, periodicite: 'mensuel', echeances: ECHEANCES_MOIS, optionnel: false });
  res.push({ id: 'fr-scol-maternelle', libelle: 'Scolarité maternelle', type: 'scolarite', cycle: 'maternelle', niveauIds: niv('maternelle'), montant: 35_000, periodicite: 'mensuel', echeances: ECHEANCES_MOIS, optionnel: false });
  res.push({ id: 'fr-scol-primaire', libelle: 'Scolarité primaire', type: 'scolarite', cycle: 'primaire', niveauIds: niv('primaire'), montant: 125_000, periodicite: 'trimestriel', echeances: ECHEANCES_TRIM, optionnel: false });
  res.push({ id: 'fr-scol-college', libelle: 'Scolarité collège', type: 'scolarite', cycle: 'college', niveauIds: niv('college'), montant: 150_000, periodicite: 'trimestriel', echeances: ECHEANCES_TRIM, optionnel: false });
  res.push({ id: 'fr-scol-lycee', libelle: 'Scolarité lycée', type: 'scolarite', cycle: 'lycee', niveauIds: niv('lycee'), montant: 150_000, periodicite: 'trimestriel', echeances: ECHEANCES_TRIM, optionnel: false });
  for (const cycle of ['creche', 'maternelle', 'primaire'] as CycleCode[]) {
    res.push({ id: `fr-cantine-${cycle}`, libelle: 'Cantine', type: 'cantine', cycle, niveauIds: niv(cycle), montant: 25_000, periodicite: 'mensuel', echeances: ECHEANCES_MOIS, optionnel: true });
  }
  for (const cycle of ['primaire', 'college', 'lycee'] as CycleCode[]) {
    res.push({ id: `fr-transport-${cycle}`, libelle: 'Transport scolaire', type: 'transport', cycle, niveauIds: niv(cycle), montant: 30_000, periodicite: 'trimestriel', echeances: ECHEANCES_TRIM, optionnel: true });
  }
  return res;
}

export function parametres(): Parametres {
  return {
    notation: {
      formule: 'A',
      decimales: 2,
      moyenneAnnuelle: 'simple',
      poidsT3: 2,
      seuilPassage: 10,
      mentions: { felicitations: 16, tableauHonneur: 14, encouragements: 12, avertissement: 8 },
      appreciations: { tresBien: 16, bien: 14, assezBien: 12, passable: 10 },
      publicationNotes: 'bulletin',
      rangParMatiere: false,
    },
    presences: { delaiAppelMinutes: 30, delaiRelanceHeures: 48, seuilAbsences: 4, heureAlerteCreche: '09:00' },
    finances: { joursImpaye: 15, remiseFratrieTaux: 10, paiementPartiel: true, expirationMobileMinutes: 15, relances: [-3, 7, 15] },
    admissions: { delaiAbandonJours: 30 },
    classes: { seuilPresqueComplet: 90 },
    documents: { alerteExpirationJours: 30 },
    communication: { replisSmsHeures: 2, nonEnvoiDebut: '21:00', nonEnvoiFin: '07:00' },
    motifsAbsence: ['Maladie', 'Rendez-vous médical', 'Transport', 'Famille', 'Autre'],
    typesIncident: ['Chute légère', 'Petite blessure', 'Morsure', 'Fièvre', 'Malaise', 'Bagarre', 'Comportement', 'Autre'],
    domainesDeveloppement: ['Langage', 'Motricité', 'Socialisation', 'Autonomie', 'Cognition', 'Émotions'],
    piecesParCycle: {
      creche: ['acte_naissance', 'carnet_vaccination', 'photo'],
      maternelle: ['acte_naissance', 'carnet_vaccination', 'photo'],
      primaire: ['acte_naissance', 'photo'],
      college: ['acte_naissance', 'photo'],
      lycee: ['acte_naissance', 'photo'],
    },
    session: { inactiviteMinutes: 120 },
  };
}
