import { Domaine } from './acces';
import { CycleCode, SerieCode } from './cycles';

/** Dates ISO : 'AAAA-MM-JJ' ; date-heure ISO : 'AAAA-MM-JJTHH:MM'. Montants en francs CFA entiers. */
export type DateIso = string;
export type DateHeureIso = string;

// ---------------------------------------------------------------- Organisation (§ 3)
export interface Etablissement {
  id: string;
  nom: string;
  nomCourt: string;
  statut: 'prive_laic' | 'confessionnel' | 'public' | 'communautaire';
  numeroAutorisation: string;
  ae: string;
  cap: string;
  commune: string;
  quartier: string;
  telephone: string;
  email: string;
  devise: string;
  expediteurSms: string;
  whatsapp: string;
}

export interface AnneeScolaire {
  id: string;
  libelle: string;
  debut: DateIso;
  fin: DateIso;
  active: boolean;
  decoupage: 'trimestres' | 'semestres';
}

export interface Periode {
  id: string;
  anneeId: string;
  ordre: number;
  libelle: string;
  debut: DateIso;
  fin: DateIso;
  clotureNotes: DateIso;
  conseil: DateIso;
  remiseBulletins: DateIso;
}

export interface CycleConfig {
  code: CycleCode;
  actif: boolean;
  seriesOuvertes?: SerieCode[];
}

export interface Niveau {
  id: string;
  cycle: CycleCode;
  libelle: string;
  ordre: number;
  examen?: 'DEF' | 'Bac';
  /** Âge minimal au 31/12 (RG-ADM-01). */
  ageMin?: number;
  /** Un niveau désactivé masque ses modules sans supprimer de données ; actif par défaut. */
  actif?: boolean;
}

export interface Salle {
  id: string;
  nom: string;
  capacite: number;
  type: 'classe' | 'laboratoire' | 'sport' | 'autre';
}

export interface Classe {
  id: string;
  anneeId: string;
  niveauId: string;
  cycle: CycleCode;
  nom: string;
  lettre: string;
  serie?: SerieCode;
  capacite: number;
  salleId?: string;
  /** Titulaire (préscolaire, primaire) ou professeur principal (collège, lycée). */
  titulaireId?: string;
}

export interface Matiere {
  id: string;
  nom: string;
  abrege: string;
}

export interface MatiereNiveau {
  id: string;
  niveauId: string;
  matiereId: string;
  /** Série (lycée) : la ligne ne vaut que pour cette série. */
  serie?: SerieCode;
  coefficient: number;
  heures: number;
  noteSur: number;
  compteComposition: boolean;
}

export interface Affectation {
  id: string;
  membreId: string;
  classeId: string;
  matiereId?: string;
  role: 'titulaire' | 'professeur' | 'principal';
}

// ---------------------------------------------------------------- Élèves (§ 5.4)
export type Canal = 'app' | 'whatsapp' | 'sms';
export type LienParente = 'Père' | 'Mère' | 'Tuteur' | 'Tutrice' | 'Grand-parent' | 'Oncle' | 'Tante' | 'Autre';

export interface Responsable {
  id: string;
  nom: string;
  prenom: string;
  lien: LienParente;
  telephone: string;
  whatsapp?: string;
  email?: string;
  profession?: string;
  canaux: Canal[];
  aApplication: boolean;
}

export interface LienResponsable {
  responsableId: string;
  principal: boolean;
  payeur: boolean;
}

export interface PersonneAutorisee {
  id: string;
  nom: string;
  lien: string;
  telephone: string;
}

export interface Sante {
  allergies: string;
  traitements: string;
  remarques: string;
  urgenceNom: string;
  urgenceTelephone: string;
}

export interface SortieEleve {
  date: DateIso;
  type: 'transfert' | 'abandon' | 'exclusion';
  motif: string;
  etablissementAccueil?: string;
}

