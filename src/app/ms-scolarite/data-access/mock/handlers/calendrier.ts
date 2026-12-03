import { CalendrierDto, EvenementDto } from '../../../util-modeles/dto';
import { CYCLE_CODES, CycleCode } from '../../../util-modeles/cycles';
import { Annonce, EvenementCalendrier, TypeEvenement } from '../../../util-modeles/modeles';
import { Contexte, Route } from '../contexte';
import { conflit, introuvable, invalide, refuse } from '../erreurs';

const TYPES: TypeEvenement[] = ['periode', 'cloture', 'conseil', 'bulletins', 'echeance', 'vacances', 'reunion', 'sortie', 'examen', 'autre'];
const RAPPELS = ['aucun', 'j-1', 'j-2', 'j-7'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_HEURE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function cyclesDe(ctx: Contexte, e: EvenementCalendrier): CycleCode[] {
  if (e.cycles.length) return e.cycles;
  const res = new Set<CycleCode>();
  for (const id of e.classeIds) {
    const c = ctx.db.classes.find((x) => x.id === id);
    if (c) res.add(c.cycle);
  }
  return [...res];
}

const gerables = (ctx: Contexte): CycleCode[] => CYCLE_CODES.filter((c) => ctx.peutSurCycle('communication', 'gerer', c) && (ctx.aPermission('communication.annonce_cycle') || CYCLE_CODES.every((x) => ctx.peutSurCycle('communication', 'gerer', x))));

function dto(ctx: Contexte, e: EvenementCalendrier): EvenementDto {
  const cycles = cyclesDe(ctx, e);
  const g = new Set(gerables(ctx));
  return {
    id: e.id,
    titre: e.titre,
    debut: e.debut,
    fin: e.fin,
    journee: e.journee,
    type: e.type,
    cycles,
    classes: e.classeIds.map((id) => ctx.db.classes.find((c) => c.id === id)?.nom ?? id),
    visibleFamilles: e.visibleFamilles,
    rappel: e.rappel ?? 'aucun',
    auto: !!e.auto,
    peutGerer: !e.auto && cycles.length > 0 && cycles.every((c) => g.has(c)),
  };
}

function lire(ctx: Contexte, id: string): EvenementCalendrier {
  const e = ctx.db.evenements.find((x) => x.id === id);
  if (!e) throw introuvable('Événement introuvable');
  return e;
}

function valider(ctx: Contexte, b: Partial<EvenementCalendrier>): Omit<EvenementCalendrier, 'id'> {
  if (!b.titre?.trim()) throw invalide("Donner un titre à l'événement.");
  if (!b.type || !TYPES.includes(b.type)) throw invalide("Choisir le type d'événement.");
  const journee = b.journee !== false;
  const fmt = journee ? DATE : DATE_HEURE;
  if (!b.debut || !fmt.test(b.debut)) throw invalide(journee ? 'Indiquer la date.' : 'Indiquer la date et l\'heure de début.');
  if (b.fin && (!fmt.test(b.fin) || b.fin < b.debut)) throw invalide('La fin doit suivre le début.');
  const cycles = (b.cycles ?? []).filter((c) => CYCLE_CODES.includes(c));
  if (!cycles.length) throw invalide('Choisir au moins un cycle concerné.');
  const g = new Set(gerables(ctx));
  const interdit = cycles.find((c) => !g.has(c));
  if (interdit) throw refuse("Vous ne pouvez pas créer d'événement pour ce cycle (directeur de cycle, secrétariat ou direction).");
  if (b.rappel && !RAPPELS.includes(b.rappel)) throw invalide('Rappel inconnu.');
  return { titre: b.titre.trim(), debut: b.debut, fin: b.fin || undefined, journee, cycles, classeIds: [], visibleFamilles: !!b.visibleFamilles, type: b.type, rappel: b.rappel ?? 'aucun' };
}

export const ROUTES_CALENDRIER: Route[] = [
  {
    methode: 'GET',
    motif: '/calendrier',
    handler: (ctx): CalendrierDto => {
      const visibles = new Set(ctx.cyclesVisibles);
      const an = ctx.db.annees.find((a) => a.active) ?? ctx.db.annees[0];
      return {
        anneeLibelle: an?.libelle ?? '',
        rentree: an?.debut ?? '',
        fin: an?.fin ?? '',
        evenements: ctx.db.evenements
          .filter((e) => cyclesDe(ctx, e).some((c) => visibles.has(c)))
          .sort((a, b) => a.debut.localeCompare(b.debut))
          .map((e) => dto(ctx, e)),
        cyclesGerables: gerables(ctx),
      };
    },
  },
  {
    methode: 'POST',
    motif: '/calendrier/evenements',
    handler: (ctx) => {
      const e: EvenementCalendrier = { id: ctx.id('evt'), ...valider(ctx, ctx.body as Partial<EvenementCalendrier>) };
      ctx.db.evenements.push(e);
      ctx.journaliser('Événement créé', e.titre, undefined, e.debut.slice(0, 10));
      return dto(ctx, e);
    },
  },
  {
    methode: 'PUT',
    motif: '/calendrier/evenements/:id',
    handler: (ctx) => {
      const e = lire(ctx, ctx.params['id']);
      if (e.auto) throw conflit('Cet événement est généré par les périodes de l’année : modifier la période dans les paramètres.');
      if (!dto(ctx, e).peutGerer) throw refuse("Vous ne pouvez pas modifier cet événement.");
      const v = valider(ctx, ctx.body as Partial<EvenementCalendrier>);
      ctx.journaliser('Événement modifié', e.titre, e.debut.slice(0, 10), v.debut.slice(0, 10));
      Object.assign(e, v);
      return dto(ctx, e);
    },
  },
  {
    methode: 'DELETE',
    motif: '/calendrier/evenements/:id',
    handler: (ctx) => {
      const e = lire(ctx, ctx.params['id']);
      if (e.auto) throw conflit('Cet événement est généré par les périodes de l’année : il ne peut pas être supprimé.');
      if (!dto(ctx, e).peutGerer) throw refuse("Vous ne pouvez pas supprimer cet événement.");
      ctx.db.evenements = ctx.db.evenements.filter((x) => x.id !== e.id);
      ctx.journaliser('Événement supprimé', e.titre);
      return { ok: true };
    },
  },
  {
    methode: 'POST',
    motif: '/calendrier/evenements/:id/rappel',
    handler: (ctx) => {
      const e = lire(ctx, ctx.params['id']);
      if (!e.visibleFamilles) throw conflit("Cet événement n'est pas visible des familles : cochez « Visible des familles » avant d'envoyer un rappel.");
      if (!dto(ctx, e).peutGerer && !ctx.aPermission('communication.annonce_cycle')) throw refuse("Vous ne pouvez pas envoyer de rappel pour cet événement.");
      const cycles = cyclesDe(ctx, e);
      const eleves = ctx.db.inscriptions.filter((i) => i.active && cycles.includes(ctx.db.classes.find((c) => c.id === i.classeId)?.cycle as CycleCode)).length;
      const a: Annonce = {
        id: ctx.id('ann'),
        titre: `Rappel : ${e.titre}`,
        contenu: `Nous vous rappelons : ${e.titre}, le ${e.debut.slice(8, 10)}/${e.debut.slice(5, 7)}/${e.debut.slice(0, 4)}${e.journee ? '' : ' à ' + e.debut.slice(11, 16)}.`,
        cible: { type: 'cycle', ids: cycles },
        auteurId: ctx.membre!.id,
        creeLe: ctx.maintenant,
        envoyeeLe: ctx.maintenant,
        statut: 'envoyee',
        destinataires: eleves,
        lus: 0,
      };
      ctx.db.annonces.unshift(a);
      ctx.journaliser('Rappel envoyé aux familles', e.titre, undefined, `${eleves} destinataires`);
      return { destinataires: eleves };
    },
  },
];
