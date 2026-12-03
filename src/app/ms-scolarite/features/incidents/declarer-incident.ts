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
import { ElevesApi } from '../../data-access/api/eleves-api';
import { IncidentsApi } from '../../data-access/api/incidents-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { EleveListeDto } from '../../util-modeles/dto';
import { TYPES_INCIDENT } from '../../util-modeles/libelles';

/** Déclaration d'un incident (SFD § 5.12). */
@Component({
  selector: 'kb-declarer-incident',
  imports: [FormsModule, Bandeau, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    textarea.inp {
      min-height: 110px;
    }
  `,
  template: `
    <kb-page-header [titre]="'Déclarer un incident'">
      <button type="button" class="btn" (click)="retour()">Retour</button>
    </kb-page-header>
    <div class="page etroite">
      <section class="card">
        <label class="ch"
          >Élève
          <input
            class="inp"
            type="search"
            placeholder="Nom, prénom ou matricule"
            [ngModel]="recherche()"
            (ngModelChange)="recherche.set($event); choisi.set(null)"
          />
        </label>
        @if (choisi(); as c) {
          <p class="k">
            Élève choisi : <strong>{{ c.prenom }} {{ c.nom }}</strong> · {{ c.classeNom }}
          </p>
        } @else if (suggestions().length) {
          <div class="res">
            @for (e of suggestions(); track e.id) {
              <button type="button" (click)="choisi.set(e)">
                {{ e.prenom }} {{ e.nom }} · {{ e.classeNom }}
              </button>
            }
          </div>
        }
        <label class="ch"
          >Type<select class="inp" [ngModel]="type()" (ngModelChange)="type.set($event)">
            <option value="">— Choisir —</option>
            @for (t of types; track t) {
              <option [value]="t">{{ t }}</option>
            }
          </select></label
        >
        <label class="ch"
          >Lieu<input class="inp" [ngModel]="lieu()" (ngModelChange)="lieu.set($event)"
        /></label>
        <label class="ch"
          >Description<textarea
            class="inp"
            [ngModel]="description()"
            (ngModelChange)="description.set($event)"
          ></textarea>
        </label>
        <label class="ch"
          >Soins donnés<input class="inp" [ngModel]="soins()" (ngModelChange)="soins.set($event)"
        /></label>
        <label
          ><input type="checkbox" [ngModel]="signature()" (ngModelChange)="signature.set($event)" />
          Demander la signature de la famille</label
        >
        @if (erreur()) {
          <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau>
        }
      </section>
      <div class="actions-form">
        <button type="button" class="btn" (click)="retour()">Annuler</button
        ><button type="button" class="btn p" (click)="declarer()">Enregistrer</button>
      </div>
    </div>
  `,
})
export class DeclarerIncident {
  private readonly api = inject(IncidentsApi);
  private readonly elevesApi = inject(ElevesApi);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);
  readonly espace = espaceDeRoute();
  private readonly revenir = retourArriere();
  readonly retour = () => this.revenir(['/', this.espace(), 'incidents']);
  readonly erreur = signal<string | null>(null);
  readonly eleves = signal<EleveListeDto[]>([]);
  readonly recherche = signal('');
  readonly choisi = signal<EleveListeDto | null>(null);
  readonly type = signal('');
  readonly lieu = signal('');
  readonly description = signal('');
  readonly soins = signal('');
  readonly signature = signal(false);
  readonly types = TYPES_INCIDENT;
  readonly suggestions = computed(() => {
    const q = this.recherche().trim().toLowerCase();
    if (q.length < 2) return [];
    return this.eleves()
      .filter((e) => `${e.prenom} ${e.nom} ${e.matricule}`.toLowerCase().includes(q))
      .slice(0, 8);
  });

  constructor() {
    effect(() => {
      const e = this.espace();
      untracked(() => this.elevesApi.liste(e).subscribe((l) => this.eleves.set(l)));
    });
  }

  declarer(): void {
    this.api
      .declarer({
        eleveId: this.choisi()?.id ?? '',
        type: this.type(),
        lieu: this.lieu(),
        description: this.description(),
        soins: this.soins(),
        signatureDemandee: this.signature(),
      })
      .subscribe({
        next: (i) => {
          this.toasts.succes('Incident enregistré : pensez à prévenir la famille');
          void this.router.navigate(['/', this.espace(), 'incidents', i.id], { replaceUrl: true });
        },
        error: (e) => this.erreur.set(messageErreur(e)),
      });
  }
}