export interface Eleve {
  id: string;
  matricule: string;
  nom: string;
  prenom: string;
  sexe: 'F' | 'M';
  dateNaissance: DateIso;
  lieuNaissance: string;
  adresse: string;
  responsables: LienResponsable[];
  personnesAutorisees: PersonneAutorisee[];
  sante: Sante;
  etat: 'actif' | 'sorti' | 'archive';
  sortie?: SortieEleve;
  dateInscription: DateIso;
  redoublant: boolean;
  consentementPhotos: boolean;
}

export interface Inscription {
  id: string;
  eleveId: string;
  classeId: string;
  anneeId: string;
  date: DateIso;
  active: boolean;
  motifChangement?: string;
  decision?: 'passe' | 'redouble' | 'exclu' | 'quitte';
}

export type TypeDocument =
  | 'acte_naissance'
  | 'carnet_vaccination'
  | 'photo'
  | 'certificat_transfert'
  | 'dernier_bulletin'
  | 'certificat_medical'
  | 'autre';

export interface DocumentEleve {
  id: string;
  eleveId: string;
  type: TypeDocument;
  nom: string;
  dateReception: DateIso;
  dateExpiration?: DateIso;
  fichier?: string;
}

// ---------------------------------------------------------------- Admissions (§ 5.3)
export type StatutAdmission =
  | 'nouveau'
  | 'a_completer'
  | 'en_verification'
  | 'accepte'
  | 'inscrit'
  | 'refuse'
  | 'abandonne';

export interface ResponsableDemande {
  nom: string;
  prenom: string;
  lien: LienParente;
  telephone: string;
  whatsapp?: string;
  email?: string;
  profession?: string;
  principal: boolean;
  responsableExistantId?: string;
}

export interface PieceDemande {
  type: TypeDocument;
  obligatoire: boolean;
  recue: boolean;
  fichier?: string;
}

export interface HistoriqueDemande {
  date: DateHeureIso;
  statut: StatutAdmission;
  auteurId?: string;
  commentaire?: string;
}

export interface DemandeAdmission {
  id: string;
  numero: string;
  enfant: { nom: string; prenom: string; sexe: 'F' | 'M'; dateNaissance: DateIso; lieuNaissance: string; adresse: string };
  niveauId: string;
  responsables: ResponsableDemande[];
  scolariteAnterieure: { etablissement: string; derniereClasse: string; annee: string };
  pieces: PieceDemande[];
  classeId?: string;
  remises: { type: 'fratrie' | 'personnel' | 'bourse' | 'exceptionnelle'; taux: number; motif?: string }[];
  statut: StatutAdmission;
  motif?: string;
  derogationAge?: boolean;
  source: 'secretariat' | 'en_ligne';
  etapeBrouillon: number;
  creeLe: DateHeureIso;
  majLe: DateHeureIso;
  historique: HistoriqueDemande[];
  eleveId?: string;
}

// ---------------------------------------------------------------- Présences (§ 5.6)
export type StatutPresence = 'present' | 'absent' | 'retard' | 'excuse';
export type StatutJustification = 'en_attente' | 'acceptee' | 'refusee';
export type MotifAbsence = 'Maladie' | 'Rendez-vous médical' | 'Transport' | 'Famille' | 'Autre';

export interface Appel {
  id: string;
  classeId: string;
  date: DateIso;
  /** 'matin' | 'apres-midi' (demi-journée) ou id de créneau d'emploi du temps (collège, lycée). */
  creneau: string;
  debut: string;
  matiereId?: string;
  auteurId?: string;
  statut: 'brouillon' | 'valide';
  valideLe?: DateHeureIso;
  reaffecteA?: string;
}

/** On ne stocke que les écarts : un élève sans ligne est présent. */
export interface Presence {
  id: string;
  appelId: string;
  eleveId: string;
  statut: Exclude<StatutPresence, 'present'>;
  heureArrivee?: string;
  justification?: {
    statut: StatutJustification;
    motif: MotifAbsence;
    precision?: string;
    source: 'famille' | 'secretariat';
    piece?: string;
    date: DateHeureIso;
    traitePar?: string;
  };
}

