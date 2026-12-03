import {
  Canal,
  EtapeBulletin,
  Mention,
  ModePaiement,
  NiveauDeveloppement,
  PrioriteTache,
  StatutAdmission,
  StatutIncident,
  StatutJustification,
  StatutLigne,
  StatutPaiement,
  StatutPresence,
  StatutSaisie,
  TypeDocument,
  TypeEvaluation,
  TypeEvenement,
  TypeFrais,
} from './modeles';
import { StatutMembre } from './acces';

/** Ton visuel d'une pastille de statut : classe CSS t-<ton>. */
export type Ton = 'danger' | 'alerte' | 'succes' | 'info' | 'primaire' | 'neutre';
export interface LibelleTon {
  libelle: string;
  ton: Ton;
}

export const STATUTS_ADMISSION: Record<StatutAdmission, LibelleTon> = {
  nouveau: { libelle: 'Nouveau dossier', ton: 'info' },
  a_completer: { libelle: 'À compléter', ton: 'alerte' },
  en_verification: { libelle: 'En vérification', ton: 'primaire' },
  accepte: { libelle: 'Accepté · frais à payer', ton: 'alerte' },
  inscrit: { libelle: 'Inscrit', ton: 'succes' },
  refuse: { libelle: 'Refusé', ton: 'danger' },
  abandonne: { libelle: 'Abandonné', ton: 'neutre' },
};

/** Transitions autorisées (SFD § 5.3.1). */
export const TRANSITIONS_ADMISSION: Record<StatutAdmission, StatutAdmission[]> = {
  nouveau: ['a_completer', 'en_verification', 'refuse'],
  a_completer: ['en_verification', 'refuse', 'abandonne'],
  en_verification: ['accepte', 'refuse', 'a_completer'],
  accepte: ['inscrit', 'abandonne'],
  inscrit: [],
  refuse: [],
  abandonne: [],
};

export const STATUTS_PRESENCE: Record<StatutPresence, LibelleTon> = {
  present: { libelle: 'Présent', ton: 'succes' },
  absent: { libelle: 'Absent', ton: 'danger' },
  retard: { libelle: 'Retard', ton: 'alerte' },
  excuse: { libelle: 'Excusé', ton: 'info' },
};

export const STATUTS_JUSTIFICATION: Record<StatutJustification, LibelleTon> = {
  en_attente: { libelle: 'Justificatif en attente', ton: 'alerte' },
  acceptee: { libelle: 'Justifiée', ton: 'succes' },
  refusee: { libelle: 'Refusée', ton: 'danger' },
};

export const STATUTS_SAISIE: Record<StatutSaisie, LibelleTon> = {
  brouillon: { libelle: 'Brouillon', ton: 'alerte' },
  validee: { libelle: 'Validée', ton: 'succes' },
  verrouillee: { libelle: 'Verrouillée', ton: 'neutre' },
};

export const ETAPES_BULLETIN: Record<EtapeBulletin, { libelle: string; acteur: string; action: string; ton: Ton }> = {
  1: { libelle: 'Saisie des notes', acteur: 'Enseignants', action: 'Relancer', ton: 'info' },
  2: { libelle: 'Vérification', acteur: 'Titulaire ou professeur principal', action: 'Vérifier', ton: 'alerte' },
  3: { libelle: 'Validation', acteur: 'Direction ou directeur de cycle', action: 'Valider', ton: 'primaire' },
  4: { libelle: 'Conseil de classe', acteur: 'Conseil', action: 'Préparer le conseil', ton: 'alerte' },
  5: { libelle: 'Publié', acteur: 'Direction', action: 'Voir', ton: 'succes' },
};

export const MENTIONS: Record<Mention, LibelleTon> = {
  felicitations: { libelle: 'Félicitations', ton: 'succes' },
  tableau_honneur: { libelle: "Tableau d'honneur", ton: 'succes' },
  encouragements: { libelle: 'Encouragements', ton: 'info' },
  avertissement: { libelle: 'Avertissement travail', ton: 'alerte' },
  blame: { libelle: 'Blâme', ton: 'danger' },
  aucune: { libelle: '—', ton: 'neutre' },
};

export const STATUTS_PAIEMENT: Record<StatutPaiement, LibelleTon> = {
  en_cours: { libelle: 'En cours', ton: 'info' },
  valide: { libelle: 'Validé', ton: 'succes' },
  partiel: { libelle: 'Partiel', ton: 'alerte' },
  a_rapprocher: { libelle: 'À rapprocher', ton: 'alerte' },
  annule: { libelle: 'Annulé', ton: 'neutre' },
  expire: { libelle: 'Expiré', ton: 'danger' },
};

export const STATUTS_LIGNE: Record<StatutLigne, LibelleTon> = {
  a_venir: { libelle: 'À venir', ton: 'neutre' },
  a_payer: { libelle: 'À payer', ton: 'info' },
  paye: { libelle: 'Payé', ton: 'succes' },
  partiel: { libelle: 'Partiel', ton: 'alerte' },
  en_retard: { libelle: 'En retard', ton: 'danger' },
};

