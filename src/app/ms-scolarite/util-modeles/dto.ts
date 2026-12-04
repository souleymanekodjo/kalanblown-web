import { Fonction, Membre } from './acces';
import { CycleCode } from './cycles';
import {
  AnneeScolaire,
  Classe,
  CycleConfig,
  Etablissement,
  Matiere,
  MatiereNiveau,
  Niveau,
  Parametres,
  Periode,
  Salle,
} from './modeles';

/** Corps des réponses de l'API simulée (types partagés entre le faux backend et les features). */

export interface SessionDto {
  token: string;
  membre: Omit<Membre, 'motDePasse'>;
  fonction: Fonction;
}

export interface MembreResume {
  id: string;
  nom: string;
  prenom: string;
  fonctionId: string;
  fonctionLibelle: string;
  perimetre: CycleCode[];
  statut: Membre['statut'];
}

export interface BootstrapDto {
  maintenant: string;
  etablissement: Etablissement;
  annee: AnneeScolaire;
  periodes: Periode[];
  cyclesConfig: CycleConfig[];
  niveaux: Niveau[];
  salles: Salle[];
  classes: Classe[];
  /** Effectif actuel par classe (inscriptions actives). */
  effectifs: Record<string, number>;
  matieres: Matiere[];
  matieresNiveau: MatiereNiveau[];
  fonctions: Fonction[];
  membres: MembreResume[];
  parametres: Parametres;
}

export interface CompteursDto {
  /** Compteurs du menu (EF-NAV-07), calculés sur le périmètre de l'utilisateur. */
  taches: number;
  admissions: number;
  bulletins: number;
  incidents: number;
  notifications: number;
}

export interface CompteDemoDto {
  id: string;
  nom: string;
  email: string;
  fonction: string;
}

// ---------------------------------------------------------------- Élèves
export type StatutDossier = 'ok' | 'incomplet' | 'nouveau' | 'impaye' | 'sorti' | 'archive';

export interface EleveListeDto {
  id: string;
  matricule: string;
  nom: string;
  prenom: string;
  sexe: 'F' | 'M';
  dateNaissance: string;
  classeId: string | null;
  classeNom: string;
  cycle: CycleCode | null;
  niveauNom: string;
  parentNom: string;
  parentTel: string;
  statut: StatutDossier;
  soldeDu: number;
}

export interface ResponsableFicheDto {
  id: string;
  nom: string;
  prenom: string;
  lien: string;
  telephone: string;
  whatsapp?: string;
  email?: string;
  profession?: string;
  canaux: string[];
  aApplication: boolean;
  principal: boolean;
  payeur: boolean;
}

export interface ActiviteDto {
  id: string;
  date: string;
  titre: string;
  detail: string;
  categorie: 'scolarite' | 'presence' | 'finances' | 'documents' | 'communication';
}

export interface LigneFinanceFiche {
  id: string;
  libelle: string;
  echeance: string;
  montant: number;
  remise: number;
  paye: number;
  reste: number;
  statut: 'a_venir' | 'a_payer' | 'paye' | 'partiel' | 'en_retard';
}

export interface FicheEleveDto {
  eleve: import('./modeles').Eleve;
  classe: import('./modeles').Classe | null;
  statut: StatutDossier;
  responsables: ResponsableFicheDto[];
  documents: (import('./modeles').DocumentEleve & { statut: 'valide' | 'expire_bientot' | 'expire' })[];
  piecesManquantes: string[];
  presence: {
    depuis: string;
    taux: number | null;
    absencesJustifiees: { date: string; motif?: string }[];
    absencesNonJustifiees: number;
    retards: { date: string; justifie: boolean }[];
    aujourdhui: 'present' | 'absent' | 'retard' | 'non_appele';
    heureArrivee?: string;
  };
  resultats: {
    periode: string;
    moyenne: number | null;
    provisoire: boolean;
    rang: string;
    effectif: number;
    moyenneClasse: number | null;
    pointFort?: { matiereId: string; moyenne: number };
    aRenforcer?: { matiereId: string; moyenne: number };
  } | null;
  finances: LigneFinanceFiche[];
  soldeDu: number;
  activites: ActiviteDto[];
}

