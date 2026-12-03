import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { DeveloppementClasseDto, DeveloppementEleveDto, JournalDto } from '../../util-modeles/dto';
import { NiveauDeveloppement, TypeEvenementCreche } from '../../util-modeles/modeles';

@Injectable({ providedIn: 'root' })
export class PrescolaireApi {
  private readonly http = inject(HttpClient);

  journal(classeId?: string): Observable<JournalDto> {
    return this.http.get<JournalDto>('/api/journal', { params: classeId ? { classeId } : {} });
  }
  evenement(corps: { eleveId: string; type: TypeEvenementCreche; valeur?: string; detail?: string; personne?: string }): Observable<JournalDto> {
    return this.http.post<JournalDto>('/api/journal/evenements', corps);
  }
  activite(corps: { classeId: string; libelle: string; heure?: string }): Observable<JournalDto> {
    return this.http.post<JournalDto>('/api/journal/activite', corps);
  }
  diffuser(corps: { classeId: string; message: string }): Observable<{ envoyes: number }> {
    return this.http.post<{ envoyes: number }>('/api/journal/diffusion', corps);
  }
  developpement(cycle: 'creche' | 'maternelle', classeId?: string, periodeId?: string): Observable<DeveloppementClasseDto> {
    return this.http.get<DeveloppementClasseDto>('/api/developpement', { params: { cycle, ...(classeId ? { classeId } : {}), ...(periodeId ? { periodeId } : {}) } });
  }
  noter(corps: { eleveId: string; periodeId: string; domaine: string; niveau: NiveauDeveloppement; observation?: string }): Observable<DeveloppementClasseDto> {
    return this.http.put<DeveloppementClasseDto>('/api/developpement', corps);
  }
  developpementEleve(id: string): Observable<DeveloppementEleveDto> {
    return this.http.get<DeveloppementEleveDto>(`/api/developpement/eleve/${id}`);
  }
}
