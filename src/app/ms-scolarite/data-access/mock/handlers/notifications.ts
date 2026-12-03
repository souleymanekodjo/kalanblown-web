import { Contexte, Route } from '../contexte';
import { introuvable } from '../erreurs';
import { CompteursDto } from '../../../util-modeles/dto';
import { droitEspace, niveauAuMoins } from '../../../util-acces/acces';
import { Tache } from '../../../util-modeles/modeles';
import { ORDRE_PRIORITE } from '../taches';

/** Tâches visibles par l'utilisateur : droit de consultation du domaine et cycle dans le périmètre (RG-ACC). */
export function tachesVisibles(ctx: Contexte): Tache[] {
  const perimetre = ctx.perimetre;
  return ctx.db.taches.filter((t) => {
    if (!t.auto) return !t.responsableId || t.responsableId === ctx.auteur.id;
    if (t.cycle) return perimetre.includes(t.cycle) && ctx.peutSurCycle(t.domaine, 'consulter', t.cycle);
    return niveauAuMoins(droitEspace(ctx.acces, t.domaine, 'global'), 'consulter');
  });
}

export const ROUTES_NOTIFICATIONS: Route[] = [
  {
    methode: 'GET',
    motif: '/notifications',
    handler: (ctx) => ctx.db.notifications.filter((n) => n.membreId === ctx.auteur.id).sort((a, b) => b.dateHeure.localeCompare(a.dateHeure)),
  },
  {
    methode: 'POST',
    motif: '/notifications/:id/lue',
    handler: (ctx) => {
      const n = ctx.db.notifications.find((x) => x.id === ctx.params['id'] && x.membreId === ctx.auteur.id);
      if (!n) throw introuvable('Notification introuvable');
      n.lu = true;
      return n;
    },
  },
  {
    methode: 'POST',
    motif: '/notifications/toutes-lues',
    handler: (ctx) => {
      ctx.db.notifications.filter((n) => n.membreId === ctx.auteur.id).forEach((n) => (n.lu = true));
      return null;
    },
  },
  {
    methode: 'GET',
    motif: '/compteurs',
    handler: (ctx): CompteursDto => {
      const taches = tachesVisibles(ctx).filter((t) => t.statut === 'ouverte');
      const parType = (type: string) => taches.filter((t) => t.type === type).length;
      return {
        taches: taches.length,
        admissions: ctx.db.admissions.filter((d) => d.statut === 'nouveau' || d.statut === 'en_verification').length,
        bulletins: parType('bulletin_a_valider'),
        incidents: parType('incident'),
        notifications: ctx.db.notifications.filter((n) => n.membreId === ctx.auteur.id && !n.lu).length,
      };
    },
  },
  {
    methode: 'GET',
    motif: '/taches',
    handler: (ctx) => {
      const statut = ctx.query.get('statut');
      return tachesVisibles(ctx)
        .filter((t) => !statut || t.statut === statut)
        .sort((a, b) => ORDRE_PRIORITE[a.priorite] - ORDRE_PRIORITE[b.priorite] || (a.echeance ?? '9').localeCompare(b.echeance ?? '9'));
    },
  },
  {
    methode: 'POST',
    motif: '/taches',
    handler: (ctx) => {
      const b = ctx.body as { titre: string; detail?: string; echeance?: string; priorite?: Tache['priorite'] };
      const t: Tache = {
        id: ctx.id('tch'),
        type: 'manuelle',
        titre: b.titre,
        detail: b.detail ?? '',
        priorite: b.priorite ?? 'normale',
        domaine: 'communication',
        responsableId: ctx.auteur.id,
        echeance: b.echeance,
        lien: '/global/a-traiter',
        statut: 'ouverte',
        auto: false,
        creeLe: ctx.maintenant,
      };
      ctx.db.taches.push(t);
      return t;
    },
  },
  {
    methode: 'POST',
    motif: '/taches/:id/faite',
    handler: (ctx) => {
      const t = ctx.db.taches.find((x) => x.id === ctx.params['id']);
      if (!t) throw introuvable('Tâche introuvable');
      t.statut = 'faite';
      t.faiteLe = ctx.maintenant;
      return t;
    },
  },
];
