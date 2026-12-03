import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { Toasts } from '@shared/ui/toasts';
import { SessionService } from '../auth/session';

/** Ajoute le jeton de session aux appels de l'API. */
export const jetonIntercepteur: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) return next(req);
  const token = inject(SessionService).jetonMemorise();
  return next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req);
};

/** 401 : session expirée. 403 et 5xx : message explicite (RG-ACC-07). Les 404, 409 et 422 sont traités par l'écran appelant. */
export const erreurIntercepteur: HttpInterceptorFn = (req, next) => {
  const session = inject(SessionService);
  const toasts = inject(Toasts);
  return next(req).pipe(
    catchError((e: unknown) => {
      if (e instanceof HttpErrorResponse && req.url.startsWith('/api/')) {
        const message = (e.error as { message?: string } | null)?.message;
        if (e.status === 401 && !req.url.includes('/auth/')) session.expirer(message ?? 'Session expirée : veuillez vous reconnecter');
        else if (e.status === 403 && !req.url.includes('/auth/')) toasts.erreur(message ?? 'Accès refusé');
        else if (e.status >= 500) toasts.erreur(message ?? 'Une erreur est survenue. Réessayez dans un instant.');
      }
      return throwError(() => e);
    }),
  );
};
