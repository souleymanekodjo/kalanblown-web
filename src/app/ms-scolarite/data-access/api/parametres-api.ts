import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ReglesParamDto, LigneNiveauDto, MatieresParamDto, NotationParamDto, PeriodeParamDto } from '../../util-modeles/dto';
import { Etablissement, ParametresNotation } from '../../util-modeles/modeles';

@Injectable({ providedIn: 'root' })
export class ParametresApi {
  private readonly http = inject(HttpClient);

  etablissement(): Observable<Etablissement> {
    return this.http.get<Etablissement>('/api/parametres/etablissement');
  }
  majEtablissement(e: Partial<Etablissement>): Observable<Etablissement> {
    return this.http.put<Etablissement>('/api/parametres/etablissement', e);
  }
  niveaux(): Observable<LigneNiveauDto[]> {
    return this.http.get<LigneNiveauDto[]>('/api/parametres/niveaux');
  }
  majNiveau(id: string, corps: { actif?: boolean; ageMin?: number }): Observable<{ ok: boolean }> {
    return this.http.put<{ ok: boolean }>(`/api/parametres/niveaux/${id}`, corps);
  }
  matieres(niveauId?: string): Observable<MatieresParamDto> {
    return this.http.get<MatieresParamDto>('/api/parametres/matieres', { params: niveauId ? { niveauId } : {} });
  }
  majMatiere(id: string, corps: { coefficient?: number; heures?: number; noteSur?: number; compteComposition?: boolean }): Observable<MatieresParamDto> {
    return this.http.put<MatieresParamDto>(`/api/parametres/matieres/${id}`, corps);
  }
  ajouterMatiere(corps: { niveauId: string; matiereId?: string; nom?: string; coefficient?: number; heures?: number }): Observable<MatieresParamDto> {
    return this.http.post<MatieresParamDto>('/api/parametres/matieres', corps);
  }
  retirerMatiere(id: string): Observable<MatieresParamDto> {
    return this.http.delete<MatieresParamDto>(`/api/parametres/matieres/${id}`);
  }
  notation(): Observable<NotationParamDto> {
    return this.http.get<NotationParamDto>('/api/parametres/notation');
  }
  majNotation(corps: { notation?: Partial<ParametresNotation>; periodes?: Partial<PeriodeParamDto>[] }): Observable<NotationParamDto> {
    return this.http.put<NotationParamDto>('/api/parametres/notation', corps);
  }
  regles(): Observable<ReglesParamDto> {
    return this.http.get<ReglesParamDto>('/api/parametres/regles');
  }
  majRegles(corps: { [K in keyof ReglesParamDto]?: Partial<ReglesParamDto[K]> }): Observable<ReglesParamDto> {
    return this.http.put<ReglesParamDto>('/api/parametres/regles', corps);
  }
}
