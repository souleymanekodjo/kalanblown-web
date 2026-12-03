import { ContexteAcces, aPermission, droitEspace, messageRefus, niveauAuMoins, perimetre } from '../../util-acces/acces';
import { Domaine, Membre, NiveauDroit, Permission } from '../../util-modeles/acces';
import { CycleCode, EspaceCode, estEspace } from '../../util-modeles/cycles';
import { Db } from '../../util-modeles/db';
import { Canal, EnvoiSimule } from '../../util-modeles/modeles';
import { ErreurApi, nonAuthentifie, refuse } from './erreurs';

export type MethodeApi = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequeteApi {
  methode: MethodeApi;
  /** URL relative commençant par /api/ (avec éventuelle query string). */
  url: string;
  body: unknown;
  /** Jeton d'authentification : identifiant du membre (simulation). */
  token: string | null;
}

export interface ReponseApi {
  status: number;
  body: unknown;
  /** La base a été modifiée (à persister). */
  modifie: boolean;
}

export const dateDe = (iso: string) => iso.slice(0, 10);
export const heureDe = (iso: string) => iso.slice(11, 16);

/** Contexte passé à chaque handler du faux backend. */
export class Contexte {
  readonly query: URLSearchParams;
  constructor(
    readonly db: Db,
    readonly params: Record<string, string>,
    url: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    readonly body: any,
    readonly membre: Membre | null,
  ) {
    this.query = new URL(url, 'http://local').searchParams;
  }

  get maintenant(): string {
    return this.db.maintenant;
  }
  get aujourdhui(): string {
    return dateDe(this.db.maintenant);
  }

  /** Membre connecté : 401 sinon. */
  get auteur(): Membre {
    if (!this.membre) throw nonAuthentifie();
    return this.membre;
  }

  get acces(): ContexteAcces {
    const m = this.auteur;
    const fonction = this.db.fonctions.find((f) => f.id === m.fonctionId)!;
    return { membre: m, fonction, cyclesActifs: this.db.cyclesConfig.filter((c) => c.actif).map((c) => c.code) };
  }

  get perimetre(): CycleCode[] {
    return perimetre(this.acces);
  }

  /** Espace demandé par la requête (?espace=global|creche|…), global par défaut. */
  get espace(): EspaceCode {
    const e = this.query.get('espace');
    return estEspace(e) ? e : 'global';
  }

  /** Cycles visibles pour l'espace demandé, bornés par le périmètre de l'utilisateur. */
  get cyclesVisibles(): CycleCode[] {
    const p = this.perimetre;
    return this.espace === 'global' ? p : p.filter((c) => c === this.espace);
  }

  /** Vérifie un droit sur un domaine (403 explicite sinon, RG-ACC-07). */
  exiger(domaine: Domaine, niveau: NiveauDroit = 'consulter', espace: EspaceCode = this.espace): void {
    if (!niveauAuMoins(droitEspace(this.acces, domaine, espace), niveau)) throw refuse(messageRefus(domaine, espace));
  }

  /** Droit effectif sur un cycle précis. */
  peutSurCycle(domaine: Domaine, niveau: NiveauDroit, cycle: CycleCode): boolean {
    return niveauAuMoins(droitEspace(this.acces, domaine, cycle), niveau);
  }

  exigerSurCycle(domaine: Domaine, niveau: NiveauDroit, cycle: CycleCode): void {
    if (!this.peutSurCycle(domaine, niveau, cycle)) throw refuse(messageRefus(domaine, cycle));
  }

  exigerPermission(permission: Permission, message: string): void {
    if (!aPermission(this.acces, permission)) throw refuse(message);
  }

  aPermission(permission: Permission): boolean {
    return aPermission(this.acces, permission);
  }

  // ---------------------------------------------------------------- Numérotation et identifiants
  prochain(cle: string): number {
    const n = (this.db.compteurs[cle] ?? 0) + 1;
    this.db.compteurs[cle] = n;
    return n;
  }

  id(prefixe: string): string {
    return `${prefixe}-${this.prochain('id:' + prefixe).toString().padStart(5, '0')}`;
  }

  // ---------------------------------------------------------------- Effets de bord simulés
  journaliser(action: string, objet: string, ancien?: string, nouveau?: string): void {
    this.db.audit.unshift({ id: this.id('aud'), dateHeure: this.maintenant, membreId: this.membre?.id ?? 'systeme', action, objet, ancien, nouveau });
  }

  notifierWeb(membreId: string, titre: string, detail: string, lien?: string): void {
    this.db.notifications.unshift({ id: this.id('ntf'), membreId, dateHeure: this.maintenant, titre, detail, lien, lu: false });
  }

  /** Enregistre un message sortant (SMS, WhatsApp, application) dans la boîte d'envoi de démonstration (§ 6). */
  envoyer(e: { canal: Canal; destinataire: string; telephone: string; evenement: string; contenu: string }): EnvoiSimule {
    const envoi: EnvoiSimule = { id: this.id('env'), dateHeure: this.maintenant, ...e };
    this.db.envois.unshift(envoi);
    if (this.db.envois.length > 400) this.db.envois.length = 400;
    return envoi;
  }

  /** Notifie les responsables d'un élève selon leurs canaux (Application → WhatsApp → SMS). */
  notifierFamille(eleveId: string, evenement: string, contenu: string, options: { sms?: boolean; seulementPrincipal?: boolean } = {}): void {
    const eleve = this.db.eleves.find((e) => e.id === eleveId);
    if (!eleve) return;
    for (const lien of eleve.responsables) {
      if (options.seulementPrincipal && !lien.principal) continue;
      const r = this.db.responsables.find((x) => x.id === lien.responsableId);
      if (!r) continue;
      const canal: Canal = r.aApplication && !options.sms ? 'app' : r.canaux.includes('whatsapp') ? 'whatsapp' : 'sms';
      this.envoyer({ canal, destinataire: `${r.prenom} ${r.nom}`, telephone: r.telephone, evenement, contenu: contenu.slice(0, canal === 'sms' ? 160 : 400) });
    }
  }
}

export type Handler = (ctx: Contexte) => unknown;
export interface Route {
  methode: MethodeApi;
  motif: string;
  handler: Handler;
  /** Route accessible sans authentification. */
  publique?: boolean;
}

export { ErreurApi };
