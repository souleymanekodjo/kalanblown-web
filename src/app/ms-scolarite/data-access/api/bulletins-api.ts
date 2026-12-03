import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { BulletinDto, BulletinsListeDto, DetailBulletinsClasseDto, GrilleNotesDto } from '../../util-modeles/dto';
import { Mention } from '../../util-modeles/modeles';

@Injectable({ providedIn: 'root' })
export class BulletinsApi {
  private readonly http = inject(HttpClient);

  liste(espace: string, periodeId?: string): Observable<BulletinsListeDto> {
    return this.http.get<BulletinsListeDto>('/api/bulletins', { params: { espace, ...(periodeId ? { periodeId } : {}) } });
  }
  classe(classeId: string, periodeId?: string): Observable<DetailBulletinsClasseDto> {
    return this.http.get<DetailBulletinsClasseDto>(`/api/bulletins/classe/${classeId}`, { params: periodeId ? { periodeId } : {} });
  }
  changerEtape(classeId: string, corps: { periodeId: string; sens: 'avancer' | 'reculer'; commentaire?: string; dateConseil?: string }): Observable<DetailBulletinsClasseDto> {
    return this.http.post<DetailBulletinsClasseDto>(`/api/bulletins/classe/${classeId}/etape`, corps);
  }
  exception(classeId: string, corps: { periodeId: string; eleveId: string; matiereId: string; motif: string }): Observable<DetailBulletinsClasseDto> {
    return this.http.post<DetailBulletinsClasseDto>(`/api/bulletins/classe/${classeId}/exception`, corps);
  }
  eleve(eleveId: string, periodeId?: string): Observable<BulletinDto> {
    return this.http.get<BulletinDto>(`/api/bulletins/eleve/${eleveId}`, { params: periodeId ? { periodeId } : {} });
  }
  majEleve(eleveId: string, corps: { periodeId: string; appreciationGenerale?: string; mentionConseil?: Mention; appreciationConseil?: string }): Observable<BulletinDto> {
    return this.http.put<BulletinDto>(`/api/bulletins/eleve/${eleveId}`, corps);
  }
}

export interface ClasseNotesDto {
  id: string;
  nom: string;
  cycle: string;
  matieres: { id: string; nom: string }[];
}

@Injectable({ providedIn: 'root' })
export class NotesApi {
  private readonly http = inject(HttpClient);

  classes(espace: string): Observable<ClasseNotesDto[]> {
    return this.http.get<ClasseNotesDto[]>('/api/notes/classes', { params: { espace } });
  }
  grille(classeId: string, matiereId: string, periodeId?: string): Observable<GrilleNotesDto> {
    return this.http.get<GrilleNotesDto>('/api/notes/grille', { params: { classeId, matiereId, ...(periodeId ? { periodeId } : {}) } });
  }
  enregistrer(corps: {
    classeId: string;
    matiereId: string;
    periodeId: string;
    notes: { evaluationId: string; eleveId: string; valeur: number | null; absent?: boolean }[];
    appreciations?: Record<string, string>;
    valider?: boolean;
  }): Observable<GrilleNotesDto> {
    return this.http.put<GrilleNotesDto>('/api/notes/grille', corps);
  }
}