export interface ClasseDto {
  id: string;
  nom: string;
  cycle: CycleCode;
  niveauId: string;
  niveauNom: string;
  effectif: number;
  filles: number;
  garcons: number;
  capacite: number;
  titulaireId?: string;
  titulaireNom: string;
  salleNom: string;
  examen: string;
  statut: 'ouverte' | 'presque_complete' | 'complete' | 'depassee';
}

// ---------------------------------------------------------------- Admissions
export interface AdmissionListeDto {
  id: string;
  numero: string;
  candidat: string;
  sexe: 'F' | 'M';
  niveauId: string;
  niveauNom: string;
  cycle: CycleCode;
  parentNom: string;
  parentTel: string;
  creeLe: string;
  piecesRecues: number;
  piecesTotal: number;
  statut: import('./modeles').StatutAdmission;
  brouillon: boolean;
}

export interface AdmissionDetailDto {
  demande: import('./modeles').DemandeAdmission;
  niveauNom: string;
  cycle: CycleCode;
  ageAu31Decembre: number;
  ageMinimal?: number;
  transitions: import('./modeles').StatutAdmission[];
  classesProposees: { id: string; nom: string; effectif: number; capacite: number }[];
  fratrie: { id: string; nom: string; classe: string }[];
  frais: { libelle: string; montant: number; remise: number; echeance: string }[];
  piecesManquantes: string[];
}

// ---------------------------------------------------------------- Présences (§ 5.6)
export type MarquePresence = 'present' | 'absent' | 'retard';

export interface LigneAppelDto {
  eleveId: string;
  numero: number;
  nom: string;
  prenom: string;
  statut: MarquePresence;
  heureArrivee?: string;
  /** Rappel utile à l'appel (absence récente justifiée, allergie…). */
  note?: string;
}

export interface CreneauAppelDto {
  cle: string;
  debut: string;
  fin?: string;
  libelle: string;
  fait: boolean;
}

export interface AppelDto {
  classeId: string;
  classeNom: string;
  cycle: CycleCode;
  effectif: number;
  date: string;
  creneau: string;
  debut: string;
  libelle: string;
  enseignant?: string;
  creneaux: CreneauAppelDto[];
  valide: boolean;
  valideLe?: string;
  lignes: LigneAppelDto[];
  modifiable: boolean;
}

export interface ClasseJourDto {
  classeId: string;
  nom: string;
  cycle: CycleCode;
  titulaireNom: string;
  remplacant?: string;
  effectif: number;
  /** Nombre d'élèves pointés par le dernier appel validé ; null si aucun appel fait. */
  presents: number | null;
  absents: number;
  retards: number;
  fait: boolean;
  creneaux: CreneauAppelDto[];
}

export interface JourPresencesDto {
  date: string;
  classes: ClasseJourDto[];
  effectif: number;
  presents: number;
  absents: number;
  retards: number;
  appelsAFaire: number;
}

export interface AbsenceDto {
  presenceId: string;
  eleveId: string;
  eleveNom: string;
  classeNom: string;
  cycle: CycleCode;
  date: string;
  creneau: string;
  statut: 'absent' | 'retard';
  heureArrivee?: string;
  justification?: NonNullable<import('./modeles').Presence['justification']>;
  ageHeures: number;
}

export interface JourEleveDto {
  date: string;
  marque: 'P' | 'A' | 'R' | 'E' | null;
}

export interface PresenceEleveDto {
  depuis: string;
  jours: number;
  presences: number;
  absencesJustifiees: number;
  absencesNonJustifiees: number;
  retards: number;
  taux: number | null;
  calendrier: JourEleveDto[];
  mois: string;
  justifications: AbsenceDto[];
}

