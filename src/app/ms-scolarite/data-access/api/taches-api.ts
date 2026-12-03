import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { PrioriteTache, Tache } from '../../util-modeles/modeles';

@Injectable({ providedIn: 'root' })
export class TachesApi {
  private readonly http = inject(HttpClient);

  liste(statut?: Tache['statut']): Observable<Tache[]> {
    return this.http.get<Tache[]>('/api/taches', { params: statut ? { statut } : {} });
  }
  creer(corps: { titre: string; detail?: string; echeance?: string; priorite?: PrioriteTache }): Observable<Tache> {
    return this.http.post<Tache>('/api/taches', corps);
  }
  faite(id: string): Observable<Tache> {
    return this.http.post<Tache>(`/api/taches/${id}/faite`, {});
  }
}
