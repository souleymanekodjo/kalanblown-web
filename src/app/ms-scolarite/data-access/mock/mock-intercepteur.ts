import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, delay, of, throwError } from 'rxjs';
import { MethodeApi } from './contexte';
import { MockDb } from './mock-db';
import { executer } from './routeur';
import { enregistrerHandlers } from './handlers';

/** Intercepteur terminal : joue le rôle du serveur pour toute requête /api/…, avec une latence réaliste. */
export const mockIntercepteur: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) return next(req);
  enregistrerHandlers();
  const mock = inject(MockDb);
  const auth = req.headers.get('Authorization');
  const token = auth?.startsWith('Bearer ') ? auth.slice(7) : null;
  const latence = 150 + Math.floor(Math.random() * 250);

  let reponse;
  try {
    reponse = executer(mock.db, { methode: req.method as MethodeApi, url: req.urlWithParams, body: req.body, token });
  } catch (e) {
    console.error('[mock] erreur interne', e);
    return throwError(() => new HttpErrorResponse({ status: 500, url: req.url, error: { message: 'Erreur interne du serveur simulé' } })).pipe(delay(latence));
  }
  if (reponse.modifie) mock.persister();

  const sortie: Observable<HttpEvent<unknown>> =
    reponse.status >= 400
      ? throwError(() => new HttpErrorResponse({ status: reponse.status, url: req.url, error: reponse.body }))
      : of(new HttpResponse({ status: reponse.status, body: reponse.body, url: req.url }));
  return sortie.pipe(delay(latence));
};
