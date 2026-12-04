import { Contexte, Handler, MethodeApi, ReponseApi, RequeteApi, Route } from './contexte';
import { ErreurApi, introuvable, nonAuthentifie } from './erreurs';
import { Db } from '../../util-modeles/db';
import { amorcerPlanificateur, executerPlanifications } from './planificateur';
import { synchroniserTaches } from './taches';

interface RouteCompilee extends Route {
  regex: RegExp;
  noms: string[];
}

const ROUTES: RouteCompilee[] = [];

export function enregistrer(routes: Route[]): void {
  for (const r of routes) {
    const noms: string[] = [];
    const source = r.motif.replace(/:([a-zA-Z]+)/g, (_m, nom: string) => {
      noms.push(nom);
      return '([^/]+)';
    });
    ROUTES.push({ ...r, regex: new RegExp(`^${source}$`), noms });
  }
}

export function trouver(methode: MethodeApi, chemin: string): { route: RouteCompilee; params: Record<string, string> } | null {
  for (const route of ROUTES) {
    if (route.methode !== methode) continue;
    const m = route.regex.exec(chemin);
    if (m) {
      const params: Record<string, string> = {};
      route.noms.forEach((n, i) => (params[n] = decodeURIComponent(m[i + 1])));
      return { route, params };
    }
  }
  return null;
}

/** Exécute une requête contre la base fournie (fonction pure vis-à-vis d'Angular : testable). */
export function executer(db: Db, req: RequeteApi): ReponseApi {
  const chemin = req.url.split('?')[0].replace(/^\/api/, '');
  const trouve = trouver(req.methode, chemin);
  if (!trouve) return { status: 404, body: { message: `Route inconnue : ${req.methode} ${chemin}` }, modifie: false };
  try {
    const membre = req.token ? (db.membres.find((m) => m.id === req.token) ?? null) : null;
    if (!trouve.route.publique && (!membre || membre.statut === 'suspendu')) throw nonAuthentifie();
    const ctx = new Contexte(db, trouve.params, req.url, req.body, membre);
    const modifie = req.methode !== 'GET';
    if (modifie) amorcerPlanificateur(db);
    const body = (trouve.route.handler as Handler)(ctx);
    if (modifie) {
      executerPlanifications(db);
      synchroniserTaches(db);
    }
    return { status: req.methode === 'POST' && body !== undefined ? 201 : 200, body: body ?? null, modifie };
  } catch (e) {
    if (e instanceof ErreurApi) return { status: e.status, body: { message: e.message, details: e.details }, modifie: false };
    throw e;
  }
}

export { introuvable };
