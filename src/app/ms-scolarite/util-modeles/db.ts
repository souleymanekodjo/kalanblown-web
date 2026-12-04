import { Fonction, Membre } from './acces';
import {
  Affectation,
  AnneeScolaire,
  Annonce,
  Appel,
  BulletinEleve,
  CandidatExamen,
  Classe,
  CircuitBulletin,
  CycleConfig,
  Creneau,
  DemandeAdmission,
  DocumentEleve,
  Eleve,
  EntreeAudit,
  EnvoiSimule,
  Evaluation,
  EvaluationDeveloppement,
  EvenementCalendrier,
  EvenementCreche,
  Etablissement,
  Frais,
  Incident,
  Inscription,
  LigneEcheancier,
  Matiere,
  MatiereNiveau,
  Message,
  Niveau,
  Note,
  NotificationWeb,
  Paiement,
  Parametres,
  Periode,
  Presence,
  Relance,
  Responsable,
  SaisieNotes,
  Salle,
  SessionCaisse,
  Tache,
  VoeuxOrientation,
} from './modeles';

/** Contenu complet de la base simulée (seed JSON + IndexedDB). */
export interface Db {
  version: number;
  /** Horloge simulée, date-heure ISO (ex. 2026-11-24T08:40). */
  maintenant: string;
  etablissement: Etablissement;
  annees: AnneeScolaire[];
  periodes: Periode[];
  cyclesConfig: CycleConfig[];
  niveaux: Niveau[];
  salles: Salle[];
  classes: Classe[];
  matieres: Matiere[];
  matieresNiveau: MatiereNiveau[];
  fonctions: Fonction[];
  membres: Membre[];
  affectations: Affectation[];
  responsables: Responsable[];
  eleves: Eleve[];
  inscriptions: Inscription[];
  documents: DocumentEleve[];
  admissions: DemandeAdmission[];
  appels: Appel[];
  presences: Presence[];
  creneaux: Creneau[];
  evaluations: Evaluation[];
  notes: Note[];
  saisies: SaisieNotes[];
  circuits: CircuitBulletin[];
  bulletins: BulletinEleve[];
  evenementsCreche: EvenementCreche[];
  developpement: EvaluationDeveloppement[];
  voeux: VoeuxOrientation[];
  candidats: CandidatExamen[];
  incidents: Incident[];
  frais: Frais[];
  echeancier: LigneEcheancier[];
  paiements: Paiement[];
  sessionsCaisse: SessionCaisse[];
  relances: Relance[];
  messages: Message[];
  annonces: Annonce[];
  /** Élèves dont la conversation est rangée dans les archives (absent des bases antérieures). */
  conversationsArchivees?: string[];
  evenements: EvenementCalendrier[];
  taches: Tache[];
  audit: EntreeAudit[];
  notifications: NotificationWeb[];
  envois: EnvoiSimule[];
  parametres: Parametres;
  /** Compteurs de numérotation continue : reçus, matricules, demandes… */
  compteurs: Record<string, number>;
}

export type NomCollection = {
  [K in keyof Db]: Db[K] extends unknown[] ? K : never;
}[keyof Db];