// ---------------------------------------------------------------- Emploi du temps (§ 5.7)
export interface Creneau {
  id: string;
  classeId: string;
  jour: 1 | 2 | 3 | 4 | 5 | 6;
  debut: string;
  fin: string;
  matiereId: string;
  enseignantId?: string;
  salleId?: string;
  remplacantId?: string;
}

// ---------------------------------------------------------------- Évaluations (§ 5.8)
export type TypeEvaluation = 'devoir' | 'interrogation' | 'composition';

export interface Evaluation {
  id: string;
  classeId: string;
  matiereId: string;
  periodeId: string;
  type: TypeEvaluation;
  libelle: string;
  date: DateIso;
  bareme: number;
  coefficient: number;
}

export interface Note {
  id: string;
  evaluationId: string;
  eleveId: string;
  /** Valeur ramenée au barème de l'évaluation ; null = non saisie. */
  valeur: number | null;
  absent: boolean;
}

export type StatutSaisie = 'brouillon' | 'validee' | 'verrouillee';

/** État de la saisie d'une matière pour une classe et une période. */
export interface SaisieNotes {
  id: string;
  classeId: string;
  matiereId: string;
  periodeId: string;
  statut: StatutSaisie;
  appreciations: Record<string, string>;
  valideeLe?: DateHeureIso;
  validePar?: string;
}

// ---------------------------------------------------------------- Bulletins (§ 5.9)
export type EtapeBulletin = 1 | 2 | 3 | 4 | 5;
export type Mention = 'felicitations' | 'tableau_honneur' | 'encouragements' | 'avertissement' | 'blame' | 'aucune';

export interface CircuitBulletin {
  id: string;
  classeId: string;
  periodeId: string;
  etape: EtapeBulletin;
  dateConseil?: DateIso;
  version: number;
  publieLe?: DateHeureIso;
  valideLe?: DateHeureIso;
  /** Exception justifiée par la direction : moyenne = MC si composition absente (§ 8.1). */
  exceptionsComposition: { eleveId: string; matiereId: string }[];
  historique: { date: DateHeureIso; etape: EtapeBulletin; auteurId?: string; commentaire?: string }[];
}

export interface BulletinEleve {
  id: string;
  eleveId: string;
  classeId: string;
  periodeId: string;
  appreciationGenerale: string;
  mentionConseil?: Mention;
  appreciationConseil?: string;
  decisionAnnuelle?: 'passe' | 'redouble' | 'exclu';
}

// ---------------------------------------------------------------- Préscolaire (§ 5.10)
export type TypeEvenementCreche =
  | 'arrivee'
  | 'depart'
  | 'repas'
  | 'biberon'
  | 'sieste_debut'
  | 'sieste_fin'
  | 'change'
  | 'humeur'
  | 'activite'
  | 'soin'
  | 'observation';

export interface EvenementCreche {
  id: string;
  eleveId: string;
  date: DateIso;
  heure: string;
  type: TypeEvenementCreche;
  valeur: string;
  detail?: string;
  personne?: string;
  auteurId?: string;
}

export type NiveauDeveloppement = 'acquis' | 'en_cours' | 'a_renforcer';

export interface EvaluationDeveloppement {
  id: string;
  eleveId: string;
  periodeId: string;
  domaine: string;
  niveau: NiveauDeveloppement;
  observation: string;
  auteurId?: string;
}

// ---------------------------------------------------------------- Lycée (§ 5.11)
export interface VoeuxOrientation {
  id: string;
  eleveId: string;
  voeux: string[];
  repondule?: DateIso;
  avisConseil?: string;
}

export interface CandidatExamen {
  id: string;
  eleveId: string;
  examen: 'DEF' | 'Bac';
  dossierComplet: boolean;
  identiteVerifiee: boolean;
  resultat?: 'admis' | 'ajourne';
}

