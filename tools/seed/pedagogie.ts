import { appreciationAuto, classer, moyenneDeClasse, moyenneGenerale, moyenneMatiere } from '../../src/app/ms-scolarite/util-calculs/calculs';
import type {
  BulletinEleve,
  CircuitBulletin,
  Eleve,
  EtapeBulletin,
  Evaluation,
  MatiereNiveau,
  Note,
  Parametres,
  SaisieNotes,
} from '../../src/app/ms-scolarite/util-modeles/modeles';
import { ANNEE_ID, DEF_CLASSES, TITULAIRES, SPECIALISTES } from './structure';
import { Prng } from './prng';

/** Étape du circuit des bulletins du T1 par classe (maquettes : 3 bulletins à valider = 3e A, 7e A, 9e B). */
export const ETAPE_PAR_CLASSE: Record<string, EtapeBulletin> = {
  'cls-p1a': 2, 'cls-p2b': 2, 'cls-p3a': 3, 'cls-p4a': 1, 'cls-p5a': 2, 'cls-p6a': 1,
  'cls-c7a': 3, 'cls-c8a': 1, 'cls-c9a': 1, 'cls-c9b': 3,
  'cls-l10a': 4, 'cls-lT-tse': 4,
};

/** Matières dont la composition n'est pas encore saisie, pour les classes à l'étape 1. */
const COMPOSITIONS_MANQUANTES: Record<string, string[]> = {
  'cls-p4a': ['mat-sciences', 'mat-hg'],
  'cls-p6a': ['mat-sciences', 'mat-hg', 'mat-bamanankan'],
  'cls-c8a': ['mat-bio', 'mat-hg'],
  'cls-c9a': ['mat-pc', 'mat-anglais'],
};

/** Cas de contrôle du SFD § 8.2 : Aïcha Traoré, 2e année B, T1 → total des coefficients 14, points 197,68, moyenne 14,12. */
const CAS_CONTROLE: Record<string, { devoirs: [number, number]; composition: number }> = {
  'mat-lecture': { devoirs: [13, 13.5], composition: 16.5 },
  'mat-expression': { devoirs: [11.5, 12], composition: 15.5 },
  'mat-calcul': { devoirs: [15.5, 16], composition: 10.5 },
  'mat-bamanankan': { devoirs: [18, 19], composition: 12 },
  'mat-sciences': { devoirs: [11.5, 12], composition: 11 },
  'mat-ecm': { devoirs: [13, 14], composition: 14 },
  'mat-dessin': { devoirs: [16, 17], composition: 18 },
  'mat-eps': { devoirs: [18.5, 19], composition: 13.5 },
};

const arrondiDemi = (v: number) => Math.min(20, Math.max(1, Math.round(v * 2) / 2));

export interface ResultatPedagogie {
  evaluations: Evaluation[];
  notes: Note[];
  saisies: SaisieNotes[];
  circuits: CircuitBulletin[];
  bulletins: BulletinEleve[];
}

const APPRECIATIONS_GENERALES = [
  [16, 'Excellent trimestre. Félicitations, continuez ainsi.'],
  [14, 'Très bon travail et bonne participation. Les efforts sont à poursuivre.'],
  [12, 'Résultats satisfaisants. Un peu plus de régularité permettrait de progresser.'],
  [10, 'Résultats passables. Il faut travailler davantage à la maison.'],
  [0, 'Résultats insuffisants. Un suivi plus régulier est nécessaire.'],
] as const;

