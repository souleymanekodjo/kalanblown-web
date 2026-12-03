import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Modale } from '@shared/ui/modale';
import { Bandeau, EtatVide, Progress, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate, formaterNombre } from '@shared/utils/format';
import { CommunicationApi } from '../../data-access/api/communication-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { AnnonceDto, CiblesAnnonceDto } from '../../util-modeles/dto';

type TypeCible = 'etablissement' | 'cycle' | 'niveau' | 'classe';
const STATUTS = {
  envoyee: { libelle: 'Envoyée', ton: 'succes' as const },
  programmee: { libelle: 'Programmée', ton: 'info' as const },
  brouillon: { libelle: 'Brouillon', ton: 'neutre' as const },
};

/** Annonces aux familles : établissement, cycle, niveau ou classe ; envoi immédiat, programmé ou brouillon (SFD § 5.14). */
@Component({
  selector: 'kb-communication-annonces',
  imports: [FormsModule, Modale, Bandeau, EtatVide, Statut, Progress],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .ann { padding: 16px 0; border-bottom: 1px solid var(--kb-separateur); } .ann:last-child { border-bottom: 0; }
    .tete { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; flex-wrap: wrap; }
    .tete h3 { margin: 0 0 4px; font-size: 15px; } .corps { margin: 6px 0; color: var(--kb-texte-2); }
    .lus { display: flex; align-items: center; gap: 10px; max-width: 360px; font-size: 13px; }
    .ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; } textarea.inp { min-height: 90px; }
    .cases { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-bottom: 12px; max-height: 120px; overflow: auto; } .cases label { font-weight: 400; font-size: 13px; }
    select.inp { width: auto; }
  `,
  template: `
    <section class="card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h2 class="h" style="margin:0">Annonces</h2>
        @if (peutEcrire()) { <button type="button" class="btn p" (click)="ouvrir()">Nouvelle annonce</button> }
      </div>
      @if (message()) { <kb-bandeau ton="succes">{{ message() }}</kb-bandeau> }
      @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
      @for (a of liste(); track a.id) {
        <article class="ann">
          <div class="tete">
            <div>
              <h3>{{ a.titre }}</h3>
              <span class="k">{{ a.cibleLibelle }} · {{ a.auteur }} · {{ quand(a) }}</span>
            </div>
            <kb-statut [libelle]="st[a.statut].libelle" [ton]="st[a.statut].ton" />
          </div>
          <p class="corps">{{ a.contenu }}</p>
          @if (a.action; as x) { <p class="k" style="margin:0 0 6px">Réponse demandée : {{ x.libelle }}{{ x.echeance ? ' avant le ' + date(x.echeance) : '' }} · {{ x.oui }} oui · {{ x.non }} non · {{ x.sansReponse }} sans réponse</p> }
          @if (a.statut === 'envoyee') { <div class="lus"><span>{{ a.lus }} / {{ a.destinataires }} lus</span><kb-progress [pourcent]="pourcent(a)" /></div> }
          @else { <span class="k">{{ a.destinataires }} destinataires</span> }
          @if (a.peutGerer && a.statut !== 'envoyee') {
            <div class="cluster" style="margin-top:8px">
              <button type="button" class="btn sm p" (click)="envoyer(a)">Envoyer maintenant</button>
              <button type="button" class="btn sm" (click)="supprimer(a)">Supprimer</button>
            </div>
          }
        </article>
      } @empty { <kb-etat-vide icone="communication" titre="Aucune annonce" texte="Les annonces envoyées aux familles apparaîtront ici." /> }
    </section>

    @if (ouverte()) {
      <kb-modale titre="Nouvelle annonce" largeur="640px" (fermer)="ouverte.set(false)">
        <label class="ch">Titre<input class="inp" name="titre" [ngModel]="titre()" (ngModelChange)="titre.set($event)" /></label>
        <label class="ch">Texte<textarea class="inp" name="texte" [ngModel]="texte()" (ngModelChange)="texte.set($event)"></textarea></label>
        <label class="ch">Public
          <select class="inp" name="type" [ngModel]="type()" (ngModelChange)="changerType($event)">
            @if (cibles()?.etablissementPossible) { <option value="etablissement">Tous les parents de l'établissement</option> }
            @if (cibles()?.cycles?.length) { <option value="cycle">Un ou plusieurs cycles</option> <option value="niveau">Un ou plusieurs niveaux</option> }
            <option value="classe">Une ou plusieurs classes</option>
          </select>
        </label>
        @if (type() !== 'etablissement') {
          <div class="cases" role="group" aria-label="Public ciblé">
            @for (o of options(); track o.id) { <label><input type="checkbox" [checked]="ids().includes(o.id)" (change)="basculer(o.id)" /> {{ o.libelle }}</label> }
          </div>
        }
        <label class="ch">Réponse demandée à la famille (facultatif)
          <select class="inp" name="action" [ngModel]="actionType()" (ngModelChange)="actionType.set($event)">
            <option value="">Aucune</option><option value="autorisation">Autorisation à signer</option><option value="coupon">Coupon-réponse</option><option value="confirmation">Confirmation de présence</option>
          </select>
        </label>
        @if (actionType()) {
          <label class="ch">Libellé de la demande<input class="inp" name="actionLib" [ngModel]="actionLibelle()" (ngModelChange)="actionLibelle.set($event)" /></label>
          <label class="ch">Réponse attendue avant le<input class="inp" type="date" name="actionEch" [ngModel]="actionEcheance()" (ngModelChange)="actionEcheance.set($event)" /></label>
        }
        <label class="ch">Envoi
          <select class="inp" name="mode" [ngModel]="mode()" (ngModelChange)="mode.set($event)">
            <option value="envoyer">Envoyer maintenant</option><option value="programmer">Programmer l'envoi</option><option value="brouillon">Enregistrer en brouillon</option>
          </select>
        </label>
        @if (mode() === 'programmer') { <label class="ch">Date et heure d'envoi<input class="inp" type="datetime-local" name="prog" [ngModel]="programmee()" (ngModelChange)="programmee.set($event)" /></label> }
        @if (erreurModale()) { <kb-bandeau ton="danger">{{ erreurModale() }}</kb-bandeau> }
        <div kbPied><button type="button" class="btn" (click)="ouverte.set(false)">Annuler</button><button type="button" class="btn p" (click)="creer()">{{ mode() === 'envoyer' ? 'Envoyer' : mode() === 'programmer' ? 'Programmer' : 'Enregistrer' }}</button></div>
      </kb-modale>
    }
  `,
})
export class CommunicationAnnonces {
  private readonly api = inject(CommunicationApi);
  private readonly toasts = inject(Toasts);
  private readonly utilisateur = inject(Utilisateur);
  readonly espace = espaceDeRoute();
  readonly liste = signal<AnnonceDto[]>([]);
  readonly cibles = signal<CiblesAnnonceDto | null>(null);
  readonly ouverte = signal(false);
  readonly titre = signal('');
  readonly texte = signal('');
  readonly type = signal<TypeCible>('classe');
  readonly ids = signal<string[]>([]);
  readonly actionType = signal('');
  readonly actionLibelle = signal('');
  readonly actionEcheance = signal('');
  readonly mode = signal<'envoyer' | 'programmer' | 'brouillon'>('envoyer');
  readonly programmee = signal('');
  readonly message = signal<string | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly erreurModale = signal<string | null>(null);
  readonly st = STATUTS;
  readonly date = formaterDate;
  readonly nombre = formaterNombre;
  readonly peutEcrire = computed(() => this.utilisateur.peut('communication', 'gerer'));
  readonly options = computed(() => {
    const c = this.cibles();
    if (!c) return [];
    if (this.type() === 'cycle') return c.cycles.map((x) => ({ id: x.code as string, libelle: x.libelle }));
    if (this.type() === 'niveau') return c.niveaux.map((x) => ({ id: x.id, libelle: x.libelle }));
    return c.classes.map((x) => ({ id: x.id, libelle: x.libelle }));
  });

  constructor() {
    effect(() => {
      const e = this.espace();
      untracked(() => {
        this.recharger();
        this.api.cibles(e).subscribe((c) => this.cibles.set(c));
      });
    });
  }

  private recharger(): void {
    this.api.annonces(this.espace()).subscribe((l) => this.liste.set(l));
  }

  quand(a: AnnonceDto): string {
    if (a.statut === 'envoyee') return `envoyée le ${formaterDate(a.envoyeeLe)} à ${a.envoyeeLe?.slice(11, 16)}`;
    if (a.statut === 'programmee') return `envoi prévu le ${formaterDate(a.programmeeLe)} à ${a.programmeeLe?.slice(11, 16)}`;
    return `créée le ${formaterDate(a.creeLe)}`;
  }
  pourcent(a: AnnonceDto): number {
    return a.destinataires ? Math.round((a.lus / a.destinataires) * 100) : 0;
  }

  ouvrir(): void {
    this.titre.set('');
    this.texte.set('');
    this.ids.set([]);
    this.actionType.set('');
    this.actionLibelle.set('');
    this.actionEcheance.set('');
    this.mode.set('envoyer');
    this.programmee.set('');
    this.erreurModale.set(null);
    this.type.set(this.cibles()?.etablissementPossible ? 'etablissement' : this.cibles()?.cycles.length ? 'cycle' : 'classe');
    this.ouverte.set(true);
  }
  changerType(t: TypeCible): void {
    this.type.set(t);
    this.ids.set([]);
  }
  basculer(id: string): void {
    this.ids.update((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  }

  creer(): void {
    this.erreurModale.set(null);
    this.api
      .creerAnnonce({
        titre: this.titre(),
        contenu: this.texte(),
        cible: { type: this.type(), ids: this.type() === 'etablissement' ? [] : this.ids() },
        mode: this.mode(),
        programmeeLe: this.mode() === 'programmer' ? this.programmee().replace(' ', 'T').slice(0, 16) : undefined,
        action: this.actionType() ? { type: this.actionType() as 'autorisation' | 'coupon' | 'confirmation', libelle: this.actionLibelle(), echeance: this.actionEcheance() || undefined } : undefined,
      })
      .subscribe({
        next: (a) => {
          this.ouverte.set(false);
          this.liste.update((l) => [a, ...l]);
          this.toasts.succes(a.statut === 'envoyee' ? `Annonce envoyée à ${a.destinataires} familles` : a.statut === 'programmee' ? 'Annonce programmée' : 'Brouillon enregistré');
        },
        error: (e) => this.erreurModale.set(messageErreur(e)),
      });
  }

  envoyer(a: AnnonceDto): void {
    this.erreur.set(null);
    this.api.envoyerAnnonce(a.id).subscribe({
      next: (x) => {
        this.liste.update((l) => l.map((y) => (y.id === x.id ? x : y)));
        this.toasts.succes(`Annonce envoyée à ${x.destinataires} familles`);
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  supprimer(a: AnnonceDto): void {
    this.erreur.set(null);
    this.api.supprimerAnnonce(a.id).subscribe({
      next: () => {
        this.liste.update((l) => l.filter((y) => y.id !== a.id));
        this.toasts.succes('Annonce supprimée');
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
}
