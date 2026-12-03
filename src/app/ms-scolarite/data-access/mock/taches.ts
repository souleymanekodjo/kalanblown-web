import { Db } from '../../util-modeles/db';
import { Domaine } from '../../util-modeles/acces';
import { CycleCode, infoCycle } from '../../util-modeles/cycles';
import { PrioriteTache, Tache } from '../../util-modeles/modeles';

/** Tâche automatique candidate : son identité stable est `cle`. */
type Candidate = Omit<Tache, 'id' | 'statut' | 'auto' | 'creeLe' | 'faiteLe'>;

const heureDe = (iso: string) => iso.slice(11, 16);
const dateDe = (iso: string) => iso.slice(0, 10);

function ecartHeures(a: string, b: string): number {
  return (new Date(b).getTime() - new Date(a).getTime()) / 3_600_000;
}

/** Calcule l'ensemble des tâches automatiques attendues dans l'état actuel de la base (SFD § 5.5). */
export function calculerTachesAuto(db: Db): Candidate[] {
  const res: Candidate[] = [];
  const auj = dateDe(db.maintenant);
  const heure = heureDe(db.maintenant);
  const classes = new Map(db.classes.map((c) => [c.id, c]));
  const base = (cycle: CycleCode) => `/${cycle}`;

  // 1. Appel non fait (demi-journée) après 08:30.
  if (heure >= '08:30') {
    for (const c of db.classes) {
      if (c.cycle === 'college' || c.cycle === 'lycee') continue;
      const fait = db.appels.some((a) => a.classeId === c.id && a.date === auj && a.statut === 'valide');
      if (!fait) {
        res.push({
          cle: `appel:${c.id}:${auj}:matin`,
          type: 'appel_non_fait',
          titre: `Appel non fait · ${c.nom}`,
          detail: `Appel du matin non validé à ${heure}`,
          priorite: 'urgente',
          domaine: 'presences',
          cycle: c.cycle,
          responsableFonctionId: 'fn-secretariat',
          lien: `${base(c.cycle)}/presences/appel/${c.id}`,
          echeance: `${auj}T09:00`,
        });
      }
    }
  }

  // 2. Justificatifs reçus à traiter et absences sans justificatif depuis plus de 48 h.
  const appelDe = new Map(db.appels.map((a) => [a.id, a]));
  const parCycle = (cycle: CycleCode) => (appelId: string) => classes.get(appelDe.get(appelId)?.classeId ?? '')?.cycle === cycle;
  for (const cycle of ['creche', 'maternelle', 'primaire', 'college', 'lycee'] as CycleCode[]) {
    const dansCycle = parCycle(cycle);
    const enAttente = db.presences.filter((p) => p.justification?.statut === 'en_attente' && dansCycle(p.appelId));
    if (enAttente.length) {
      res.push({
        cle: `justificatifs:${cycle}`,
        type: 'justificatifs',
        titre: `${enAttente.length} justificatif${enAttente.length > 1 ? 's' : ''} à traiter · ${infoCycle(cycle).libelle}`,
        detail: 'Reçus des familles, en attente de décision',
        priorite: 'haute',
        domaine: 'presences',
        cycle,
        responsableFonctionId: 'fn-secretariat',
        lien: `${base(cycle)}/presences/justifications`,
      });
    }
    const anciennes = db.presences.filter((p) => {
      if (p.statut !== 'absent' || p.justification) return false;
      const a = appelDe.get(p.appelId);
      return !!a && dansCycle(p.appelId) && ecartHeures(`${a.date}T${a.debut}`, db.maintenant) > 48;
    });
    if (anciennes.length) {
      const eleves = new Set(anciennes.map((p) => p.eleveId));
      res.push({
        cle: `abs48:${cycle}`,
        type: 'absences_non_justifiees',
        titre: `${eleves.size} absence${eleves.size > 1 ? 's' : ''} sans justificatif depuis plus de 48 h · ${infoCycle(cycle).libelle}`,
        detail: 'Contacter les familles',
        priorite: 'haute',
        domaine: 'presences',
        cycle,
        responsableFonctionId: 'fn-secretariat',
        lien: `${base(cycle)}/presences/absences`,
      });
    }
  }

  // 3. Admissions à examiner.
  const adm = db.admissions.filter((d) => d.statut === 'nouveau' || d.statut === 'en_verification');
  if (adm.length) {
    res.push({
      cle: 'admissions:examiner',
      type: 'admissions',
      titre: `${adm.length} demande${adm.length > 1 ? 's' : ''} d'admission à examiner`,
      detail: 'Nouvelles demandes et dossiers en vérification',
      priorite: 'normale',
      domaine: 'admissions',
      responsableFonctionId: 'fn-secretariat',
      lien: '/global/admissions',
    });
  }

  // 4. Bulletins à valider (étape 3 du circuit, validation de la direction).
  const aValider = db.circuits.filter((c) => c.etape === 3);
  for (const c of aValider) {
    const cl = classes.get(c.classeId)!;
    res.push({
      cle: `bulletin:${c.id}`,
      type: 'bulletin_a_valider',
      titre: `Valider les bulletins · ${cl.nom}`,
      detail: `Conseil de classe le ${c.dateConseil?.split('-').reverse().join('/') ?? '—'}`,
      priorite: 'haute',
      domaine: 'bulletins',
      cycle: cl.cycle,
      responsableFonctionId: 'fn-direction',
      lien: `${base(cl.cycle)}/bulletins/${cl.id}`,
    });
  }

  // 5. Virements à rapprocher.
  const virements = db.paiements.filter((p) => p.statut === 'a_rapprocher');
  if (virements.length) {
    res.push({
      cle: 'virements:rapprocher',
      type: 'virements',
      titre: `${virements.length} virement${virements.length > 1 ? 's' : ''} à rapprocher`,
      detail: 'Relevé bancaire importé, paiements non affectés',
      priorite: 'haute',
      domaine: 'finances',
      responsableFonctionId: 'fn-comptabilite',
      lien: '/global/finances/rapprochement',
    });
  }

  // 6. Incidents dont la famille n'est pas encore prévenue.
  for (const i of db.incidents.filter((x) => x.statut === 'declare')) {
    const classe = db.inscriptions.find((n) => n.eleveId === i.eleveId && n.active);
    const cl = classe ? classes.get(classe.classeId) : undefined;
    res.push({
      cle: `incident:${i.id}`,
      type: 'incident',
      titre: `Prévenir la famille · ${cl?.nom ?? 'incident'}`,
      detail: `${i.type} déclaré à ${heureDe(i.dateHeure)}`,
      priorite: 'urgente',
      domaine: 'incidents',
      cycle: cl?.cycle,
      responsableFonctionId: 'fn-direction',
      lien: '/global/incidents',
    });
  }

  // 7. Remplacement d'enseignants absents.
  for (const m of db.membres.filter((x) => x.absentAujourdhui && x.statut === 'actif')) {
    res.push({
      cle: `remplacement:${m.id}:${auj}`,
      type: 'remplacement',
      titre: `Remplacement à organiser · ${m.prenom} ${m.nom}`,
      detail: 'Enseignant absent aujourd\'hui',
      priorite: 'haute',
      domaine: 'presences',
      responsableFonctionId: 'fn-direction',
      lien: '/global/emploi-du-temps/remplacements',
    });
  }

  return res;
}