// ---------------------------------------------------------------- Tableaux de bord (§ 5.1)
export interface LigneCycleDashDto {
  cycle: CycleCode;
  classes: number;
  eleves: number;
  presents: number;
  taux: number | null;
}

export interface LigneClasseDashDto {
  classeId: string;
  nom: string;
  cycle: CycleCode;
  titulaireNom: string;
  remplacant?: string;
  effectif: number;
  presents: number | null;
  taux: number | null;
  appelFait: boolean;
  /** Étape du circuit de bulletins (1 à 5) ; absente si aucun circuit ouvert. */
  etapeBulletin?: 1 | 2 | 3 | 4 | 5;
}

export interface AvancementBulletinDto {
  cycle: CycleCode;
  pourcentNotes: number;
  etape: 1 | 2 | 3 | 4 | 5;
}

export interface ActiviteRecenteDto {
  titre: string;
  detail: string;
  quand: string;
}

export interface EcheanceDto {
  date: string;
  titre: string;
}

export interface DashboardDto {
  /** Journée de la crèche : présent dans l'espace crèche seulement. */
  journalCreche?: { arrives: number; repas: number; siestes: number; changes: number; sansArrivee: string[] };
  /** Avancement des carnets de la période : espaces crèche et maternelle. */
  carnets?: { periode: string; complets: number; attendus: number; aRenforcer: number };
  espace: string;
  date: string;
  eleves: number;
  presencesVisibles: boolean;
  presents: number;
  absents: number;
  appelsAFaire: number;
  appelsAFaireNoms: string[];
  /** Absent si l'utilisateur n'a aucun droit sur les finances. */
  finances?: { encaisseMois: number; attenduMois: number; impayes: number; famillesImpayes: number; famillesRetard: number };
  notes: { pourcent: number; cloture: string };
  bulletinsAValider: string[];
  cycles: LigneCycleDashDto[];
  classes: LigneClasseDashDto[];
  bulletins: AvancementBulletinDto[];
  taches: import('./modeles').Tache[];
  tachesTotal: number;
  activites: ActiviteRecenteDto[];
  echeances: EcheanceDto[];
  absencesAJustifier: number;
  retardsAJustifier: number;
}

// ---------------------------------------------------------------- Notes et bulletins (§ 5.8, § 5.9)
export type EtapeCircuit = 1 | 2 | 3 | 4 | 5;

export interface PeriodeDto {
  id: string;
  libelle: string;
  clotureNotes: string;
  conseil: string;
  remiseBulletins: string;
}

export interface LigneBulletinsClasseDto {
  classeId: string;
  nom: string;
  cycle: CycleCode;
  titulaireNom: string;
  effectif: number;
  matieresValidees: number;
  matieresTotal: number;
  pourcentNotes: number;
  etape: EtapeCircuit;
  moyenneClasse: number | null;
  bulletinsPrets: number;
  dateConseil?: string;
}

export interface BulletinsListeDto {
  periode: PeriodeDto;
  periodes: PeriodeDto[];
  lignes: LigneBulletinsClasseDto[];
}

export interface MatiereCircuitDto {
  matiereId: string;
  nom: string;
  coefficient: number;
  statut: 'brouillon' | 'validee' | 'verrouillee';
  enseignant: string;
  saisies: number;
  attendues: number;
}

export interface EleveCircuitDto {
  eleveId: string;
  numero: number;
  nom: string;
  moyenne: number | null;
  rang: string;
  mention: string;
  bloque: boolean;
  bloques: { matiereId: string; matiere: string; raison: string }[];
}

export interface DetailBulletinsClasseDto {
  periode: PeriodeDto;
  classeId: string;
  classeNom: string;
  cycle: CycleCode;
  titulaireNom: string;
  etape: EtapeCircuit;
  dateConseil?: string;
  historique: { date: string; etape: EtapeCircuit; auteur: string; commentaire?: string }[];
  matieres: MatiereCircuitDto[];
  eleves: EleveCircuitDto[];
  moyenneClasse: number | null;
  plusForte: number | null;
  plusFaible: number | null;
  tauxReussite: number | null;
  peutAvancer: boolean;
  peutReculer: boolean;
  blocage?: string;
}