export function genererPedagogie(rng: Prng, eleves: Eleve[], classeDe: Map<string, string>, aptitude: Map<string, number>, matNiv: MatiereNiveau[], parametres: Parametres): ResultatPedagogie {
  const evaluations: Evaluation[] = [];
  const notes: Note[] = [];
  const saisies: SaisieNotes[] = [];
  const circuits: CircuitBulletin[] = [];
  const bulletins: BulletinEleve[] = [];

  for (const c of DEF_CLASSES.filter((x) => x.cycle === 'primaire' || x.cycle === 'college' || x.cycle === 'lycee')) {
    const etape = ETAPE_PAR_CLASSE[c.id];
    const manquantes = COMPOSITIONS_MANQUANTES[c.id] ?? [];
    const elevesClasse = eleves.filter((e) => classeDe.get(e.id) === c.id);
    const mn = matNiv.filter((m) => m.niveauId === c.niveauId);
    const effetMatiere = new Map<string, number>(mn.map((m) => [m.matiereId, rng.normale(0, 1.2)]));

    for (const m of mn) {
      const defs: { id: string; type: Evaluation['type']; libelle: string; date: string }[] = [
        { id: `ev-${c.id}-${m.matiereId.slice(4)}-d1`, type: 'devoir', libelle: 'Devoir 1', date: '2026-10-21' },
        { id: `ev-${c.id}-${m.matiereId.slice(4)}-i1`, type: 'interrogation', libelle: 'Interrogation 1', date: '2026-11-06' },
        { id: `ev-${c.id}-${m.matiereId.slice(4)}-cp`, type: 'composition', libelle: 'Composition du 1er trimestre', date: '2026-11-18' },
      ];
      for (const d of defs) {
        evaluations.push({ id: d.id, classeId: c.id, matiereId: m.matiereId, periodeId: 'per-t1', type: d.type, libelle: d.libelle, date: d.date, bareme: 20, coefficient: 1 });
      }
      const compositionManquante = manquantes.includes(m.matiereId);
      for (const e of elevesClasse) {
        const aicha = e.prenom === 'Aïcha' && e.nom === 'Traoré' && c.id === 'cls-p2b';
        const base = 6.5 + (aptitude.get(e.id) ?? 0.5) * 9.5 + (effetMatiere.get(m.matiereId) ?? 0);
        const tirer = () => arrondiDemi(base + rng.normale(0, 1.8));
        const controle = aicha ? CAS_CONTROLE[m.matiereId] : undefined;
        const valeurs = [controle ? controle.devoirs[0] : tirer(), controle ? controle.devoirs[1] : tirer(), controle ? controle.composition : tirer()];
        defs.forEach((d, k) => {
          let valeur: number | null = valeurs[k];
          let absent = false;
          if (k === 2) {
            if (compositionManquante) valeur = null;
            else if (!controle && rng.proba(0.035)) {
              valeur = null;
              absent = true;
            }
          } else if (etape === 1 && rng.proba(0.04)) valeur = null;
          notes.push({ id: `nt-${d.id}-${e.id}`, evaluationId: d.id, eleveId: e.id, valeur, absent });
        });
      }
      saisies.push({
        id: `sa-${c.id}-${m.matiereId.slice(4)}-t1`,
        classeId: c.id,
        matiereId: m.matiereId,
        periodeId: 'per-t1',
        statut: etape === 1 && compositionManquante ? 'brouillon' : 'validee',
        appreciations: {},
        valideeLe: etape === 1 && compositionManquante ? undefined : '2026-11-23T16:00',
        validePar: etape === 1 && compositionManquante ? undefined : (c.cycle === 'primaire' ? TITULAIRES[c.id] : SPECIALISTES[m.matiereId]),
      });
    }

    circuits.push({
      id: `cir-${c.id}-t1`,
      classeId: c.id,
      periodeId: 'per-t1',
      etape,
      dateConseil: '2026-12-10',
      version: 1,
      valideLe: etape >= 4 ? '2026-11-24T07:50' : undefined,
      exceptionsComposition: [],
      historique: [{ date: '2026-10-01T08:00', etape: 1, auteurId: 'mb-keita', commentaire: 'Période ouverte' }, ...(etape >= 2 ? [{ date: '2026-11-23T17:00', etape: 2 as EtapeBulletin, auteurId: TITULAIRES[c.id] }] : [])],
    });

    if (etape >= 2) {
      // Moyennes par élève pour l'appréciation générale (étape 2 : rédigée par le titulaire).
      const moyennes = elevesClasse.map((e) => {
        const lignes = mn.map((m) => {
          const ids = evaluations.filter((ev) => ev.classeId === c.id && ev.matiereId === m.matiereId);
          const val = (type: string) => notes.find((n) => n.eleveId === e.id && n.evaluationId === ids.find((x) => x.type === type)!.id);
          const mc = moyenneDeClasse([val('devoir'), val('interrogation')].map((n) => ({ valeur: n?.valeur ?? null })));
          const cp = val('composition');
          const r = moyenneMatiere({ mc, cp: cp?.valeur ?? null, cpAbsent: cp?.absent }, parametres.notation.formule);
          return { matiereId: m.matiereId, coefficient: m.coefficient, moyenne: r.etat === 'ok' ? r.moyenne : null };
        });
        return { id: e.id, moyenne: moyenneGenerale(lignes).moyenne };
      });
      classer(moyennes);
      for (const e of elevesClasse) {
        const m = moyennes.find((x) => x.id === e.id)?.moyenne ?? null;
        const apr = APPRECIATIONS_GENERALES.find(([seuil]) => (m ?? 0) >= seuil)![1];
        bulletins.push({ id: `bu-${e.id}-t1`, eleveId: e.id, classeId: c.id, periodeId: 'per-t1', appreciationGenerale: m === null ? '' : apr });
        void appreciationAuto;
      }
    }
  }
  void ANNEE_ID;
  return { evaluations, notes, saisies, circuits, bulletins };
}
