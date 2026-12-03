import { HttpErrorResponse } from '@angular/common/http';

/** Message lisible d'une erreur HTTP de l'API (corps `{ message }`). */
export function messageErreur(e: unknown, defaut = 'Une erreur est survenue'): string {
  if (e instanceof HttpErrorResponse) return (e.error as { message?: string } | null)?.message ?? defaut;
  return defaut;
}

/** Détails structurés d'une erreur 409 / 422, si présents. */
export function detailsErreur<T = unknown>(e: unknown): T | undefined {
  return e instanceof HttpErrorResponse ? ((e.error as { details?: T } | null)?.details ?? undefined) : undefined;
}
