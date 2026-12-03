import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Bandeau, PageHeader } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { retourArriere } from '@shared/utils/retour';
import { CommunicationApi } from '../../data-access/api/communication-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { CiblesAnnonceDto } from '../../util-modeles/dto';

type TypeCible = 'etablissement' | 'cycle' | 'niveau' | 'classe';

/** Rédaction d'une annonce aux familles (SFD § 5.14). */
@Component({
  selector: 'kb-nouvelle-annonce',
  imports: [FormsModule, Bandeau, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    textarea.inp {
      min-height: 140px;
    }
    .cases {
      max-height: 180px;
      overflow: auto;
    }
  `,
  template: `
    <kb-page-header [titre]="'Nouvelle annonce'">
      <button type="button" class="btn" (click)="retour()">Retour</button>
    </kb-page-header>
    <div class="page etroite">
      <section class="card">
        <label class="ch"
          >Titre<input
            class="inp"
            name="titre"
            [ngModel]="titre()"
            (ngModelChange)="titre.set($event)"
        /></label>
        <label class="ch"
          >Texte<textarea
            class="inp"
            name="texte"
            [ngModel]="texte()"
            (ngModelChange)="texte.set($event)"
          ></textarea>
        </label>
        <label class="ch"
          >Public
          <select class="inp" name="type" [ngModel]="type()" (ngModelChange)="changerType($event)">
            @if (cibles()?.etablissementPossible) {
              <option value="etablissement">Tous les parents de l'établissement</option>
            }
            @if (cibles()?.cycles?.length) {
              <option value="cycle">Un ou plusieurs cycles</option>
              <option value="niveau">Un ou plusieurs niveaux</option>
            }
            <option value="classe">Une ou plusieurs classes</option>
          </select>
        </label>
        @if (type() !== 'etablissement') {
          <div class="cases" role="group" aria-label="Public ciblé">
            @for (o of options(); track o.id) {
              <label
                ><input
                  type="checkbox"
                  [checked]="ids().includes(o.id)"
                  (change)="basculer(o.id)"
                />
                {{ o.libelle }}</label
              >
            }
          </div>
        }
        <label class="ch"
          >Réponse demandée à la famille (facultatif)
          <select
            class="inp"
            name="action"
            [ngModel]="actionType()"
            (ngModelChange)="actionType.set($event)"
          >
            <option value="">Aucune</option>
            <option value="autorisation">Autorisation à signer</option>
            <option value="coupon">Coupon-réponse</option>
            <option value="confirmation">Confirmation de présence</option>
          </select>
        </label>
        @if (actionType()) {
          <label class="ch"
            >Libellé de la demande<input
              class="inp"
              name="actionLib"
              [ngModel]="actionLibelle()"
              (ngModelChange)="actionLibelle.set($event)"
          /></label>
          <label class="ch"
            >Réponse attendue avant le<input
              class="inp"
              type="date"
              name="actionEch"
              [ngModel]="actionEcheance()"
              (ngModelChange)="actionEcheance.set($event)"
          /></label>
        }
        <label class="ch"
          >Envoi
          <select class="inp" name="mode" [ngModel]="mode()" (ngModelChange)="mode.set($event)">
            <option value="envoyer">Envoyer maintenant</option>
            <option value="programmer">Programmer l'envoi</option>
            <option value="brouillon">Enregistrer en brouillon</option>
          </select>
        </label>
        @if (mode() === 'programmer') {
          <label class="ch"
            >Date et heure d'envoi<input
              class="inp"
              type="datetime-local"
              name="prog"
              [ngModel]="programmee()"
              (ngModelChange)="programmee.set($event)"
          /></label>
        }
        @if (erreur()) {
          <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau>
        }
      </section>
      <div class="actions-form">
        <button type="button" class="btn" (click)="retour()">Annuler</button
        ><button type="button" class="btn p" (click)="creer()">
          {{
            mode() === 'envoyer'
              ? 'Envoyer'
              : mode() === 'programmer'
                ? 'Programmer'
                : 'Enregistrer'
          }}
        </button>
      </div>
    </div>
  `,
})
export class NouvelleAnnonce {
  private readonly api = inject(CommunicationApi);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);
  readonly espace = espaceDeRoute();
  private readonly revenir = retourArriere();
  readonly retour = () => this.revenir(['/', this.espace(), 'communication', 'annonces']);
  readonly cibles = signal<CiblesAnnonceDto | null>(null);
  readonly titre = signal('');
  readonly texte = signal('');
  readonly type = signal<TypeCible>('classe');
  readonly ids = signal<string[]>([]);
  readonly actionType = signal('');
  readonly actionLibelle = signal('');
  readonly actionEcheance = signal('');
  readonly mode = signal<'envoyer' | 'programmer' | 'brouillon'>('envoyer');
  readonly programmee = signal('');
  readonly erreur = signal<string | null>(null);
  readonly options = computed(() => {
    const c = this.cibles();
    if (!c) return [];
    if (this.type() === 'cycle')
      return c.cycles.map((x) => ({ id: x.code as string, libelle: x.libelle }));
    if (this.type() === 'niveau') return c.niveaux.map((x) => ({ id: x.id, libelle: x.libelle }));
    return c.classes.map((x) => ({ id: x.id, libelle: x.libelle }));
  });

  constructor() {
    effect(() => {
      const e = this.espace();
      untracked(() =>
        this.api.cibles(e).subscribe((c) => {
          this.cibles.set(c);
          this.type.set(
            c.etablissementPossible ? 'etablissement' : c.cycles.length ? 'cycle' : 'classe',
          );
        }),
      );
    });
  }

  changerType(t: TypeCible): void {
    this.type.set(t);
    this.ids.set([]);
  }
  basculer(id: string): void {
    this.ids.update((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  }

  creer(): void {
    this.erreur.set(null);
    this.api
      .creerAnnonce({
        titre: this.titre(),
        contenu: this.texte(),
        cible: { type: this.type(), ids: this.type() === 'etablissement' ? [] : this.ids() },
        mode: this.mode(),
        programmeeLe:
          this.mode() === 'programmer'
            ? this.programmee().replace(' ', 'T').slice(0, 16)
            : undefined,
        action: this.actionType()
          ? {
              type: this.actionType() as 'autorisation' | 'coupon' | 'confirmation',
              libelle: this.actionLibelle(),
              echeance: this.actionEcheance() || undefined,
            }
          : undefined,
      })
      .subscribe({
        next: (a) => {
          this.toasts.succes(
            a.statut === 'envoyee'
              ? `Annonce envoyée à ${a.destinataires} familles`
              : a.statut === 'programmee'
                ? 'Annonce programmée'
                : 'Brouillon enregistré',
          );
          void this.router.navigate(['/', this.espace(), 'communication', 'annonces'], {
            replaceUrl: true,
          });
        },
        error: (e) => this.erreur.set(messageErreur(e)),
      });
  }
}
