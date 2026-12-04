import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { EspaceCode } from '../../util-modeles/cycles';
import { CalendrierDto, EvenementDto } from '../../util-modeles/dto';

export type CorpsEvenement = Pick<EvenementDto, 'titre' | 'type' | 'debut' | 'fin' | 'journee' | 'cycles' | 'classeIds' | 'visibleFamilles' | 'rappel'>;

@Injectable({ providedIn: 'root' })
export class CalendrierApi {
  private readonly http = inject(HttpClient);

  charger(espace: EspaceCode): Observable<CalendrierDto> {
    return this.http.get<CalendrierDto>('/api/calendrier', { params: { espace } });
  }
  creer(corps: CorpsEvenement): Observable<EvenementDto> {
    return this.http.post<EvenementDto>('/api/calendrier/evenements', corps);
  }
  modifier(id: string, corps: CorpsEvenement): Observable<EvenementDto> {
    return this.http.put<EvenementDto>(`/api/calendrier/evenements/${id}`, corps);
  }
  supprimer(id: string): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(`/api/calendrier/evenements/${id}`);
  }
  rappel(id: string): Observable<{ destinataires: number }> {
    return this.http.post<{ destinataires: number }>(`/api/calendrier/evenements/${id}/rappel`, {});
  }
}
