import type { Appel, Creneau, Eleve, MotifAbsence, Presence } from '../../src/app/ms-scolarite/util-modeles/modeles';
import { AUJOURDHUI, DEF_CLASSES, TITULAIRES } from './structure';
import { Prng, ajouterJours, jourSemaine, pad } from './prng';

/** Absents attendus aujourd'hui (24/11/2026) par classe : total 45 → 441 présents sur 486 (maquette). */
const ABSENTS_AUJOURDHUI: Record<string, number> = {
  'cls-cr-papillons': 2, 'cls-cr-colibris': 2,
  'cls-ma-ps': 2, 'cls-ma-ms': 1, 'cls-ma-gs-a': 2, 'cls-ma-gs-b': 1,
  'cls-p1a': 5, 'cls-p2b': 0, 'cls-p3a': 5, 'cls-p4a': 5, 'cls-p5a': 4, 'cls-p6a': 4,
  'cls-c7a': 2, 'cls-c8a': 2, 'cls-c9a': 2, 'cls-c9b': 2,
  'cls-l10a': 2, 'cls-lT-tse': 2,
};
/** Absences sans justificatif depuis plus de 48 h : 12 au total, sur 3 cycles (primaire, collège, lycée). */
const NON_JUSTIFIEES_ANCIENNES: Record<string, number> = { 'cls-p3a': 2, 'cls-p4a': 2, 'cls-p5a': 1, 'cls-p6a': 1, 'cls-c8a': 2, 'cls-c9a': 2, 'cls-lT-tse': 2 };

const MOTIFS: MotifAbsence[] = ['Maladie', 'Maladie', 'Maladie', 'Rendez-vous médical', 'Transport', 'Famille', 'Autre'];

export function joursOuvres(debut: string, fin: string): string[] {
  const res: string[] = [];
  for (let d = debut; d <= fin; d = ajouterJours(d, 1)) {
    const j = jourSemaine(d);
    if (j !== 0 && j !== 6) res.push(d);
  }
  return res;
}

export interface ResultatPresences {
  appels: Appel[];
  presences: Presence[];
  absentsParJour: Map<string, Set<string>>;
}

