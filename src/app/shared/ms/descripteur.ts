import { Observable } from 'rxjs';
import { Type } from '@angular/core';

/** Contrat entre l'application (core, portail) et un micro-service métier : tout ce que le shell a le droit de savoir. */

export interface SessionApp {
  token: string;
  nom: string;
  prenom: string;
  /** Libellé affiché sous le nom (ex. « Directrice »). */
  libelleRole: string;
  /** Contenu propre au micro-service, opaque pour le shell. */
  donnees: unknown;
}

export interface EspaceApp {
  code: string;
  libelle: string;
  detail?: string;
  /** Variable CSS de la couleur du point (ex. --kb-creche). */
  couleur?: string;
}

export interface ItemMenu {
  id: string;
  libelle: string;
  icone: string;
  /** Lien absolu. */
  lien: string;
  /** Clé du compteur affiché en pastille (ex. « taches »). */
  compteur?: string;
  /** Correspondance exacte du lien pour l'état actif. */
  exact?: boolean;
}

export interface GroupeMenu {
  titre?: string;
  items: ItemMenu[];
}

export interface NotificationApp {
  id: string;
  titre: string;
  detail: string;
  dateHeure: string;
  lien?: string;
  lu: boolean;
}

export interface ResultatRecherche {
  id: string;
  titre: string;
  detail: string;
  lien: string;
  icone: string;
}

export interface CompteDemo {
  id: string;
  nom: string;
  email: string;
  fonction: string;
}

export interface DescripteurMs {
  id: string;
  libelle: string;
  /** Segment racine des URL métier (ex. « app »). */
  racine: string;
  connexion(identifiant: string, motDePasse: string): Observable<SessionApp>;
  /** Recharge la session à partir du jeton mémorisé (null si le compte n'existe plus). */
  restaurer(token: string): Observable<SessionApp | null>;
  comptesDemo(): Observable<CompteDemo[]>;
  espaces(session: SessionApp): { espaces: EspaceApp[]; verrouille: boolean };
  /** Espace par défaut à l'ouverture. */
  espaceInitial(session: SessionApp): string;
  libelleEspace(code: string): string;
  menu(session: SessionApp, espace: string): GroupeMenu[];
  compteurs(): Observable<Record<string, number>>;
  notifications(): Observable<NotificationApp[]>;
  marquerNotificationLue(id: string): Observable<unknown>;
  marquerToutesLues(): Observable<unknown>;
  rechercher(terme: string): Observable<ResultatRecherche[]>;
  /** Charge les données de référence après connexion, avant d'afficher le shell. */
  initialiser(): Observable<unknown>;
  /** Contexte affiché dans la barre du haut : « 2026-2027 · T1 » (valide après initialiser()). */
  contexte(): { annee: string; periode: string; maintenant: string };
  /** Enregistre l'espace courant (mémorisé pour la prochaine connexion). */
  memoriserEspace(espace: string): void;
  /** Page de destination après connexion. */
  accueil(session: SessionApp): string;
  /** Panneau de démonstration (horloge simulée, messages envoyés, export / import / réinitialisation). */
  panneauDemo?: () => Promise<Type<unknown>>;
}
