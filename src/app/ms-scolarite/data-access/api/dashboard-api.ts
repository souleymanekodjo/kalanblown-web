import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { DashboardDto } from '../../util-modeles/dto';

@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private readonly http = inject(HttpClient);
  charger(espace: string): Observable<DashboardDto> {
    return this.http.get<DashboardDto>('/api/dashboard', { params: { espace } });
  }
}
