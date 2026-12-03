import { FormuleMoyenne, Mention, ParametresNotation, StatutLigne } from '../util-modeles/modeles';

/** Règles de calcul du SFD § 8. Fonctions pures, partagées par le faux backend et l'affichage instantané. */

/** Arrondi au demi supérieur (§ 8.3), sans erreur de flottant. */
export function arrondir(v: number, decimales = 2): number {
  if (!Number.isFinite(v)) return v;
  const signe = v < 0 ? -1 : 1;
  const a = Math.abs(v);
  const texte = String(a);
  if (texte.includes('e')) return signe * Number(a.toFixed(decimales));
  return signe * Number(`${Math.round(Number(`${texte}e${decimales}`))}e-${decimales}`);
}

export interface NoteCalcul {
  valeur: number | null;
  absent?: boolean;
  /** Barème de l'évaluation (20 par défaut) : la note est ramenée sur 20. */
  bareme?: number;
  coefficient?: number;
}

/** Moyenne de classe (MC) : moyenne pondérée des devoirs et interrogations saisis (§ 8.1). null s'il n'y en a aucun. */
export function moyenneDeClasse(devoirs: NoteCalcul[]): number | null {
  let points = 0;
  let poids = 0;
  for (const n of devoirs) {
    if (n.valeur === null || n.valeur === undefined || n.absent) continue;
    const coef = n.coefficient ?? 1;
    points += ((n.valeur * 20) / (n.bareme ?? 20)) * coef;
    poids += coef;
  }
  return poids === 0 ? null : points / poids;
}

export type ResultatMoyenne =
  | { etat: 'ok'; moyenne: number }
  | { etat: 'bloque'; raison: 'composition_absente' | 'composition_non_saisie' }
  | { etat: 'vide' };

export interface EntreeMoyenne {
  /** Moyenne de classe (MC) ou null s'il n'y a aucun devoir. */
  mc: number | null;
  /** Note de composition ramenée sur 20, ou null si non saisie. */
  cp: number | null;
  cpAbsent?: boolean;
  /** Exception justifiée par la direction : moyenne = MC si la composition manque. */
  exception?: boolean;
  /** La matière ne prend pas la composition en compte (EF-PAR-04). */
  sansComposition?: boolean;
}

/**
 * Moyenne d'une matière sur une période (§ 8.1).
 * Formule A (défaut) : (MC + 2×CP) ÷ 3 ; B : (MC + CP) ÷ 2 ; C : CP.
 * - CP manquante : bloqué (sauf exception de la direction : moyenne = MC) ;
 * - MC absente (aucun devoir) : moyenne = CP.
 */
export function moyenneMatiere(e: EntreeMoyenne, formule: FormuleMoyenne = 'A'): ResultatMoyenne {
  if (e.sansComposition) return e.mc === null ? { etat: 'vide' } : { etat: 'ok', moyenne: e.mc };
  if (e.cp === null) {
    if (e.exception && e.mc !== null) return { etat: 'ok', moyenne: e.mc };
    if (e.mc === null && !e.cpAbsent) return { etat: 'vide' };
    return { etat: 'bloque', raison: e.cpAbsent ? 'composition_absente' : 'composition_non_saisie' };
  }
  if (e.mc === null) return { etat: 'ok', moyenne: e.cp };
  switch (formule) {
    case 'A':
      return { etat: 'ok', moyenne: (e.mc + 2 * e.cp) / 3 };
    case 'B':
      return { etat: 'ok', moyenne: (e.mc + e.cp) / 2 };
    case 'C':
      return { etat: 'ok', moyenne: e.cp };
  }
}

export interface LigneMatiere {
  matiereId: string;
  coefficient: number;
  /** Moyenne de la matière sur 20 (null = non évaluée / bloquée). */
  moyenne: number | null;
}

export interface MoyenneGenerale {
  totalCoefficients: number;
  totalPoints: number;
  moyenne: number | null;
}

/**
 * Moyenne générale de la période (§ 8.2) : Σ (moyenne × coefficient) ÷ Σ coefficients des matières évaluées.
 * `decimales` : arrondi appliqué à la moyenne de chaque matière avant pondération, comme sur le bulletin imprimé.
 */
