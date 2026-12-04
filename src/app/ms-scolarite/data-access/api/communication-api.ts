import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { EspaceCode } from '../../util-modeles/cycles';
import { AnnonceDto, CiblesAnnonceDto, ConversationDto, FilMessagesDto, MessageDto, ModeleMessageDto } from '../../util-modeles/dto';

export interface NouvelleAnnonce {
  titre: string;
  contenu: string;
  cible: { type: 'etablissement' | 'cycle' | 'niveau' | 'classe'; ids: string[] };
  mode: 'envoyer' | 'programmer' | 'brouillon';
  programmeeLe?: string;
  action?: { type: 'autorisation' | 'coupon' | 'confirmation'; libelle: string; echeance?: string };
}

@Injectable({ providedIn: 'root' })
export class CommunicationApi {
  private readonly http = inject(HttpClient);

  conversations(espace: EspaceCode): Observable<ConversationDto[]> {
    return this.http.get<ConversationDto[]>('/api/communication/conversations', { params: { espace } });
  }
  fil(eleveId: string): Observable<FilMessagesDto> {
    return this.http.get<FilMessagesDto>(`/api/communication/eleve/${eleveId}`);
  }
  lire(eleveId: string): Observable<FilMessagesDto> {
    return this.http.post<FilMessagesDto>(`/api/communication/eleve/${eleveId}/lire`, {});
  }
  archiver(eleveId: string, archiver: boolean): Observable<{ archivee: boolean }> {
    return this.http.post<{ archivee: boolean }>(`/api/communication/eleve/${eleveId}/archiver`, { archiver });
  }
  envoyer(eleveId: string, contenu: string, pieceJointe?: string): Observable<MessageDto> {
    return this.http.post<MessageDto>('/api/communication/messages', { eleveId, contenu, pieceJointe });
  }
  reponseDemo(eleveId: string, contenu: string): Observable<MessageDto> {
    return this.http.post<MessageDto>(`/api/communication/eleve/${eleveId}/reponse-demo`, { contenu });
  }
  modeles(): Observable<ModeleMessageDto[]> {
    return this.http.get<ModeleMessageDto[]>('/api/communication/modeles');
  }
  cibles(espace: EspaceCode): Observable<CiblesAnnonceDto> {
    return this.http.get<CiblesAnnonceDto>('/api/communication/cibles', { params: { espace } });
  }
  annonces(espace: EspaceCode): Observable<AnnonceDto[]> {
    return this.http.get<AnnonceDto[]>('/api/communication/annonces', { params: { espace } });
  }
  creerAnnonce(corps: NouvelleAnnonce): Observable<AnnonceDto> {
    return this.http.post<AnnonceDto>('/api/communication/annonces', corps);
  }
  envoyerAnnonce(id: string): Observable<AnnonceDto> {
    return this.http.post<AnnonceDto>(`/api/communication/annonces/${id}/envoyer`, {});
  }
  supprimerAnnonce(id: string): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(`/api/communication/annonces/${id}`);
  }
}
