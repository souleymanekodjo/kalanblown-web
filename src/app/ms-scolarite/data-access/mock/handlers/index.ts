import { enregistrer } from '../routeur';
import { ROUTES_ADMISSIONS } from './admissions';
import { ROUTES_BULLETINS } from './bulletins';
import { ROUTES_NOTES } from './notes';
import { ROUTES_AUTH } from './auth';
import { ROUTES_DASHBOARD } from './dashboard';
import { ROUTES_DEMO } from './demo';
import { ROUTES_INCIDENTS } from './incidents';
import { ROUTES_PRESCOLAIRE } from './prescolaire';
import { ROUTES_ORIENTATION } from './orientation';
import { ROUTES_CALENDRIER } from './calendrier';
import { ROUTES_COMMUNICATION } from './communication';
import { ROUTES_FINANCES } from './finances';
import { ROUTES_EQUIPE } from './equipe';
import { ROUTES_RAPPORTS } from './rapports';
import { ROUTES_EDT } from './edt';
import { ROUTES_PARAMETRES } from './parametres';
import { ROUTES_ELEVES } from './eleves';
import { ROUTES_NOTIFICATIONS } from './notifications';
import { ROUTES_PRESENCES } from './presences';
import { ROUTES_RECHERCHE } from './recherche';

let enregistre = false;

/** Enregistre tous les handlers du faux backend (idempotent). */
export function enregistrerHandlers(): void {
  if (enregistre) return;
  enregistre = true;
  enregistrer(ROUTES_AUTH);
  enregistrer(ROUTES_NOTIFICATIONS);
  enregistrer(ROUTES_DEMO);
  enregistrer(ROUTES_RECHERCHE);
  enregistrer(ROUTES_ELEVES);
  enregistrer(ROUTES_ADMISSIONS);
  enregistrer(ROUTES_PRESENCES);
  enregistrer(ROUTES_DASHBOARD);
  enregistrer(ROUTES_NOTES);
  enregistrer(ROUTES_BULLETINS);
  enregistrer(ROUTES_PARAMETRES);
  enregistrer(ROUTES_EDT);
  enregistrer(ROUTES_INCIDENTS);
  enregistrer(ROUTES_PRESCOLAIRE);
  enregistrer(ROUTES_ORIENTATION);
  enregistrer(ROUTES_FINANCES);
  enregistrer(ROUTES_COMMUNICATION);
  enregistrer(ROUTES_CALENDRIER);
  enregistrer(ROUTES_EQUIPE);
  enregistrer(ROUTES_RAPPORTS);
}