export const MODES_PAIEMENT: Record<ModePaiement, string> = {
  especes: 'Espèces',
  orange_money: 'Orange Money',
  moov_money: 'Moov Money',
  virement: 'Virement',
  cheque: 'Chèque',
};

export const TYPES_FRAIS: Record<TypeFrais, string> = {
  inscription: 'Inscription',
  scolarite: 'Scolarité',
  cantine: 'Cantine',
  transport: 'Transport',
  autre: 'Autre',
};

export const STATUTS_INCIDENT: Record<StatutIncident, LibelleTon> = {
  declare: { libelle: 'Famille à prévenir', ton: 'danger' },
  famille_prevenue: { libelle: 'Famille prévenue', ton: 'alerte' },
  lu: { libelle: 'Lu par la famille', ton: 'succes' },
  clos: { libelle: 'Clos', ton: 'neutre' },
};

export const STATUTS_MEMBRE: Record<StatutMembre, LibelleTon> = {
  actif: { libelle: 'Actif', ton: 'succes' },
  invitation: { libelle: 'Invitation envoyée', ton: 'info' },
  suspendu: { libelle: 'Suspendu', ton: 'danger' },
};

export const PRIORITES: Record<PrioriteTache, LibelleTon> = {
  urgente: { libelle: 'Urgent', ton: 'danger' },
  haute: { libelle: 'Haute', ton: 'alerte' },
  normale: { libelle: 'Normale', ton: 'neutre' },
};

export const NIVEAUX_DEVELOPPEMENT: Record<NiveauDeveloppement, LibelleTon> = {
  acquis: { libelle: 'Acquis', ton: 'succes' },
  en_cours: { libelle: 'En cours', ton: 'info' },
  a_renforcer: { libelle: 'À renforcer', ton: 'alerte' },
};

export const TYPES_EVALUATION: Record<TypeEvaluation, string> = {
  devoir: 'Devoir',
  interrogation: 'Interrogation',
  composition: 'Composition',
};

export const TYPES_DOCUMENT: Record<TypeDocument, string> = {
  acte_naissance: "Extrait d'acte de naissance",
  carnet_vaccination: 'Carnet de vaccination',
  photo: "Photo d'identité",
  certificat_transfert: 'Certificat de transfert',
  dernier_bulletin: 'Dernier bulletin',
  certificat_medical: 'Certificat médical',
  autre: 'Autre document',
};

export const CANAUX: Record<Canal, string> = {
  app: 'Application',
  whatsapp: 'WhatsApp',
  sms: 'SMS',
};

// Annexe A : listes par défaut [PARAM]
export const MOTIFS_ABSENCE = ['Maladie', 'Rendez-vous médical', 'Transport', 'Famille', 'Autre'] as const;
export const TYPES_INCIDENT = ['Chute légère', 'Petite blessure', 'Morsure', 'Fièvre', 'Malaise', 'Bagarre', 'Comportement', 'Autre'] as const;
export const DOMAINES_DEVELOPPEMENT = ['Langage', 'Motricité', 'Socialisation', 'Autonomie', 'Cognition', 'Émotions'] as const;
export const LIENS_PARENTE = ['Père', 'Mère', 'Tuteur', 'Tutrice', 'Grand-parent', 'Oncle', 'Tante', 'Autre'] as const;
export const STATUTS_ETABLISSEMENT = {
  prive_laic: 'Privé laïc',
  confessionnel: 'Privé confessionnel',
  public: 'Public',
  communautaire: 'Communautaire',
} as const;

export const JOURS = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'] as const;

export const STATUTS_DOSSIER: Record<string, LibelleTon> = {
  ok: { libelle: 'Inscrit', ton: 'succes' },
  incomplet: { libelle: 'Dossier incomplet', ton: 'alerte' },
  nouveau: { libelle: 'Nouveau', ton: 'info' },
  impaye: { libelle: 'Impayé', ton: 'danger' },
  sorti: { libelle: 'Sorti', ton: 'neutre' },
  archive: { libelle: 'Archivé', ton: 'neutre' },
};

export const STATUTS_CLASSE: Record<string, LibelleTon> = {
  ouverte: { libelle: 'Ouverte', ton: 'succes' },
  presque_complete: { libelle: 'Presque complète', ton: 'alerte' },
  complete: { libelle: 'Complète', ton: 'danger' },
  depassee: { libelle: 'Capacité dépassée', ton: 'danger' },
};

export const TYPES_EVENEMENT: Record<TypeEvenement, LibelleTon> = {
  periode: { libelle: 'Période', ton: 'primaire' },
  cloture: { libelle: 'Clôture des notes', ton: 'alerte' },
  conseil: { libelle: 'Conseil de classe', ton: 'info' },
  bulletins: { libelle: 'Bulletins', ton: 'primaire' },
  echeance: { libelle: 'Échéance', ton: 'alerte' },
  vacances: { libelle: 'Vacances', ton: 'neutre' },
  reunion: { libelle: 'Réunion', ton: 'info' },
  sortie: { libelle: 'Sortie', ton: 'succes' },
  examen: { libelle: 'Examen', ton: 'danger' },
  autre: { libelle: 'Autre', ton: 'neutre' },
};