export interface LigneBulletinDto {
  matiere: string;
  coefficient: number;
  moyenneClasseEleve: number | null;
  composition: number | null;
  moyenne: number | null;
  points: number | null;
  moyenneClasse: number | null;
  appreciation: string;
  etat: 'ok' | 'bloque' | 'vide';
}

export interface BulletinDto {
  periode: PeriodeDto;
  anneeLibelle: string;
  etablissement: { nom: string; commune: string; quartier: string; ae: string; cap: string };
  eleve: { id: string; nom: string; prenom: string; matricule: string; dateNaissance: string; lieuNaissance: string; redoublant: boolean };
  classe: { id: string; nom: string; cycle: CycleCode; effectif: number; titulaire: string };
  lignes: LigneBulletinDto[];
  totalCoefficients: number;
  totalPoints: number;
  moyenne: number | null;
  rang: string;
  moyenneClasse: number | null;
  plusForte: number | null;
  plusFaible: number | null;
  assiduite: { justifiees: number; nonJustifiees: number; retards: number };
  etape: EtapeCircuit;
  dateConseil?: string;
  dateRemise: string;
  mentionConseil: string;
  mentionProposee: string;
  appreciationGenerale: string;
  appreciationConseil: string;
  directeur: string;
  peutModifier: boolean;
  /** Matières encore sans moyenne (bloquées) pour afficher l'alerte. */
  matieresBloquees: string[];
}

export interface EvaluationGrilleDto {
  id: string;
  libelle: string;
  type: 'devoir' | 'interrogation' | 'composition';
  bareme: number;
  coefficient: number;
}

export interface LigneGrilleDto {
  eleveId: string;
  numero: number;
  nom: string;
  notes: Record<string, { valeur: number | null; absent: boolean }>;
  moyenneClasse: number | null;
  composition: number | null;
  moyenne: number | null;
  etat: 'ok' | 'bloque' | 'vide';
  appreciation: string;
}

export interface GrilleNotesDto {
  periode: PeriodeDto;
  classeId: string;
  classeNom: string;
  cycle: CycleCode;
  matiereId: string;
  matiereNom: string;
  coefficient: number;
  formule: string;
  statut: 'brouillon' | 'validee' | 'verrouillee';
  evaluations: EvaluationGrilleDto[];
  lignes: LigneGrilleDto[];
  moyenneClasse: number | null;
  nbSup10: number;
  plusForte: number | null;
  plusFaible: number | null;
  compositionsSaisies: number;
  modifiable: boolean;
  matieres: { id: string; nom: string }[];
}

export interface LigneScolariteDto {
  matiere: string;
  coefficient: number;
  moyenneClasseEleve: number | null;
  composition: number | null;
  moyenne: number | null;
  points: number | null;
  moyenneClasse: number | null;
  appreciation: string;
}

// ---------------------------------------------------------------- Paramètres (SFD § 5.15)
export interface LigneNiveauDto {
  id: string;
  cycle: CycleCode;
  libelle: string;
  classes: number;
  eleves: number;
  evaluation: string;
  examen: string;
  ageMin?: number;
  actif: boolean;
}

export interface LigneMatiereParamDto {
  id: string;
  matiereId: string;
  nom: string;
  coefficient: number;
  heures: number;
  enseignant: string;
  noteSur: number;
  compteComposition: boolean;
  serie?: string;
}

export interface MatieresParamDto {
  niveaux: { id: string; libelle: string; cycle: CycleCode }[];
  niveauId: string;
  totalCoefficients: number;
  lignes: LigneMatiereParamDto[];
  catalogue: { id: string; nom: string }[];
}

export interface PeriodeParamDto {
  id: string;
  libelle: string;
  debut: string;
  fin: string;
  clotureNotes: string;
  conseil: string;
  remiseBulletins: string;
  statut: 'en_cours' | 'a_venir' | 'terminee';
}

