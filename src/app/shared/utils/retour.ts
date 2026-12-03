import { Location } from '@angular/common';
import { inject } from '@angular/core';
import { Router } from '@angular/router';

/** Retour à l'écran précédent ; si la page a été ouverte directement (lien, rechargement), va sur le repli. */
export function retourArriere(): (repli: unknown[]) => void {
  const location = inject(Location);
  const router = inject(Router);
  return (repli) => {
    const id = (location.getState() as { navigationId?: number } | null)?.navigationId ?? 1;
    if (id > 1) location.back();
    else void router.navigate(repli as string[]);
  };
}
