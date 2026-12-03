import { CycleCode } from './cycles';

/** Domaines de droits (SFD § 4.3). */
export type Domaine =
  | 'eleves'
  | 'admissions'
  | 'presences'
  | 'pedagogie'
  | 'bulletins'
  | 'finances'
  | 'communication'
  | 'incidents'
  | 'equipe'
  | 'parametres'
  | 'rapports';

export type NiveauDroit = 'aucun' | 'consulter' | 'gerer';

export const DOMAINES: readonly { code: Domaine; libelle: string; consulter: string; gerer: string }[] = [
  { code: 'eleves', libelle: 'Élèves et dossiers', consulter: 'Fiches, responsables, documents', gerer: 'Créer et modifier les fiches, documents' },
  { code: 'admissions', libelle: 'Admissions', consulter: 'Demandes', gerer: 'Traiter les demandes, inscrire' },
  { code: 'presences', libelle: 'Présences', consulter: 'Historique', gerer: "Faire l'appel, justifier" },
  { code: 'pedagogie', libelle: 'Pédagogie et évaluations', consulter: 'Notes, carnets, journal', gerer: 'Saisir, modifier' },
  { code: 'bulletins', libelle: 'Bulletins', consulter: 'Bulletins', gerer: 'Vérifier, préparer le conseil' },
  { code: 'finances', libelle: 'Finances', consulter: 'Paiements, impayés', gerer: 'Encaisser, émettre les reçus' },
  { code: 'communication', libelle: 'Communication', consulter: 'Messages', gerer: 'Écrire aux familles' },
  { code: 'incidents', libelle: 'Incidents', consulter: 'Incidents', gerer: 'Déclarer, suivre' },
  { code: 'equipe', libelle: 'Équipe et accès', consulter: 'Liste des membres', gerer: 'Ajouter, modifier, suspendre' },
  { code: 'parametres', libelle: 'Paramètres', consulter: 'Paramètres', gerer: 'Modifier' },
  { code: 'rapports', libelle: 'Rapports', consulter: 'Rapports', gerer: 'Exporter' },
];

/** Permissions détaillées (réglages avancés, SFD § 4.3). */
export type Permission =
  | 'eleves.exporter'
  | 'eleves.archiver'
  | 'admissions.decider'
  | 'presences.modifier_valide'
  | 'pedagogie.modifier_verrouillee'
  | 'bulletins.valider'
  | 'bulletins.publier'
  | 'finances.annuler'
  | 'finances.remise'
  | 'finances.cloturer_caisse'
  | 'finances.caisse_partagee'
  | 'communication.annonce_cycle'
  | 'equipe.fonctions';

export const PERMISSIONS: readonly { code: Permission; domaine: Domaine; libelle: string }[] = [
  { code: 'eleves.exporter', domaine: 'eleves', libelle: 'Exporter des listes' },
  { code: 'eleves.archiver', domaine: 'eleves', libelle: 'Archiver un élève' },
  { code: 'admissions.decider', domaine: 'admissions', libelle: 'Accepter ou refuser une demande' },
  { code: 'presences.modifier_valide', domaine: 'presences', libelle: 'Modifier un appel validé' },
  { code: 'pedagogie.modifier_verrouillee', domaine: 'pedagogie', libelle: 'Modifier une note verrouillée' },
  { code: 'bulletins.valider', domaine: 'bulletins', libelle: 'Valider les bulletins' },
  { code: 'bulletins.publier', domaine: 'bulletins', libelle: 'Publier aux familles' },
  { code: 'finances.annuler', domaine: 'finances', libelle: 'Annuler un paiement' },
  { code: 'finances.remise', domaine: 'finances', libelle: 'Accorder une remise' },
  { code: 'finances.cloturer_caisse', domaine: 'finances', libelle: 'Clôturer la caisse' },
  { code: 'finances.caisse_partagee', domaine: 'finances', libelle: 'Encaisser pour tous les cycles (caisse partagée)' },
  { code: 'communication.annonce_cycle', domaine: 'communication', libelle: 'Envoyer une annonce à tout un cycle' },
  { code: 'equipe.fonctions', domaine: 'equipe', libelle: 'Modifier les fonctions' },
];

export type DroitsDomaines = Record<Domaine, NiveauDroit>;

export interface Fonction {
  id: string;
  libelle: string;
  type: 'globale' | 'cycle';
  droits: DroitsDomaines;
  permissions: Permission[];
  systeme: boolean;
}

/** Droit différent du défaut de la fonction (RG-ACC-03). cycle '*' = tous les cycles du périmètre. */
export interface Ajustement {
  cycle: CycleCode | '*';
  domaine: Domaine;
  niveau: NiveauDroit;
  auteurId: string;
  date: string;
}

export type StatutMembre = 'actif' | 'invitation' | 'suspendu';

export interface Membre {
  id: string;
  nom: string;
  prenom: string;
  telephone: string;
  email?: string;
  fonctionId: string;
  /** Cycles du périmètre ; ignoré pour une fonction globale (tous les cycles actifs). */
  perimetre: CycleCode[];
  statut: StatutMembre;
  derniereConnexion?: string;
  ajustements: Ajustement[];
  permissionsAjoutees: Permission[];
  permissionsRetirees: Permission[];
  absentAujourdhui?: boolean;
  invitationEnvoyeeLe?: string;
  /** Mock uniquement : mot de passe en clair pour la démo. */
  motDePasse?: string;
  dernierEspace?: string;
  creeLe: string;
}
