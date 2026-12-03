/** Erreur HTTP simulée (403 accès refusé, 404, 409 conflit, 422 validation). */
export class ErreurApi extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export const introuvable = (message = 'Élément introuvable') => new ErreurApi(404, message);
export const refuse = (message: string) => new ErreurApi(403, message);
export const conflit = (message: string, details?: unknown) => new ErreurApi(409, message, details);
export const invalide = (message: string, details?: unknown) => new ErreurApi(422, message, details);
export const nonAuthentifie = (message = 'Session expirée : veuillez vous reconnecter') => new ErreurApi(401, message);
