import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Db } from '../../util-modeles/db';
import { EnvoiSimule } from '../../util-modeles/modeles';

/** Outils de démonstration du faux backend (horloge simulée, messages « envoyés », sauvegarde des données). */
@Injectable({ providedIn: 'root' })
export class DemoApi {
  private readonly http = inject(HttpClient);

  envois(): Observable<EnvoiSimule[]> {
    return this.http.get<EnvoiSimule[]>('/api/demo/envois');
  }
  horloge(): Observable<{ maintenant: string }> {
    return this.http.get<{ maintenant: string }>('/api/demo/horloge');
  }
  fixerHorloge(maintenant: string): Observable<{ maintenant: string }> {
    return this.http.put<{ maintenant: string }>('/api/demo/horloge', { maintenant });
  }
  exporter(): Observable<Db> {
    return this.http.get<Db>('/api/demo/export');
  }
  importer(db: unknown): Observable<unknown> {
    return this.http.post('/api/demo/import', db);
  }
  reinitialiser(): Observable<unknown> {
    return this.http.post('/api/demo/reinitialiser', {});
  }
}
