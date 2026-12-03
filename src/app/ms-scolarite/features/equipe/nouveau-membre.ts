import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Bandeau, PageHeader } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { retourArriere } from '@shared/utils/retour';
import { EquipeApi } from '../../data-access/api/equipe-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { CYCLES, CycleCode } from '../../util-modeles/cycles';
import { FonctionDto } from '../../util-modeles/dto';

/** Ajout d'un membre de l'équipe avec invitation par SMS (SFD § 5.17). */
@Component({
  selector: 'kb-nouveau-membre',
  imports: [FormsModule, Bandeau, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <kb-page-header [titre]="'Ajouter un membre'">
      <button type="button" class="btn" (click)="retour()">Retour</button>
    </kb-page-header>
    <div class="page etroite">
      <section class="card">
        <p class="k" style="margin-top:0">Il recevra un code de connexion par SMS.</p>
        <label class="ch"
          >Prénom<input
            class="inp"
            name="prenom"
            [ngModel]="prenom()"
            (ngModelChange)="prenom.set($event)"
        /></label>
        <label class="ch"
          >Nom<input class="inp" name="nom" [ngModel]="nom()" (ngModelChange)="nom.set($event)"
        /></label>
        <label class="ch"
          >Téléphone<input
            class="inp"
            type="tel"
            name="tel"
            placeholder="+223 70 00 00 00"
            [ngModel]="tel()"
            (ngModelChange)="tel.set($event)"
        /></label>
        <label class="ch"
          >Fonction principale
          <select
            class="inp"
            name="fonction"
            [ngModel]="fonctionId()"
            (ngModelChange)="fonctionId.set($event)"
          >
            @for (f of fonctions(); track f.id) {
              <option [value]="f.id">
                {{ f.libelle }}{{ f.type === 'globale' ? ' · fonction globale' : '' }}
              </option>
            }
          </select>
        </label>
        @if (fonctionCourante()?.type === 'cycle') {
          <div class="ch">
            Cycles accessibles
            <span class="cases">
              @for (c of cycles; track c.code) {
                <label
                  ><input
                    type="checkbox"
                    [checked]="perimetre().includes(c.code)"
                    (change)="basculer(c.code)"
                  />
                  {{ c.libelle }}</label
                >
              }
            </span>
          </div>
        } @else {
          <p class="k">Une fonction globale couvre tous les cycles de l'établissement.</p>
        }
        <label
          ><input
            type="checkbox"
            name="inviter"
            [ngModel]="inviter()"
            (ngModelChange)="inviter.set($event)"
          />
          Envoyer l'invitation par SMS</label
        >
        @if (erreur()) {
          <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau>
        }
      </section>
      <div class="actions-form">
        <button type="button" class="btn" (click)="retour()">Annuler</button
        ><button type="button" class="btn p" (click)="ajouter()">Ajouter et inviter</button>
      </div>
    </div>
  `,
})
export class NouveauMembre {
  private readonly api = inject(EquipeApi);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);
  readonly espace = espaceDeRoute();
  private readonly revenir = retourArriere();
  readonly retour = () => this.revenir(['/', this.espace(), 'equipe']);
  readonly fonctions = signal<FonctionDto[]>([]);
  readonly prenom = signal('');
  readonly nom = signal('');
  readonly tel = signal('+223 ');
  readonly fonctionId = signal('fn-enseignant');
  readonly perimetre = signal<CycleCode[]>([]);
  readonly inviter = signal(true);
  readonly erreur = signal<string | null>(null);
  readonly cycles = CYCLES;
  readonly fonctionCourante = computed(() =>
    this.fonctions().find((f) => f.id === this.fonctionId()),
  );

  constructor() {
    this.api
      .fonctions()
      .subscribe({
        next: (f) => this.fonctions.set(f),
        error: (e) => this.erreur.set(messageErreur(e)),
      });
  }

  basculer(c: CycleCode): void {
    this.perimetre.update((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]));
  }
  ajouter(): void {
    this.api
      .ajouter({
        prenom: this.prenom(),
        nom: this.nom(),
        telephone: this.tel(),
        fonctionId: this.fonctionId(),
        perimetre: this.perimetre(),
        inviter: this.inviter(),
      })
      .subscribe({
        next: (m) => {
          this.toasts.succes(
            `${m.prenom} ${m.nom} ajouté${this.inviter() ? ' : invitation envoyée par SMS' : ''}`,
          );
          void this.router.navigate(['/', this.espace(), 'equipe'], { replaceUrl: true });
        },
        error: (e) => this.erreur.set(messageErreur(e)),
      });
  }
}
