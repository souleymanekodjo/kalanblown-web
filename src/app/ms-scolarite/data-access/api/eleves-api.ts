import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ActiviteDto, ClasseDto, EleveListeDto, FicheEleveDto } from '../../util-modeles/dto';
import { DocumentEleve, Eleve, Responsable, TypeDocument } from '../../util-modeles/modeles';
import { EspaceCode } from '../../util-modeles/cycles';

export interface DetailClasseDto {
  classe: ClasseDto;
  eleves: { id: string; matricule: string; nom: string; prenom: string; sexe: 'F' | 'M'; statut: string; parent: string }[];
  enseignants: { membreId: string; nom: string; role: string; matiereId?: string }[];
}

@Injectable({ providedIn: 'root' })
export class ElevesApi {
  private readonly http = inject(HttpClient);

  liste(espace: EspaceCode): Observable<EleveListeDto[]> {
    return this.http.get<EleveListeDto[]>('/api/eleves', { params: { espace } });
  }
  fiche(id: string): Observable<FicheEleveDto> {
    return this.http.get<FicheEleveDto>(`/api/eleves/${id}`);
  }
  historique(id: string): Observable<ActiviteDto[]> {
    return this.http.get<ActiviteDto[]>(`/api/eleves/${id}/historique`);
  }
  modifier(id: string, corps: Partial<Eleve>): Observable<FicheEleveDto> {
    return this.http.put<FicheEleveDto>(`/api/eleves/${id}`, corps);
  }
  modifierResponsable(id: string, corps: Partial<Responsable>): Observable<Responsable> {
    return this.http.put<Responsable>(`/api/responsables/${id}`, corps);
  }
  ajouterDocument(id: string, corps: { type: TypeDocument; nom: string; dateExpiration?: string }): Observable<DocumentEleve> {
    return this.http.post<DocumentEleve>(`/api/eleves/${id}/documents`, corps);
  }
  changerClasse(id: string, classeId: string, motif: string): Observable<FicheEleveDto> {
    return this.http.post<FicheEleveDto>(`/api/eleves/${id}/changer-classe`, { classeId, motif });
  }
  sortie(id: string, corps: { type: 'transfert' | 'abandon' | 'exclusion'; motif: string; etablissementAccueil?: string }): Observable<FicheEleveDto> {
    return this.http.post<FicheEleveDto>(`/api/eleves/${id}/sortie`, corps);
  }
  classes(espace: EspaceCode): Observable<ClasseDto[]> {
    return this.http.get<ClasseDto[]>('/api/classes', { params: { espace } });
  }
  classe(id: string): Observable<DetailClasseDto> {
    return this.http.get<DetailClasseDto>(`/api/classes/${id}`);
  }
  creerClasse(corps: { niveauId: string; lettre: string; capacite: number; salleId?: string; titulaireId?: string }): Observable<ClasseDto> {
    return this.http.post<ClasseDto>('/api/classes', corps);
  }
  modifierClasse(id: string, corps: { capacite?: number; salleId?: string; titulaireId?: string }): Observable<ClasseDto> {
    return this.http.put<ClasseDto>(`/api/classes/${id}`, corps);
  }
}
