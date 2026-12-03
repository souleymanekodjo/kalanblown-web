import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, catchError, delay, from, map, of, throwError } from 'rxjs';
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

  // Outils de démonstration qui touchent à la base elle-même (hors du faux serveur métier).
  const special = outilDemo(req.url, req.method, req.body, mock);
  if (special) return special.pipe(delay(latence));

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

function outilDemo(url: string, methode: string, body: unknown, mock: MockDb): Observable<HttpEvent<unknown>> | null {
  const ok = (corps: unknown) => of(new HttpResponse({ status: 200, body: corps, url }));
  if (url === '/api/demo/export' && methode === 'GET') return ok(mock.db);
  if (url === '/api/demo/import' && methode === 'POST') {
    return from(mock.importer(JSON.stringify(body))).pipe(
      map(() => new HttpResponse({ status: 200, body: null, url }) as HttpEvent<unknown>),
      catchError((e: Error) => throwError(() => new HttpErrorResponse({ status: 422, url, error: { message: e.message } }))),
    );
  }
  if (url === '/api/demo/reinitialiser' && methode === 'POST') return from(mock.reinitialiser()).pipe(map(() => new HttpResponse({ status: 200, body: null, url }) as HttpEvent<unknown>));
  return null;
}
