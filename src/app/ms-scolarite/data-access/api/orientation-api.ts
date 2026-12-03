import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { EspaceCode } from '../../util-modeles/cycles';
import { CandidatDto, OrientationDto, VoeuxDto } from '../../util-modeles/dto';

@Injectable({ providedIn: 'root' })
export class OrientationApi {
  private readonly http = inject(HttpClient);

  liste(espace: EspaceCode): Observable<OrientationDto> {
    return this.http.get<OrientationDto>('/api/orientation', { params: { espace } });
  }
  majCandidat(id: string, corps: { dossierComplet?: boolean; identiteVerifiee?: boolean; resultat?: 'admis' | 'ajourne' | null }): Observable<CandidatDto> {
    return this.http.put<CandidatDto>(`/api/orientation/candidats/${id}`, corps);
  }
  avis(eleveId: string, avisConseil: string): Observable<VoeuxDto> {
    return this.http.put<VoeuxDto>(`/api/orientation/voeux/${eleveId}`, { avisConseil });
  }
}
