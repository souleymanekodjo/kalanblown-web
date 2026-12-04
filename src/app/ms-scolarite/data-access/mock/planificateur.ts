import { ajouterJours } from '@shared/utils/format';
import { Db } from '../../util-modeles/db';
import { Annonce, EvenementCalendrier } from '../../util-modeles/modeles';
import { Contexte } from './contexte';
import { elevesCibles } from './service-annonces';
import { payeurPrincipal, reste } from './service-finances';

/** Auteur des envois déclenchés par l'horloge, sans action d'un membre. */
export const AUTEUR_AUTOMATIQUE = 'systeme';
const CLE_JOUR = 'auto:jour';

const jourNombre = (iso: string) => Number(iso.slice(0, 10).replaceAll('-', ''));
const jourIso = (n: number) => `${String(n).slice(0, 4)}-${String(n).slice(4, 6)}-${String(n).slice(6, 8)}`;
const dateFr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Retient la date du jour avant la première modification : le passé n'est jamais relancé rétroactivement. */
export function amorcerPlanificateur(db: Db): void {
  db.compteurs[CLE_JOUR] ??= jourNombre(db.maintenant);
}

/**
 * Tâches de fond du serveur simulé, rejouées après chaque modification (dont l'avance de l'horloge) :
 * annonces programmées, rappels du calendrier et relances de paiement (SFD § 5.13 à § 5.15).
 */
export function executerPlanifications(db: Db): void {
  amorcerPlanificateur(db);
  const ctx = new Contexte(db, {}, '/api', null, null);
  envoyerAnnoncesDues(ctx);

  const dernier = jourIso(db.compteurs[CLE_JOUR]);
  const auj = db.maintenant.slice(0, 10);
  if (auj <= dernier) return;
  const jours: string[] = [];
  for (let j = ajouterJours(dernier, 1); j <= auj && jours.length < 400; j = ajouterJours(j, 1)) jours.push(j);
  envoyerRappelsCalendrier(ctx, jours);
  envoyerRelances(ctx, jours);
  db.compteurs[CLE_JOUR] = jourNombre(auj);
}

function envoyerAnnoncesDues(ctx: Contexte): void {
  for (const a of ctx.db.annonces) {
    if (a.statut !== 'programmee' || !a.programmeeLe || a.programmeeLe > ctx.maintenant) continue;
    a.statut = 'envoyee';
    a.envoyeeLe = a.programmeeLe;
    a.programmeeLe = undefined;
    a.destinataires = elevesCibles(ctx.db, a.cible).length;
    ctx.journaliser('Annonce programmée envoyée', a.titre, undefined, `${a.destinataires} destinataires`);
  }
}

/** Public d'un rappel : les classes visées par l'événement, sinon ses cycles. */
export function cibleEvenement(e: EvenementCalendrier): Annonce['cible'] {
  return e.classeIds.length ? { type: 'classe', ids: [...e.classeIds] } : { type: 'cycle', ids: [...e.cycles] };
}

export function annonceRappel(ctx: Contexte, e: EvenementCalendrier, auteurId: string): Annonce {
  const a: Annonce = {
    id: ctx.id('ann'),
    titre: `Rappel : ${e.titre}`,
    contenu: `Nous vous rappelons : ${e.titre}, le ${dateFr(e.debut)}${e.journee ? '' : ' à ' + e.debut.slice(11, 16)}.`,
    cible: cibleEvenement(e),
    auteurId,
    creeLe: ctx.maintenant,
    envoyeeLe: ctx.maintenant,
    statut: 'envoyee',
    destinataires: elevesCibles(ctx.db, cibleEvenement(e)).length,
    lus: 0,
  };
  ctx.db.annonces.unshift(a);
  return a;
}

function envoyerRappelsCalendrier(ctx: Contexte, jours: string[]): void {
  const auj = ctx.aujourdhui;
  for (const e of ctx.db.evenements) {
    if (!e.visibleFamilles || !e.rappel || e.rappel === 'aucun' || e.debut.slice(0, 10) < auj) continue;
    const prevu = ajouterJours(e.debut.slice(0, 10), -Number(e.rappel.slice(2)));
    if (!jours.includes(prevu)) continue;
    const a = annonceRappel(ctx, e, AUTEUR_AUTOMATIQUE);
    ctx.journaliser('Rappel automatique envoyé', e.titre, undefined, `${a.destinataires} destinataires`);
  }
}

/** Une relance au plus par famille et par passage, aux décalages paramétrés autour de l'échéance (ex. -3, 7, 15). */
function envoyerRelances(ctx: Contexte, jours: string[]): void {
  const db = ctx.db;
  const dus = new Map<string, { montant: number; retard: boolean }>();
  for (const l of db.echeancier) {
    const du = reste(l);
    if (du <= 0) continue;
    const atteints = db.parametres.finances.relances.filter((d) => jours.includes(ajouterJours(l.echeance, d)));
    if (!atteints.length) continue;
    const x = dus.get(l.eleveId) ?? { montant: 0, retard: false };
    x.montant += du;
    x.retard ||= atteints.some((d) => d > 0);
    dus.set(l.eleveId, x);
  }
  let envoyees = 0;
  for (const [eleveId, x] of dus) {
    const e = db.eleves.find((v) => v.id === eleveId);
    const p = e ? payeurPrincipal(db, e) : undefined;
    if (!e || !p) continue;
    const montant = `${x.montant.toLocaleString('fr-FR')} F`;
    ctx.notifierFamille(e.id, 'Relance de paiement', x.retard ? `Kalanblown : ${montant} en retard pour ${e.prenom}. Merci de passer à la comptabilité ou de payer par Mobile Money.` : `Kalanblown : échéance proche, ${montant} à régler pour ${e.prenom}.`, { sms: true, seulementPrincipal: true });
    db.relances.push({ id: ctx.id('rel'), responsableId: p.id, date: ctx.maintenant, canal: 'sms', montant: x.montant, automatique: true });
    envoyees++;
  }
  if (envoyees) ctx.journaliser('Relances automatiques envoyées', `${envoyees} famille(s)`);
}