export interface NotationParamDto {
  anneeLibelle: string;
  rentree: string;
  finCours: string;
  periodes: PeriodeParamDto[];
  notation: import('./modeles').ParametresNotation;
}

// ---------------------------------------------------------------- Emploi du temps (SFD § 5.10)
export interface CaseEdtDto {
  id: string;
  jour: number;
  debut: string;
  fin: string;
  matiere: string;
  classeId: string;
  classe: string;
  enseignantId?: string;
  enseignant: string;
  salleId?: string;
  salle: string;
  remplacant?: string;
  conflit?: string;
}

export interface EdtDto {
  vue: 'classe' | 'enseignant' | 'salle';
  cibleId: string;
  cibleNom: string;
  semaine: { debut: string; fin: string; jours: string[] };
  plages: { debut: string; fin: string }[];
  cases: CaseEdtDto[];
  conflits: string[];
  options: { classes: { id: string; nom: string }[]; enseignants: { id: string; nom: string }[]; salles: { id: string; nom: string }[]; matieres: { id: string; nom: string }[] };
  modifiable: boolean;
}

export interface RemplacementDto {
  creneauId: string;
  enseignantAbsent: string;
  classe: string;
  matiere: string;
  debut: string;
  fin: string;
  salle: string;
  remplacantId?: string;
  remplacant?: string;
  disponibles: { id: string; nom: string }[];
}

// ---------------------------------------------------------------- Incidents (SFD § 5.12)
export interface IncidentDto {
  id: string;
  dateHeure: string;
  eleveId: string;
  eleveNom: string;
  classeNom: string;
  cycle: CycleCode | null;
  type: string;
  lieu: string;
  description: string;
  soins: string;
  declarant: string;
  statut: 'declare' | 'famille_prevenue' | 'lu' | 'clos';
  signatureDemandee: boolean;
  famillePrevenueLe?: string;
  luLe?: string;
  discipline?: { faits: string; mesure: 'convocation' | 'avertissement' | 'blame' | 'exclusion_temporaire' | 'aucune'; suivi: string };
  peutGerer: boolean;
}

// ---------------------------------------------------------------- Journal de crèche et carnet de développement (SFD § 5.10)
export interface EvenementJournalDto {
  id: string;
  heure: string;
  type: string;
  valeur: string;
  detail?: string;
  personne?: string;
}

export interface EnfantJournalDto {
  eleveId: string;
  nom: string;
  prenom: string;
  statut: 'present' | 'absent' | 'attendu' | 'parti';
  arrivee?: string;
  depart?: string;
  humeur?: string;
  repas?: string;
  siesteDepuis?: string;
  changes: number;
  evenements: EvenementJournalDto[];
  motifAbsence?: string;
  personnesAutorisees: { nom: string; lien: string }[];
}

export interface JournalDto {
  date: string;
  classes: { id: string; nom: string }[];
  classe: { id: string; nom: string; niveau: string; effectif: number; educatrice: string };
  attendus: number;
  presents: number;
  absents: number;
  aRecuperer: number;
  enfants: EnfantJournalDto[];
  activites: { heure: string; libelle: string; fait: boolean }[];
  alertes: { eleve: string; titre: string; detail: string }[];
  departs: { eleve: string; personne: string }[];
  peutSaisir: boolean;
}

export interface LigneDeveloppementDto {
  eleveId: string;
  nom: string;
  niveaux: Record<string, { niveau: 'acquis' | 'en_cours' | 'a_renforcer'; observation: string } | undefined>;
}

export interface DeveloppementClasseDto {
  classe: { id: string; nom: string; cycle: CycleCode; effectif: number };
  classes: { id: string; nom: string }[];
  periode: PeriodeDto;
  periodes: PeriodeDto[];
  domaines: string[];
  lignes: LigneDeveloppementDto[];
  renseignes: number;
  attendus: number;
  peutSaisir: boolean;
}

