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