/** Aligne la liste des tâches de la base : crée les nouvelles, ferme automatiquement celles qui ne sont plus d'actualité. */
export function synchroniserTaches(db: Db): void {
  const candidates = new Map(calculerTachesAuto(db).map((c) => [c.cle!, c]));
  for (const t of db.taches) {
    if (!t.auto || !t.cle) continue;
    const c = candidates.get(t.cle);
    if (t.statut === 'ouverte') {
      if (c) Object.assign(t, c);
      else {
        t.statut = 'fermee_auto';
        t.faiteLe = db.maintenant;
      }
      candidates.delete(t.cle);
    } else if (t.statut === 'fermee_auto' && c) {
      // Le motif est réapparu : on rouvre la même tâche.
      Object.assign(t, c, { statut: 'ouverte' as const, faiteLe: undefined });
      candidates.delete(t.cle);
    } else if (t.statut === 'faite') candidates.delete(t.cle);
  }
  let n = db.compteurs['id:tch'] ?? 0;
  for (const c of candidates.values()) {
    n++;
    db.taches.push({ id: `tch-${String(n).padStart(5, '0')}`, ...c, statut: 'ouverte', auto: true, creeLe: db.maintenant });
  }
  db.compteurs['id:tch'] = n;
}

export const ORDRE_PRIORITE: Record<PrioriteTache, number> = { urgente: 0, haute: 1, normale: 2 };
export type { Domaine };
