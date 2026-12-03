import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { MICROSERVICE } from '../ms/registre';
import { SessionService } from './session';

/** Exige une session ouverte ; la restaure depuis le jeton mémorisé au rechargement de la page. */
export const sessionRequise: CanActivateFn = (_route, state) => {
  const session = inject(SessionService);
  const router = inject(Router);
  if (session.connecte()) return true;
  return session.restaurer().pipe(map((ok) => (ok ? true : router.createUrlTree(['/connexion'], { queryParams: { retour: state.url } }))));
};

/** Page de connexion : redirige vers l'application si une session existe déjà. */
export const visiteurSeulement: CanActivateFn = () => {
  const session = inject(SessionService);
  const router = inject(Router);
  if (session.connecte()) return router.createUrlTree(['/']);
  return session.restaurer().pipe(map((ok) => (ok ? router.createUrlTree(['/']) : true)));
};

/** Page d'accueil « / » : envoie vers l'espace par défaut du micro-service (dernier espace utilisé, ou espace verrouillé). */
export const accueil: CanActivateFn = () => {
  const session = inject(SessionService);
  const ms = inject(MICROSERVICE);
  return inject(Router).createUrlTree([ms.accueil(session.session()!)]);
};

/** Charge les données de référence du micro-service avant d'afficher le cadre. */
export const referentielCharge: CanActivateFn = () => inject(MICROSERVICE).initialiser().pipe(map(() => true));
