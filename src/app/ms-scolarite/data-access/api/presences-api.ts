import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AbsenceDto, AppelDto, JourPresencesDto, MarquePresence, PresenceEleveDto } from '../../util-modeles/dto';
import { MotifAbsence } from '../../util-modeles/modeles';

@Injectable({ providedIn: 'root' })
export class PresencesApi {
  private readonly http = inject(HttpClient);

  jour(espace: string, date?: string): Observable<JourPresencesDto> {
    return this.http.get<JourPresencesDto>('/api/presences/jour', { params: { espace, ...(date ? { date } : {}) } });
  }
  appel(classeId: string, date?: string, creneau?: string): Observable<AppelDto> {
    return this.http.get<AppelDto>('/api/presences/appel', { params: { classeId, ...(date ? { date } : {}), ...(creneau ? { creneau } : {}) } });
  }
  enregistrerAppel(corps: { classeId: string; date: string; creneau: string; valider: boolean; lignes: { eleveId: string; statut: MarquePresence; heureArrivee?: string }[] }): Observable<AppelDto> {
    return this.http.put<AppelDto>('/api/presences/appel', corps);
  }
  absences(espace: string, filtre: 'toutes' | 'justifications' | 'absences'): Observable<AbsenceDto[]> {
    return this.http.get<AbsenceDto[]>('/api/presences/absences', { params: { espace, filtre } });
  }
  justifier(presenceId: string, corps: { statut: 'acceptee' | 'refusee'; motif: MotifAbsence; precision?: string }): Observable<AbsenceDto> {
    return this.http.post<AbsenceDto>(`/api/presences/${presenceId}/justification`, corps);
  }
  eleve(eleveId: string, mois?: string): Observable<PresenceEleveDto> {
    return this.http.get<PresenceEleveDto>(`/api/eleves/${eleveId}/presences`, { params: mois ? { mois } : {} });
  }
}