export function moyenneGenerale(lignes: LigneMatiere[], decimales = 2): MoyenneGenerale {
  let totalCoefficients = 0;
  let totalPoints = 0;
  for (const l of lignes) {
    if (l.moyenne === null) continue;
    totalCoefficients += l.coefficient;
    totalPoints += arrondir(l.moyenne, decimales) * l.coefficient;
  }
  totalPoints = arrondir(totalPoints, decimales);
  return {
    totalCoefficients,
    totalPoints,
    moyenne: totalCoefficients === 0 ? null : arrondir(totalPoints / totalCoefficients, decimales),
  };
}

export interface Classe_ {
  id: string;
  moyenne: number | null;
}

export interface Rang {
  id: string;
  rang: number;
  exAequo: boolean;
}

/**
 * Rang avec ex æquo (§ 8.4, RG-BUL-03) : classement décroissant sur la moyenne arrondie ;
 * ex æquo : même rang suivi de « ex » ; le rang suivant saute d'autant (6e ex, 6e ex, 8e).
 * Les élèves sans moyenne ne sont pas classés.
 */
export function classer(entrees: Classe_[], decimales = 2): { rangs: Map<string, Rang>; effectif: number } {
  const classes = entrees.filter((e) => e.moyenne !== null).map((e) => ({ id: e.id, m: arrondir(e.moyenne!, decimales) }));
  classes.sort((a, b) => b.m - a.m);
  const rangs = new Map<string, Rang>();
  let rang = 0;
  let precedent: number | null = null;
  classes.forEach((c, i) => {
    if (precedent === null || c.m !== precedent) rang = i + 1;
    precedent = c.m;
    rangs.set(c.id, { id: c.id, rang, exAequo: classes.filter((x) => x.m === c.m).length > 1 });
  });
  return { rangs, effectif: classes.length };
}

export function libelleRang(r: Rang | undefined | null): string {
  if (!r) return '—';
  return `${r.rang === 1 ? '1er' : `${r.rang}e`}${r.exAequo ? ' ex' : ''}`;
}

/** Mention proposée selon la moyenne de la période (RG-BUL-04). Le blâme n'est jamais proposé. */
export function mentionProposee(moyenne: number | null, p: Pick<ParametresNotation, 'mentions'>): Mention {
  if (moyenne === null) return 'aucune';
  const m = arrondir(moyenne, 2);
  if (m >= p.mentions.felicitations) return 'felicitations';
  if (m >= p.mentions.tableauHonneur) return 'tableau_honneur';
  if (m >= p.mentions.encouragements) return 'encouragements';
  if (m < p.mentions.avertissement) return 'avertissement';
  return 'aucune';
}

/** Appréciation automatique (RG-NOT-03) : ≥16 Très bien ; ≥14 Bien ; ≥12 Assez bien ; ≥10 Passable ; <10 Insuffisant. */
export function appreciationAuto(moyenne: number | null, p: Pick<ParametresNotation, 'appreciations'>): string {
  if (moyenne === null) return '';
  const m = arrondir(moyenne, 2);
  if (m >= p.appreciations.tresBien) return 'Très bien';
  if (m >= p.appreciations.bien) return 'Bien';
  if (m >= p.appreciations.assezBien) return 'Assez bien';
  if (m >= p.appreciations.passable) return 'Passable';
  return 'Insuffisant';
}

/** Moyenne annuelle (§ 8.5) : (T1+T2+T3) ÷ 3, ou pondérée (T3 × poids). */
export function moyenneAnnuelle(periodes: (number | null)[], mode: 'simple' | 'ponderee', poidsDernier = 2, decimales = 2): number | null {
  const valeurs = periodes.map((p, i) => ({ p, w: mode === 'ponderee' && i === periodes.length - 1 ? poidsDernier : 1 })).filter((x) => x.p !== null);
  if (valeurs.length === 0) return null;
  const poids = valeurs.reduce((a, x) => a + x.w, 0);
  return arrondir(valeurs.reduce((a, x) => a + x.p! * x.w, 0) / poids, decimales);
}

export function decisionAnnuelle(moyenne: number | null, seuil = 10): 'passe' | 'redouble' | null {
  if (moyenne === null) return null;
  return arrondir(moyenne, 2) >= seuil ? 'passe' : 'redouble';
}

export interface StatsClasse {
  effectif: number;
  moyenne: number | null;
  tauxReussite: number | null;
  max: number | null;
  min: number | null;
}

