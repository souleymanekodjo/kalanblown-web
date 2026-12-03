import { Db } from '../../util-modeles/db';
import { Eleve, LigneEcheancier, Paiement, Responsable, StatutLigne } from '../../util-modeles/modeles';

export const net = (l: LigneEcheancier): number => l.montant - l.remise;
export const reste = (l: LigneEcheancier): number => Math.max(0, net(l) - l.paye);

export function joursEntre(a: string, b: string): number {
  return Math.round((new Date(`${b.slice(0, 10)}T12:00:00`).getTime() - new Date(`${a.slice(0, 10)}T12:00:00`).getTime()) / 86_400_000);
}

export function statutLigne(l: LigneEcheancier, auj: string): StatutLigne {
  if (reste(l) === 0) return 'paye';
  if (l.echeance < auj) return 'en_retard';
  if (l.paye > 0) return 'partiel';
  return joursEntre(auj, l.echeance) <= 15 ? 'a_payer' : 'a_venir';
}

export const lignesEleve = (db: Db, eleveId: string): LigneEcheancier[] => db.echeancier.filter((l) => l.eleveId === eleveId).sort((a, b) => a.echeance.localeCompare(b.echeance) || a.libelle.localeCompare(b.libelle));

export function classeDe(db: Db, eleveId: string) {
  const ins = db.inscriptions.find((i) => i.eleveId === eleveId && i.active);
  return ins ? db.classes.find((c) => c.id === ins.classeId) : undefined;
}

export function payeurPrincipal(db: Db, eleve: Eleve): Responsable | undefined {
  const lien = eleve.responsables.find((r) => r.principal) ?? eleve.responsables[0];
  return lien ? db.responsables.find((r) => r.id === lien.responsableId) : undefined;
}

/** Paiements valides ou à rapprocher comptés pour les encaissements (hors annulés, expirés, en cours). */
export const encaisse = (p: Paiement): boolean => p.statut === 'valide' || p.statut === 'partiel';

export function motifPaiement(db: Db, p: Paiement): string {
  if (!p.affectations.length) return p.statut === 'a_rapprocher' ? 'Virement à rapprocher' : '—';
  const libs = p.affectations.map((a) => db.echeancier.find((l) => l.id === a.ligneId)?.libelle ?? '').filter(Boolean);
  return libs.length > 2 ? `${libs[0]} et ${libs.length - 1} autres` : libs.join(' + ');
}

/** Répartit un montant sur des lignes dans l'ordre des échéances ; retourne les affectations (sans modifier les lignes). */
export function repartir(lignes: LigneEcheancier[], montant: number): { ligneId: string; montant: number }[] {
  const res: { ligneId: string; montant: number }[] = [];
  let r = montant;
  for (const l of [...lignes].sort((a, b) => a.echeance.localeCompare(b.echeance))) {
    if (r <= 0) break;
    const part = Math.min(r, reste(l));
    if (part > 0) {
      res.push({ ligneId: l.id, montant: part });
      r -= part;
    }
  }
  return res;
}

export function appliquer(db: Db, aff: { ligneId: string; montant: number }[], signe: 1 | -1 = 1): void {
  for (const a of aff) {
    const l = db.echeancier.find((x) => x.id === a.ligneId);
    if (l) l.paye = Math.max(0, l.paye + signe * a.montant);
  }
}

/** Expire les paiements Mobile Money dont le délai est dépassé (SFD § 5.13). */
export function expirerEnCours(db: Db): void {
  for (const p of db.paiements) if (p.statut === 'en_cours' && p.expireLe && p.expireLe < db.maintenant) p.statut = 'expire';
}
