import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { CaseEdtDto, EdtDto, RemplacementDto } from '../../util-modeles/dto';

@Injectable({ providedIn: 'root' })
export class EdtApi {
  private readonly http = inject(HttpClient);

  semaine(espace: string, vue: EdtDto['vue'], id?: string): Observable<EdtDto> {
    return this.http.get<EdtDto>('/api/edt', { params: { espace, vue, ...(id ? { id } : {}) } });
  }
  deplacer(id: string, corps: { jour?: number; debut?: string; fin?: string; salleId?: string; enseignantId?: string; matiereId?: string }): Observable<CaseEdtDto> {
    return this.http.put<CaseEdtDto>(`/api/edt/creneaux/${id}`, corps);
  }
  ajouter(corps: { classeId: string; matiereId: string; jour: number; debut: string; fin: string; enseignantId?: string; salleId?: string }): Observable<CaseEdtDto> {
    return this.http.post<CaseEdtDto>('/api/edt/creneaux', corps);
  }
  supprimer(id: string): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(`/api/edt/creneaux/${id}`);
  }
  remplacements(espace: string): Observable<RemplacementDto[]> {
    return this.http.get<RemplacementDto[]>('/api/edt/remplacements', { params: { espace } });
  }
  designerRemplacant(creneauId: string, remplacantId: string | null): Observable<RemplacementDto[]> {
    return this.http.put<RemplacementDto[]>(`/api/edt/creneaux/${creneauId}/remplacant`, { remplacantId });
  }
}