export interface DeveloppementEleveDto {
  eleveId: string;
  domaines: { domaine: string; niveaux: { periode: string; niveau: 'acquis' | 'en_cours' | 'a_renforcer'; observation: string }[] }[];
  periodes: PeriodeDto[];
}

// ---------------------------------------------------------------- Orientation et examens (SFD § 5.11)
export interface CandidatDto {
  id: string;
  eleveId: string;
  nom: string;
  classeNom: string;
  cycle: CycleCode;
  examen: 'DEF' | 'Bac';
  dossierComplet: boolean;
  identiteVerifiee: boolean;
  resultat?: 'admis' | 'ajourne';
}

export interface VoeuxDto {
  eleveId: string;
  nom: string;
  classeNom: string;
  cycle: CycleCode;
  voeux: string[];
  repondule?: string;
  avisConseil?: string;
}

export interface OrientationDto {
  candidats: CandidatDto[];
  voeux: VoeuxDto[];
  peutGerer: boolean;
}

// ---------------------------------------------------------------- Finances (SFD § 5.13)
export interface FinanceResumeDto {
  mois: string;
  encaisseAujourdhui: { montant: number; nombre: number };
  encaisseMois: { montant: number; pourcent: number };
  impayes: { montant: number; familles: number; enRetard: number };
  aRapprocher: { nombre: number; montant: number };
}

export interface PaiementLigneDto {
  id: string;
  reference: string;
  dateHeure: string;
  eleveNom: string;
  classeNom: string;
  cycle: CycleCode | null;
  payeur: string;
  motif: string;
  mode: 'especes' | 'orange_money' | 'moov_money' | 'virement' | 'cheque';
  encaissePar: string;
  montant: number;
  statut: 'en_cours' | 'valide' | 'partiel' | 'a_rapprocher' | 'annule' | 'expire';
}

export interface ImpayeDto {
  eleveId: string;
  eleveNom: string;
  classeNom: string;
  cycle: CycleCode | null;
  payeur: string;
  telephone: string;
  reste: number;
  plusAncienne: string;
  joursRetard: number;
  nbLignes: number;
  derniereRelance?: string;
}

export interface VirementDto {
  id: string;
  reference: string;
  dateHeure: string;
  payeur: string;
  libelleBancaire: string;
  montant: number;
  suggestions: { eleveId: string; nom: string; classeNom: string; reste: number; pertinence: number }[];
}

export interface FraisDto {
  id: string;
  libelle: string;
  type: string;
  cycle: CycleCode;
  niveaux: string;
  montant: number;
  periodicite: string;
  echeances: string;
  optionnel: boolean;
}

export interface LigneEcheancierDto {
  id: string;
  libelle: string;
  type: string;
  echeance: string;
  montant: number;
  remise: number;
  motifRemise?: string;
  paye: number;
  reste: number;
  statut: 'a_venir' | 'a_payer' | 'paye' | 'partiel' | 'en_retard';
}

export interface EcheancierEleveDto {
  eleveId: string;
  eleveNom: string;
  matricule: string;
  classeNom: string;
  cycle: CycleCode | null;
  total: number;
  paye: number;
  reste: number;
  pourcentPaye: number;
  retard: number;
  prochaine?: { montant: number; date: string };
  lignes: LigneEcheancierDto[];
  paiements: PaiementLigneDto[];
  peutEncaisser: boolean;
  peutRemise: boolean;
  peutAnnuler: boolean;
}

export interface CaisseDto {
  date: string;
  session: { id: string; caissier: string; ouverteLe: string; fondInitial: number; clotureeLe?: string; especesComptees?: number; ecart?: number } | null;
  especesAttendues: number;
  encaisseEspeces: number;
  peutOuvrir: boolean;
  peutCloturer: boolean;
}

export interface RecuDto {
  reference: string;
  dateHeure: string;
  etablissement: { nom: string; quartier: string; commune: string; telephone: string };
  payeur: string;
  eleves: string[];
  lignes: { libelle: string; montant: number }[];
  mode: string;
  montant: number;
  encaissePar: string;
  statut: string;
  annulation?: { date: string; motif: string; contreRecu: string };
}

