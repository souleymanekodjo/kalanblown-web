import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { EspaceCode } from '../../util-modeles/cycles';
import { CaisseDto, EcheancierEleveDto, FinanceResumeDto, FraisDto, ImpayeDto, PaiementLigneDto, RecuDto, VirementDto } from '../../util-modeles/dto';
import { ModePaiement } from '../../util-modeles/modeles';

export interface NouveauPaiement {
  eleveId: string;
  montant: number;
  mode: ModePaiement;
  ligneIds?: string[];
  telephone?: string;
  payeur?: string;
}

@Injectable({ providedIn: 'root' })
export class FinancesApi {
  private readonly http = inject(HttpClient);

  resume(espace: EspaceCode): Observable<FinanceResumeDto> {
    return this.http.get<FinanceResumeDto>('/api/finances/resume', { params: { espace } });
  }
  paiements(espace: EspaceCode): Observable<PaiementLigneDto[]> {
    return this.http.get<PaiementLigneDto[]>('/api/finances/paiements', { params: { espace } });
  }
  impayes(espace: EspaceCode): Observable<ImpayeDto[]> {
    return this.http.get<ImpayeDto[]>('/api/finances/echeances', { params: { espace } });
  }
  virements(espace: EspaceCode): Observable<VirementDto[]> {
    return this.http.get<VirementDto[]>('/api/finances/virements', { params: { espace } });
  }
  rapprocher(id: string, eleveId: string): Observable<PaiementLigneDto> {
    return this.http.post<PaiementLigneDto>(`/api/finances/virements/${id}/rapprocher`, { eleveId });
  }
  frais(espace: EspaceCode): Observable<FraisDto[]> {
    return this.http.get<FraisDto[]>('/api/finances/frais', { params: { espace } });
  }
  modifierFrais(id: string, montant: number): Observable<{ ok: boolean }> {
    return this.http.put<{ ok: boolean }>(`/api/finances/frais/${id}`, { montant });
  }
  eleve(id: string): Observable<EcheancierEleveDto> {
    return this.http.get<EcheancierEleveDto>(`/api/finances/eleve/${id}`);
  }
  payer(corps: NouveauPaiement): Observable<PaiementLigneDto> {
    return this.http.post<PaiementLigneDto>('/api/finances/paiements', corps);
  }
  confirmer(id: string, issue: 'succes' | 'echec'): Observable<PaiementLigneDto> {
    return this.http.post<PaiementLigneDto>(`/api/finances/paiements/${id}/confirmer`, { issue });
  }
  annuler(id: string, motif: string): Observable<PaiementLigneDto> {
    return this.http.post<PaiementLigneDto>(`/api/finances/paiements/${id}/annuler`, { motif });
  }
  recu(id: string): Observable<RecuDto> {
    return this.http.get<RecuDto>(`/api/finances/paiements/${id}/recu`);
  }
  caisse(): Observable<CaisseDto> {
    return this.http.get<CaisseDto>('/api/finances/caisse');
  }
  ouvrirCaisse(fondInitial: number): Observable<CaisseDto> {
    return this.http.post<CaisseDto>('/api/finances/caisse/ouvrir', { fondInitial });
  }
  cloturerCaisse(especesComptees: number, commentaire?: string): Observable<CaisseDto> {
    return this.http.post<CaisseDto>('/api/finances/caisse/cloturer', { especesComptees, commentaire });
  }
  relancer(eleveIds?: string[]): Observable<{ envoyees: number }> {
    return this.http.post<{ envoyees: number }>('/api/finances/relances', { eleveIds });
  }
  remise(ligneId: string, montant: number, motif: string): Observable<EcheancierEleveDto> {
    return this.http.post<EcheancierEleveDto>('/api/finances/remise', { ligneId, montant, motif });
  }
}