// ---------------------------------------------------------------- Incidents (§ 5.12)
export type TypeIncident =
  | 'Chute légère'
  | 'Petite blessure'
  | 'Morsure'
  | 'Fièvre'
  | 'Malaise'
  | 'Bagarre'
  | 'Comportement'
  | 'Autre';
export type StatutIncident = 'declare' | 'famille_prevenue' | 'lu' | 'clos';

export interface Incident {
  id: string;
  eleveId: string;
  dateHeure: DateHeureIso;
  type: TypeIncident;
  lieu: string;
  description: string;
  soins: string;
  declarantId: string;
  statut: StatutIncident;
  signatureDemandee: boolean;
  famillePrevenueLe?: DateHeureIso;
  luLe?: DateHeureIso;
  discipline?: { faits: string; mesure: 'convocation' | 'avertissement' | 'blame' | 'exclusion_temporaire' | 'aucune'; suivi: string };
}

// ---------------------------------------------------------------- Finances (§ 5.13)
export type TypeFrais = 'inscription' | 'scolarite' | 'cantine' | 'transport' | 'autre';
export type ModePaiement = 'especes' | 'orange_money' | 'moov_money' | 'virement' | 'cheque';
export type StatutPaiement = 'en_cours' | 'valide' | 'partiel' | 'a_rapprocher' | 'annule' | 'expire';
export type StatutLigne = 'a_venir' | 'a_payer' | 'paye' | 'partiel' | 'en_retard';

export interface Frais {
  id: string;
  libelle: string;
  type: TypeFrais;
  /** Portée : niveaux concernés (vide = tous les niveaux du cycle). */
  cycle: CycleCode;
  niveauIds: string[];
  montant: number;
  periodicite: 'unique' | 'mensuel' | 'trimestriel';
  /** Échéances : une ligne d'échéancier par entrée. */
  echeances: { libelle: string; date: DateIso }[];
  optionnel: boolean;
}

export interface LigneEcheancier {
  id: string;
  eleveId: string;
  fraisId: string;
  libelle: string;
  type: TypeFrais;
  montant: number;
  remise: number;
  motifRemise?: string;
  echeance: DateIso;
  paye: number;
}

export interface Paiement {
  id: string;
  reference: string;
  dateHeure: DateHeureIso;
  /** Famille payeuse (id du responsable payeur) ; vide pour un virement à rapprocher. */
  responsableId?: string;
  eleveIds: string[];
  payeur: string;
  mode: ModePaiement;
  telephone?: string;
  montant: number;
  encaisseParId?: string;
  statut: StatutPaiement;
  affectations: { ligneId: string; montant: number }[];
  libelleBancaire?: string;
  annulation?: { date: DateHeureIso; parId: string; motif: string; contreRecu: string };
  expireLe?: DateHeureIso;
}

export interface SessionCaisse {
  id: string;
  date: DateIso;
  caissierId: string;
  ouverteLe: DateHeureIso;
  fondInitial: number;
  clotureeLe?: DateHeureIso;
  especesComptees?: number;
  ecart?: number;
  commentaire?: string;
}

export interface Relance {
  id: string;
  responsableId: string;
  date: DateHeureIso;
  canal: Canal;
  montant: number;
  automatique: boolean;
}

// ---------------------------------------------------------------- Communication (§ 5.14)
export interface ActionDemandee {
  type: 'autorisation' | 'coupon' | 'confirmation';
  libelle: string;
  echeance?: DateIso;
  reponses: { responsableId: string; reponse: 'oui' | 'non'; date: DateHeureIso }[];
}

export interface Message {
  id: string;
  eleveId: string;
  dateHeure: DateHeureIso;
  sens: 'ecole' | 'famille';
  auteurId: string;
  contenu: string;
  pieceJointe?: string;
  action?: ActionDemandee;
  lu: boolean;
  canal: Canal;
}

