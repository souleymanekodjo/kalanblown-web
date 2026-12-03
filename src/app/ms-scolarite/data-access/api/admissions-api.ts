import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AdmissionDetailDto, AdmissionListeDto } from '../../util-modeles/dto';
import { DemandeAdmission, StatutAdmission } from '../../util-modeles/modeles';

@Injectable({ providedIn: 'root' })
export class AdmissionsApi {
  private readonly http = inject(HttpClient);

  liste(espace: string): Observable<AdmissionListeDto[]> {
    return this.http.get<AdmissionListeDto[]>('/api/admissions', { params: { espace } });
  }
  detail(id: string): Observable<AdmissionDetailDto> {
    return this.http.get<AdmissionDetailDto>(`/api/admissions/${id}`);
  }
  creer(corps: Partial<DemandeAdmission>): Observable<AdmissionDetailDto> {
    return this.http.post<AdmissionDetailDto>('/api/admissions', corps);
  }
  modifier(id: string, corps: Partial<DemandeAdmission>): Observable<AdmissionDetailDto> {
    return this.http.put<AdmissionDetailDto>(`/api/admissions/${id}`, corps);
  }
  piece(id: string, type: string, recue: boolean): Observable<AdmissionDetailDto> {
    return this.http.post<AdmissionDetailDto>(`/api/admissions/${id}/pieces`, { type, recue });
  }
  transition(id: string, statut: StatutAdmission, motif?: string, classeId?: string): Observable<AdmissionDetailDto & { eleveId?: string }> {
    return this.http.post<AdmissionDetailDto & { eleveId?: string }>(`/api/admissions/${id}/transition`, { statut, motif, classeId });
  }
}
