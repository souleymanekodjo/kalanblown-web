import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { EspaceCode } from '../../util-modeles/cycles';
import { IncidentDto } from '../../util-modeles/dto';

@Injectable({ providedIn: 'root' })
export class IncidentsApi {
  private readonly http = inject(HttpClient);

  liste(espace: EspaceCode): Observable<IncidentDto[]> {
    return this.http.get<IncidentDto[]>('/api/incidents', { params: { espace } });
  }
  declarer(corps: { eleveId: string; type: string; lieu: string; description: string; soins?: string; signatureDemandee?: boolean }): Observable<IncidentDto> {
    return this.http.post<IncidentDto>('/api/incidents', corps);
  }
  prevenir(id: string): Observable<IncidentDto> {
    return this.http.post<IncidentDto>(`/api/incidents/${id}/prevenir`, {});
  }
  marquerLu(id: string): Observable<IncidentDto> {
    return this.http.post<IncidentDto>(`/api/incidents/${id}/lu`, {});
  }
  discipline(id: string, corps: { faits: string; mesure: string; suivi: string }): Observable<IncidentDto> {
    return this.http.put<IncidentDto>(`/api/incidents/${id}/discipline`, corps);
  }
  clore(id: string): Observable<IncidentDto> {
    return this.http.post<IncidentDto>(`/api/incidents/${id}/clore`, {});
  }
}