export interface Annonce {
  id: string;
  titre: string;
  contenu: string;
  cible: { type: 'etablissement' | 'cycle' | 'niveau' | 'classe'; ids: string[] };
  auteurId: string;
  creeLe: DateHeureIso;
  programmeeLe?: DateHeureIso;
  envoyeeLe?: DateHeureIso;
  statut: 'brouillon' | 'programmee' | 'envoyee';
  destinataires: number;
  lus: number;
  action?: ActionDemandee;
}

// ---------------------------------------------------------------- Calendrier (§ 5.15)
export type TypeEvenement = 'periode' | 'cloture' | 'conseil' | 'bulletins' | 'echeance' | 'vacances' | 'reunion' | 'sortie' | 'examen' | 'autre';

export interface EvenementCalendrier {
  id: string;
  titre: string;
  debut: DateHeureIso;
  fin?: DateHeureIso;
  journee: boolean;
  cycles: CycleCode[];
  classeIds: string[];
  visibleFamilles: boolean;
  type: TypeEvenement;
  rappel?: 'aucun' | 'j-1' | 'j-2' | 'j-7';
  auto?: boolean;
}

// ---------------------------------------------------------------- Tâches (§ 5.16)
export type PrioriteTache = 'urgente' | 'haute' | 'normale';

export interface Tache {
  id: string;
  /** Clé stable d'une tâche automatique (ex. 'appel:cls-2b:2026-11-24:matin'). */
  cle?: string;
  type: string;
  titre: string;
  detail: string;
  priorite: PrioriteTache;
  /** Domaine de droits nécessaire pour voir la tâche. */
  domaine: Domaine;
  cycle?: CycleCode;
  responsableFonctionId?: string;
  responsableId?: string;
  echeance?: DateHeureIso;
  lien: string;
  statut: 'ouverte' | 'faite' | 'fermee_auto';
  auto: boolean;
  creeLe: DateHeureIso;
  faiteLe?: DateHeureIso;
}

// ---------------------------------------------------------------- Audit, notifications, envois simulés
export interface EntreeAudit {
  id: string;
  dateHeure: DateHeureIso;
  membreId: string;
  action: string;
  objet: string;
  ancien?: string;
  nouveau?: string;
}

export interface NotificationWeb {
  id: string;
  membreId: string;
  dateHeure: DateHeureIso;
  titre: string;
  detail: string;
  lien?: string;
  lu: boolean;
}

/** Message que le système aurait envoyé (SMS, WhatsApp, application) : panneau de démo. */
export interface EnvoiSimule {
  id: string;
  dateHeure: DateHeureIso;
  canal: Canal;
  destinataire: string;
  telephone: string;
  evenement: string;
  contenu: string;
}

// ---------------------------------------------------------------- Paramètres (§ 5.19)
export type FormuleMoyenne = 'A' | 'B' | 'C';

export interface ParametresNotation {
  formule: FormuleMoyenne;
  decimales: number;
  moyenneAnnuelle: 'simple' | 'ponderee';
  poidsT3: number;
  seuilPassage: number;
  mentions: { felicitations: number; tableauHonneur: number; encouragements: number; avertissement: number };
  appreciations: { tresBien: number; bien: number; assezBien: number; passable: number };
  publicationNotes: 'validation' | 'bulletin';
  rangParMatiere: boolean;
}

export interface Parametres {
  notation: ParametresNotation;
  presences: { delaiAppelMinutes: number; delaiRelanceHeures: number; seuilAbsences: number; heureAlerteCreche: string };
  finances: { joursImpaye: number; remiseFratrieTaux: number; paiementPartiel: boolean; expirationMobileMinutes: number; relances: number[] };
  admissions: { delaiAbandonJours: number };
  classes: { seuilPresqueComplet: number };
  documents: { alerteExpirationJours: number };
  communication: { replisSmsHeures: number; nonEnvoiDebut: string; nonEnvoiFin: string };
  motifsAbsence: string[];
  typesIncident: string[];
  domainesDeveloppement: string[];
  piecesParCycle: Record<CycleCode, TypeDocument[]>;
  session: { inactiviteMinutes: number };
}