// ---------------------------------------------------------------- Communication (SFD § 5.14)
export interface ConversationDto {
  eleveId: string;
  eleveNom: string;
  classeNom: string;
  cycle: CycleCode | null;
  contact: string;
  dernier: { contenu: string; dateHeure: string; sens: 'ecole' | 'famille' };
  nonLus: number;
  total: number;
  archivee: boolean;
  peutArchiver: boolean;
}

export interface MessageDto {
  id: string;
  dateHeure: string;
  sens: 'ecole' | 'famille';
  auteur: string;
  contenu: string;
  canal: 'app' | 'whatsapp' | 'sms';
  lu: boolean;
  pieceJointe?: string;
}

export interface FilMessagesDto {
  eleveId: string;
  eleveNom: string;
  classeNom: string;
  cycle: CycleCode | null;
  contact: { nom: string; lien: string; telephone: string; canaux: string[]; aApplication: boolean } | null;
  messages: MessageDto[];
  peutEcrire: boolean;
}

export interface AnnonceDto {
  id: string;
  titre: string;
  contenu: string;
  cibleLibelle: string;
  cibleType: 'etablissement' | 'cycle' | 'niveau' | 'classe';
  auteur: string;
  creeLe: string;
  programmeeLe?: string;
  envoyeeLe?: string;
  statut: 'brouillon' | 'programmee' | 'envoyee';
  destinataires: number;
  lus: number;
  action?: { type: string; libelle: string; echeance?: string; oui: number; non: number; sansReponse: number };
  peutGerer: boolean;
}

export interface ModeleMessageDto {
  id: string;
  titre: string;
  contenu: string;
}

export interface CiblesAnnonceDto {
  cycles: { code: CycleCode; libelle: string }[];
  niveaux: { id: string; libelle: string; cycle: CycleCode }[];
  classes: { id: string; libelle: string; cycle: CycleCode }[];
  etablissementPossible: boolean;
}

// ---------------------------------------------------------------- Calendrier (SFD § 5.15)
export interface EvenementDto {
  id: string;
  titre: string;
  debut: string;
  fin?: string;
  journee: boolean;
  type: 'periode' | 'cloture' | 'conseil' | 'bulletins' | 'echeance' | 'vacances' | 'reunion' | 'sortie' | 'examen' | 'autre';
  cycles: CycleCode[];
  classes: string[];
  classeIds: string[];
  visibleFamilles: boolean;
  rappel: 'aucun' | 'j-1' | 'j-2' | 'j-7';
  auto: boolean;
  peutGerer: boolean;
}

export interface CalendrierDto {
  anneeLibelle: string;
  rentree: string;
  fin: string;
  evenements: EvenementDto[];
  cyclesGerables: CycleCode[];
}

// ---------------------------------------------------------------- Équipe et accès (SFD § 4 et § 5.17)
export interface MembreListeDto {
  id: string;
  nom: string;
  prenom: string;
  fonctionId: string;
  fonctionLibelle: string;
  typeFonction: 'globale' | 'cycle';
  perimetre: CycleCode[];
  acces: string;
  derniereConnexion?: string;
  statut: 'actif' | 'invitation' | 'suspendu';
  ajustements: number;
  invitationEnvoyeeLe?: string;
}

export interface EquipeDto {
  membres: MembreListeDto[];
  resume: { total: number; globales: number; plusieursCycles: number; invitations: string[] };
  peutGerer: boolean;
  peutFonctions: boolean;
}

export interface FonctionDto {
  id: string;
  libelle: string;
  type: 'globale' | 'cycle';
  droits: Record<string, 'aucun' | 'consulter' | 'gerer'>;
  permissions: string[];
  systeme: boolean;
  nbMembres: number;
}

export interface EntreeAuditDto {
  id: string;
  dateHeure: string;
  membre: string;
  action: string;
  objet: string;
  ancien?: string;
  nouveau?: string;
}

