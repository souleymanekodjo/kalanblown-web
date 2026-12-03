import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { RapportAcademiqueDto, RapportEffectifsDto, RapportFinancesDto, RapportPresenceDto } from '../../util-modeles/dto';
import { EspaceCode } from '../../util-modeles/cycles';

@Injectable({ providedIn: 'root' })
export class RapportsApi {
  private readonly http = inject(HttpClient);

  private params(espace: EspaceCode, periodeId?: string): HttpParams {
    let p = new HttpParams().set('espace', espace);
    if (periodeId) p = p.set('periodeId', periodeId);
    return p;
  }

  academique(espace: EspaceCode, periodeId?: string): Observable<RapportAcademiqueDto> {
    return this.http.get<RapportAcademiqueDto>('/api/rapports/academique', { params: this.params(espace, periodeId) });
  }
  presence(espace: EspaceCode, periodeId?: string): Observable<RapportPresenceDto> {
    return this.http.get<RapportPresenceDto>('/api/rapports/presence', { params: this.params(espace, periodeId) });
  }
  finances(espace: EspaceCode, periodeId?: string): Observable<RapportFinancesDto> {
    return this.http.get<RapportFinancesDto>('/api/rapports/finances', { params: this.params(espace, periodeId) });
  }
  effectifs(espace: EspaceCode, periodeId?: string): Observable<RapportEffectifsDto> {
    return this.http.get<RapportEffectifsDto>('/api/rapports/effectifs', { params: this.params(espace, periodeId) });
  }
}