export function genererPresences(rng: Prng, eleves: Eleve[], classeDe: Map<string, string>, creneaux: Creneau[]): ResultatPresences {
  const appels: Appel[] = [];
  const presences: Presence[] = [];
  const absentsParJour = new Map<string, Set<string>>();
  const jours = joursOuvres('2026-10-01', AUJOURDHUI);
  const restantNonJustifiees = { ...NON_JUSTIFIEES_ANCIENNES };

  for (const c of DEF_CLASSES) {
    const elevesClasse = eleves.filter((e) => classeDe.get(e.id) === c.id);
    const parCours = c.cycle === 'college' || c.cycle === 'lycee';
    const auteur = TITULAIRES[c.id];
    // Quelques élèves plus souvent absents (sensibilité individuelle).
    const fragilite = new Map(elevesClasse.map((e) => [e.id, rng.proba(0.15) ? 2.5 : 0.8]));

    for (const date of jours) {
      const estAujourdhui = date === AUJOURDHUI;
      const jour = jourSemaine(date);
      // Créneaux d'appel du jour
      let creneauxJour: { cle: string; debut: string; matiereId?: string }[] = [{ cle: 'matin', debut: '08:00' }];
      if (parCours && date >= '2026-11-17') {
        const edt = creneaux.filter((x) => x.classeId === c.id && x.jour === jour).sort((a, b) => a.debut.localeCompare(b.debut));
        if (edt.length) creneauxJour = edt.map((x) => ({ cle: x.id, debut: x.debut, matiereId: x.matiereId }));
      }
      if (date === AUJOURDHUI && !creneauxJour.some((x) => x.debut <= '08:10')) creneauxJour = [{ cle: 'matin', debut: '08:00' }, ...creneauxJour];

      // Absents du jour (identiques pour tous les créneaux de la journée)
      let absents: { id: string; statut: 'absent' | 'retard' }[] = [];
      if (estAujourdhui) {
        const n = ABSENTS_AUJOURDHUI[c.id] ?? 0;
        const ordre = rng.melanger(elevesClasse);
        absents = ordre.slice(0, n).map((e) => ({ id: e.id, statut: 'absent' as const }));
        if (rng.proba(0.5) && ordre[n]) absents.push({ id: ordre[n].id, statut: 'retard' as const });
      } else {
        for (const e of elevesClasse) {
          const p = (c.cycle === 'creche' ? 0.09 : c.cycle === 'maternelle' ? 0.07 : c.cycle === 'primaire' ? 0.06 : 0.05) * (fragilite.get(e.id) ?? 1);
          const r = rng.suivant();
          if (r < p) absents.push({ id: e.id, statut: 'absent' });
          else if (r < p + 0.015) absents.push({ id: e.id, statut: 'retard' });
        }
      }
      const idsAbsents = new Set(absents.filter((a) => a.statut === 'absent').map((a) => a.id));
      absentsParJour.set(`${c.id}|${date}`, idsAbsents);

      // « Appel non fait » : 2e année B, enseignante absente aujourd'hui.
      if (estAujourdhui && c.id === 'cls-p2b') continue;

      for (const cr of creneauxJour) {
        // Aujourd'hui à 08:40 : seuls les créneaux débutant avant 08:10 sont déjà appelés.
        if (estAujourdhui && cr.debut > '08:10') continue;
        const id = `ap-${c.id}-${date}-${cr.cle === 'matin' ? 'matin' : cr.debut.replace(':', '')}`;
        appels.push({
          id,
          classeId: c.id,
          date,
          creneau: cr.cle,
          debut: cr.debut,
          matiereId: cr.matiereId,
          auteurId: auteur,
          statut: 'valide',
          valideLe: `${date}T${estAujourdhui ? '08:' + pad(rng.entier(12, 25)) : pad(rng.entier(8, 9)) + ':' + pad(rng.entier(0, 40))}`,
        });
        for (const a of absents) {
          const ancien = date <= '2026-11-22';
          let justification: Presence['justification'];
          if (ancien && a.statut === 'absent') {
            // Les anciennes absences sont justifiées, sauf les 12 absences sans justificatif de la maquette.
            const reste = restantNonJustifiees[c.id] ?? 0;
            if (cr.cle === creneauxJour[0].cle && date >= '2026-11-16' && date <= '2026-11-20' && reste > 0 && !idsDejaMarques.has(`${c.id}|${a.id}`)) {
              restantNonJustifiees[c.id] = reste - 1;
              idsDejaMarques.add(`${c.id}|${a.id}`);
              justification = undefined;
            } else if (idsDejaMarques.has(`${c.id}|${a.id}|${date}`)) {
              justification = undefined;
            } else {
              justification = { statut: 'acceptee', motif: rng.choisir(MOTIFS), source: rng.proba(0.6) ? 'famille' : 'secretariat', date: `${ajouterJours(date, 1)}T09:00`, traitePar: 'mb-sidibe' };
            }
          } else if (ancien && a.statut === 'retard') {
            justification = { statut: 'acceptee', motif: 'Transport', source: 'secretariat', date: `${date}T09:00`, traitePar: 'mb-sidibe' };
          } else if (date === '2026-11-23' && a.statut === 'absent' && rng.proba(0.35)) {
            justification = { statut: 'en_attente', motif: rng.choisir(MOTIFS), source: 'famille', piece: 'justificatif.jpg', date: '2026-11-23T18:20' };
          }
          if (ancien && a.statut === 'absent' && !justification) idsDejaMarques.add(`${c.id}|${a.id}|${date}`);
          presences.push({
            id: `pr-${id}-${a.id}`,
            appelId: id,
            eleveId: a.id,
            statut: a.statut,
            heureArrivee: a.statut === 'retard' ? `08:${pad(rng.entier(10, 40))}` : undefined,
            justification,
          });
        }
      }
    }
  }
  return { appels, presences, absentsParJour };
}

const idsDejaMarques = new Set<string>();
