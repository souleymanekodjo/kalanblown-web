import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Domaine, NiveauDroit, Permission } from '../../util-modeles/acces';
import { CycleCode } from '../../util-modeles/cycles';
import { EntreeAuditDto, EquipeDto, FicheMembreDto, FonctionDto, MembreListeDto } from '../../util-modeles/dto';

export interface NouveauMembre {
  nom: string;
  prenom: string;
  telephone: string;
  email?: string;
  fonctionId: string;
  perimetre?: CycleCode[];
  inviter?: boolean;
}

export interface ModificationMembre {
  fonctionId?: string;
  perimetre?: CycleCode[];
  ajustements?: { cycle: CycleCode | '*'; domaine: Domaine; niveau: NiveauDroit }[];
  permissionsAjoutees?: Permission[];
  permissionsRetirees?: Permission[];
}

@Injectable({ providedIn: 'root' })
export class EquipeApi {
  private readonly http = inject(HttpClient);

  equipe(): Observable<EquipeDto> {
    return this.http.get<EquipeDto>('/api/equipe');
  }
  fonctions(): Observable<FonctionDto[]> {
    return this.http.get<FonctionDto[]>('/api/equipe/fonctions');
  }
  audit(): Observable<EntreeAuditDto[]> {
    return this.http.get<EntreeAuditDto[]>('/api/equipe/audit');
  }
  fiche(id: string): Observable<FicheMembreDto> {
    return this.http.get<FicheMembreDto>(`/api/equipe/membres/${id}`);
  }
  ajouter(corps: NouveauMembre): Observable<MembreListeDto> {
    return this.http.post<MembreListeDto>('/api/equipe/membres', corps);
  }
  modifier(id: string, corps: ModificationMembre): Observable<FicheMembreDto> {
    return this.http.put<FicheMembreDto>(`/api/equipe/membres/${id}`, corps);
  }
  suspendre(id: string): Observable<FicheMembreDto> {
    return this.http.post<FicheMembreDto>(`/api/equipe/membres/${id}/suspendre`, {});
  }
  reactiver(id: string): Observable<FicheMembreDto> {
    return this.http.post<FicheMembreDto>(`/api/equipe/membres/${id}/reactiver`, {});
  }
  renvoyerInvitation(id: string): Observable<FicheMembreDto> {
    return this.http.post<FicheMembreDto>(`/api/equipe/membres/${id}/invitation`, {});
  }
  modifierFonction(id: string, corps: { droits?: Record<string, NiveauDroit>; permissions?: Permission[] }): Observable<FonctionDto> {
    return this.http.put<FonctionDto>(`/api/equipe/fonctions/${id}`, corps);
  }
  creerFonction(libelle: string, copieDe: string): Observable<FonctionDto> {
    return this.http.post<FonctionDto>('/api/equipe/fonctions', { libelle, copieDe });
  }
  supprimerFonction(id: string): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(`/api/equipe/fonctions/${id}`);
  }
}