export interface FicheMembreDto {
  membre: MembreListeDto & { telephone: string; email?: string; creeLe: string };
  fonction: FonctionDto;
  cycles: CycleCode[];
  matrice: { domaine: string; libelle: string; cycles: { cycle: CycleCode; niveau: 'aucun' | 'consulter' | 'gerer'; ajuste: boolean }[] }[];
  permissions: { code: string; libelle: string; actif: boolean; origine: 'fonction' | 'ajout' | 'retrait' | 'aucune' }[];
  ajustements: { cycle: string; domaine: string; libelle: string; niveau: 'aucun' | 'consulter' | 'gerer'; auteur: string; date: string }[];
  classes: { libelle: string; cycle: CycleCode; role: string; matiere?: string }[];
  espaces: string[];
  activite: EntreeAuditDto[];
  peutModifier: boolean;
  estMoi: boolean;
  dernierDirection: boolean;
}

// ---------------------------------------------------------------- Rapports (§ 5.14)
export interface RapportPeriodeDto {
  periode: PeriodeDto;
  periodes: PeriodeDto[];
  cycles: CycleCode[];
  peutExporter: boolean;
}

export interface LigneMoyenneDto {
  classeId: string;
  classeNom: string;
  cycle: CycleCode;
  effectif: number;
  /** Moyenne /20 ; null pour la crèche et la maternelle. */
  moyenne: number | null;
  /** Pourcentage de domaines acquis (maternelle). */
  acquis: number | null;
  tauxReussite: number | null;
}

export interface EleveSuiviDto {
  eleveId: string;
  eleveNom: string;
  classeNom: string;
  cycle: CycleCode;
  moyenne: number | null;
  matieresFaibles: number;
}

export interface RapportAcademiqueDto extends RapportPeriodeDto {
  tauxReussite: number | null;
  moyenneEtablissement: number | null;
  enDifficulte: number;
  lignes: LigneMoyenneDto[];
  aSuivre: EleveSuiviDto[];
  seuilReussite: number;
}

export interface LignePresenceRapportDto {
  classeId: string;
  classeNom: string;
  cycle: CycleCode;
  effectif: number;
  jours: number;
  absences: number;
  nonJustifiees: number;
  retards: number;
  taux: number | null;
}

export interface EleveAbsentDto {
  eleveId: string;
  eleveNom: string;
  classeNom: string;
  cycle: CycleCode;
  absences: number;
  nonJustifiees: number;
  retards: number;
}

export interface RapportPresenceDto extends RapportPeriodeDto {
  tauxGlobal: number | null;
  absences: number;
  nonJustifiees: number;
  retards: number;
  lignes: LignePresenceRapportDto[];
  eleves: EleveAbsentDto[];
}

export interface LigneFinanceRapportDto {
  cycle: CycleCode;
  eleves: number;
  attendu: number;
  encaisse: number;
  reste: number;
  echu: number;
  taux: number | null;
}

export interface RapportFinancesDto extends RapportPeriodeDto {
  attendu: number;
  encaisse: number;
  taux: number | null;
  echu: number;
  parCycle: LigneFinanceRapportDto[];
  parMode: { mode: string; libelle: string; nombre: number; montant: number }[];
}

export interface LigneEffectifDto {
  classeId: string;
  classeNom: string;
  cycle: CycleCode;
  effectif: number;
  filles: number;
  garcons: number;
  capacite: number;
  remplissage: number;
  nouveaux: number;
}

export interface RapportEffectifsDto extends RapportPeriodeDto {
  eleves: number;
  filles: number;
  garcons: number;
  nouveaux: number;
  placesLibres: number;
  lignes: LigneEffectifDto[];
}

// ---------------------------------------------------------------- Règles de gestion paramétrables (Annexe A)
export interface ReglesParamDto {
  finances: Parametres['finances'];
  presences: Parametres['presences'];
  admissions: Parametres['admissions'];
  classes: Parametres['classes'];
  documents: Parametres['documents'];
  communication: Parametres['communication'];
  session: Parametres['session'];
}
