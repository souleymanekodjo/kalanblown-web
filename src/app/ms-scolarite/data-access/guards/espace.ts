import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Toasts } from '@shared/ui/toasts';
import { estEspace } from '../../util-modeles/cycles';
import { Utilisateur } from '../stores/utilisateur';

/** RG-ACC-04 : un utilisateur ne peut ouvrir qu'un espace de son périmètre ; sinon retour à son espace. */
export const espaceAutorise: CanActivateFn = (route) => {
  const utilisateur = inject(Utilisateur);
  const router = inject(Router);
  const code = route.paramMap.get('espace');
  const { espaces } = utilisateur.espaces();
  if (estEspace(code) && espaces.includes(code)) return true;
  inject(Toasts).erreur("Cet espace n'est pas dans votre périmètre d'accès.");
  return router.createUrlTree([`/${espaces[0] ?? 'global'}/tableau-de-bord`]);
};