/** Moyenne de la classe, taux ≥ 10, plus forte et plus faible moyenne (EF-NOT-04, § 5.9.3). */
export function statsClasse(moyennes: (number | null)[], seuil = 10, decimales = 2): StatsClasse {
  const v = moyennes.filter((m): m is number => m !== null).map((m) => arrondir(m, decimales));
  if (v.length === 0) return { effectif: 0, moyenne: null, tauxReussite: null, max: null, min: null };
  return {
    effectif: v.length,
    moyenne: arrondir(v.reduce((a, b) => a + b, 0) / v.length, decimales),
    tauxReussite: (v.filter((m) => m >= seuil).length / v.length) * 100,
    max: Math.max(...v),
    min: Math.min(...v),
  };
}

/** Taux de présence (RG-PRE-01, § 8.6) : (présents + retards) ÷ nombre d'appels. */
export function tauxPresence(nbAppels: number, absents: number, excuses = 0): number | null {
  if (nbAppels <= 0) return null;
  const presents = nbAppels - absents - excuses;
  return (presents / nbAppels) * 100;
}

// ----------------------------------------------------------------- Finances (§ 8.7, RG-FIN-05)

export interface LigneFinance {
  montant: number;
  remise: number;
  paye: number;
  echeance: string;
}

export function resteAPayerLigne(l: Pick<LigneFinance, 'montant' | 'remise' | 'paye'>): number {
  return Math.max(0, l.montant - l.remise - l.paye);
}

/** Statut d'une ligne d'échéancier à une date donnée ; « en retard » au-delà de 0 jour dépassé. */
export function statutLigne(l: LigneFinance, aujourdhui: string, joursAvantAPayer = 30): StatutLigne {
  const du = l.montant - l.remise;
  if (l.paye >= du) return 'paye';
  const jours = ecartJoursIso(aujourdhui, l.echeance);
  if (jours < 0) return 'en_retard';
  if (l.paye > 0) return 'partiel';
  return jours <= joursAvantAPayer ? 'a_payer' : 'a_venir';
}

/** Jours entre deux dates ISO (positif si b est après a). */
export function ecartJoursIso(a: string, b: string): number {
  const [a1, m1, j1] = a.slice(0, 10).split('-').map(Number);
  const [a2, m2, j2] = b.slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, j2) - Date.UTC(a1, m1 - 1, j1)) / 86_400_000);
}

/** Impayé = échéance dépassée de plus de N jours (RG-FIN-04, défaut 15). */
export function estImpaye(l: LigneFinance, aujourdhui: string, joursTolerance = 15): boolean {
  return resteAPayerLigne(l) > 0 && -ecartJoursIso(aujourdhui, l.echeance) > joursTolerance;
}

/** Remise fratrie : taux appliqué aux frais de scolarité à partir du 2e enfant (RG-FIN-03). */
export function remiseFratrie(montantScolarite: number, rangEnfant: number, taux: number): number {
  return rangEnfant >= 2 ? Math.round((montantScolarite * taux) / 100) : 0;
}

/** Taux d'encaissement du mois = encaissé ÷ attendu des lignes échues du mois (§ 8.7). */
export function tauxEncaissement(encaisse: number, attendu: number): number | null {
  return attendu <= 0 ? null : (encaisse / attendu) * 100;
}

/**
 * Affectation d'un paiement aux lignes dues : par défaut au plus ancien frais dû (EF-FIN-06).
 * Retourne les affectations et le trop-perçu éventuel (non affecté).
 */
export function affecterPaiement<T extends { id: string; echeance: string }>(
  montant: number,
  lignes: (T & { reste: number })[],
): { affectations: { ligneId: string; montant: number }[]; nonAffecte: number } {
  let restant = montant;
  const affectations: { ligneId: string; montant: number }[] = [];
  for (const l of [...lignes].sort((a, b) => a.echeance.localeCompare(b.echeance))) {
    if (restant <= 0) break;
    if (l.reste <= 0) continue;
    const m = Math.min(restant, l.reste);
    affectations.push({ ligneId: l.id, montant: m });
    restant -= m;
  }
  return { affectations, nonAffecte: restant };
}

/** Pourcentage de remplissage d'une classe et statut associé (RG-CLA-01). */
export function statutRemplissage(effectif: number, capacite: number, seuil = 90): 'ouverte' | 'presque_complete' | 'complete' | 'depassee' {
  if (capacite <= 0) return 'ouverte';
  const p = (effectif / capacite) * 100;
  if (effectif > capacite) return 'depassee';
  if (p >= 100) return 'complete';
  if (p >= seuil) return 'presque_complete';
  return 'ouverte';
}
