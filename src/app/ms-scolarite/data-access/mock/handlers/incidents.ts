import { IncidentDto } from '../../../util-modeles/dto';
import { Incident } from '../../../util-modeles/modeles';
import { TYPES_INCIDENT } from '../../../util-modeles/libelles';
import { Contexte, Route } from '../contexte';
import { conflit, introuvable, invalide, refuse } from '../erreurs';
import { nomMembre } from '../service-bulletins';

function classeEleve(ctx: Contexte, eleveId: string) {
  const ins = ctx.db.inscriptions.find((i) => i.eleveId === eleveId && i.active);
  return ins ? ctx.db.classes.find((c) => c.id === ins.classeId) : undefined;
}

function dto(ctx: Contexte, i: Incident): IncidentDto {
  const e = ctx.db.eleves.find((x) => x.id === i.eleveId);
  const c = classeEleve(ctx, i.eleveId);
  return {
    id: i.id,
    dateHeure: i.dateHeure,
    eleveId: i.eleveId,
    eleveNom: e ? `${e.prenom} ${e.nom}` : i.eleveId,
    classeNom: c?.nom ?? '—',
    cycle: c?.cycle ?? null,
    type: i.type,
    lieu: i.lieu,
    description: i.description,
    soins: i.soins,
    declarant: nomMembre(ctx.db, i.declarantId),
    statut: i.statut,
    signatureDemandee: i.signatureDemandee,
    famillePrevenueLe: i.famillePrevenueLe,
    luLe: i.luLe,
    discipline: i.discipline,
    peutGerer: !c || ctx.peutSurCycle('incidents', 'gerer', c.cycle),
  };
}

function incident(ctx: Contexte, niveau: 'consulter' | 'gerer'): Incident {
  const i = ctx.db.incidents.find((x) => x.id === ctx.params['id']);
  if (!i) throw introuvable('Incident introuvable');
  const c = classeEleve(ctx, i.eleveId);
  if (c) ctx.exigerSurCycle('incidents', niveau, c.cycle);
  return i;
}

export const ROUTES_INCIDENTS: Route[] = [
  {
    methode: 'GET',
    motif: '/incidents',
    handler: (ctx) => {
      ctx.exiger('incidents', 'consulter');
      const visibles = new Set(ctx.cyclesVisibles);
      return ctx.db.incidents
        .filter((i) => {
          const c = classeEleve(ctx, i.eleveId);
          return !c || visibles.has(c.cycle);
        })
        .sort((a, b) => b.dateHeure.localeCompare(a.dateHeure))
        .map((i) => dto(ctx, i));
    },
  },
  {
    methode: 'POST',
    motif: '/incidents',
    handler: (ctx) => {
      const b = ctx.body as Partial<Incident>;
      const eleve = ctx.db.eleves.find((e) => e.id === b.eleveId);
      if (!eleve) throw invalide("Choisir l'élève concerné.");
      const c = classeEleve(ctx, eleve.id);
      if (c) ctx.exigerSurCycle('incidents', 'gerer', c.cycle);
      if (!b.type || !(TYPES_INCIDENT as readonly string[]).includes(b.type)) throw invalide("Choisir le type d'incident.");
      if (!b.lieu?.trim()) throw invalide('Indiquer le lieu.');
      if (!b.description?.trim()) throw invalide("Décrire brièvement l'incident.");
      const i: Incident = {
        id: ctx.id('inc'),
        eleveId: eleve.id,
        dateHeure: b.dateHeure ?? ctx.maintenant,
        type: b.type,
        lieu: b.lieu.trim(),
        description: b.description.trim(),
        soins: b.soins?.trim() || 'Aucun',
        declarantId: ctx.membre!.id,
        statut: 'declare',
        signatureDemandee: !!b.signatureDemandee,
      };
      ctx.db.incidents.unshift(i);
      ctx.journaliser('Incident déclaré', `${eleve.prenom} ${eleve.nom} · ${i.type}`);
      return dto(ctx, i);
    },
  },
  {
    methode: 'POST',
    motif: '/incidents/:id/prevenir',
    handler: (ctx) => {
      const i = incident(ctx, 'gerer');
      if (i.statut !== 'declare') throw conflit('La famille a déjà été prévenue.');
      const e = ctx.db.eleves.find((x) => x.id === i.eleveId)!;
      ctx.notifierFamille(i.eleveId, 'Incident', `Kalanblown : ${e.prenom} a eu un incident (${i.type.toLowerCase()}) à ${i.dateHeure.slice(11, 16)}. ${i.soins !== 'Aucun' ? 'Soins : ' + i.soins + '. ' : ''}Nous restons à votre disposition.`, { seulementPrincipal: true });
      i.statut = 'famille_prevenue';
      i.famillePrevenueLe = ctx.maintenant;
      ctx.journaliser('Famille prévenue (incident)', `${e.prenom} ${e.nom} · ${i.type}`);
      return dto(ctx, i);
    },
  },
  {
    methode: 'POST',
    motif: '/incidents/:id/lu',
    handler: (ctx) => {
      const i = incident(ctx, 'gerer');
      if (i.statut === 'declare') throw conflit("La famille n'a pas encore été prévenue.");
      if (i.statut === 'famille_prevenue') {
        i.statut = 'lu';
        i.luLe = ctx.maintenant;
      }
      return dto(ctx, i);
    },
  },
  {
    methode: 'PUT',
    motif: '/incidents/:id/discipline',
    handler: (ctx) => {
      const i = incident(ctx, 'gerer');
      const b = ctx.body as NonNullable<Incident['discipline']>;
      if (!b.faits?.trim()) throw invalide('Décrire les faits.');
      if (!['convocation', 'avertissement', 'blame', 'exclusion_temporaire', 'aucune'].includes(b.mesure)) throw invalide('Mesure inconnue.');
      if (b.mesure === 'exclusion_temporaire' && ctx.membre?.fonctionId !== 'fn-direction') throw refuse("L'exclusion temporaire est décidée par la direction.");
      i.discipline = { faits: b.faits.trim(), mesure: b.mesure, suivi: b.suivi?.trim() ?? '' };
      ctx.journaliser('Suivi disciplinaire', `${i.id} · ${b.mesure}`);
      return dto(ctx, i);
    },
  },
  {
    methode: 'POST',
    motif: '/incidents/:id/clore',
    handler: (ctx) => {
      const i = incident(ctx, 'gerer');
      if (i.statut === 'declare') throw conflit("Prévenir la famille avant de clore l'incident.");
      i.statut = 'clos';
      ctx.journaliser('Incident clos', i.id);
      return dto(ctx, i);
    },
  },
];
