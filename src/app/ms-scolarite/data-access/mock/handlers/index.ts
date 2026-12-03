import { enregistrer } from '../routeur';
import { ROUTES_AUTH } from './auth';
import { ROUTES_DEMO } from './demo';
import { ROUTES_NOTIFICATIONS } from './notifications';

let enregistre = false;

/** Enregistre tous les handlers du faux backend (idempotent). */
export function enregistrerHandlers(): void {
  if (enregistre) return;
  enregistre = true;
  enregistrer(ROUTES_AUTH);
  enregistrer(ROUTES_NOTIFICATIONS);
  enregistrer(ROUTES_DEMO);
}
