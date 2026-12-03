import { Route } from '../contexte';
import { invalide } from '../erreurs';

/** Outils du panneau de démonstration : horloge simulée, boîte d'envoi des messages simulés. */
export const ROUTES_DEMO: Route[] = [
  { methode: 'GET', motif: '/demo/envois', handler: (ctx) => ctx.db.envois },
  {
    methode: 'GET',
    motif: '/demo/horloge',
    publique: true,
    handler: (ctx) => ({ maintenant: ctx.db.maintenant }),
  },
  {
    methode: 'PUT',
    motif: '/demo/horloge',
    handler: (ctx) => {
      const m = String((ctx.body as { maintenant?: string })?.maintenant ?? '');
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(m)) throw invalide('Format attendu : AAAA-MM-JJThh:mm');
      ctx.db.maintenant = m;
      return { maintenant: m };
    },
  },
];
