import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { CompteDemoDto, SessionDto } from '../../util-modeles/dto';
import { CompteursDto } from '../../util-modeles/dto';
import { NotificationWeb } from '../../util-modeles/modeles';

@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  connexion(identifiant: string, motDePasse: string): Observable<SessionDto> {
    return this.http.post<SessionDto>('/api/auth/connexion', { identifiant, motDePasse });
  }
  session(): Observable<SessionDto> {
    return this.http.get<SessionDto>('/api/auth/session');
  }
  comptesDemo(): Observable<CompteDemoDto[]> {
    return this.http.get<CompteDemoDto[]>('/api/auth/comptes-demo');
  }
  memoriserEspace(espace: string): Observable<unknown> {
    return this.http.put('/api/auth/dernier-espace', { espace });
  }
  compteurs(): Observable<CompteursDto> {
    return this.http.get<CompteursDto>('/api/compteurs');
  }
  notifications(): Observable<NotificationWeb[]> {
    return this.http.get<NotificationWeb[]>('/api/notifications');
  }
  notificationLue(id: string): Observable<unknown> {
    return this.http.post(`/api/notifications/${id}/lue`, {});
  }
  toutesLues(): Observable<unknown> {
    return this.http.post('/api/notifications/toutes-lues', {});
  }
}
