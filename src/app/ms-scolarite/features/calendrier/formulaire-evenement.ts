import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Bandeau, PageHeader } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { retourArriere } from '@shared/utils/retour';
import { CalendrierApi } from '../../data-access/api/calendrier-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { Referentiel } from '../../data-access/stores/referentiel';
import { CYCLES, CycleCode } from '../../util-modeles/cycles';
import { CalendrierDto, EvenementDto } from '../../util-modeles/dto';
import { TYPES_EVENEMENT } from '../../util-modeles/libelles';
import { TypeEvenement } from '../../util-modeles/modeles';

type Formulaire = Omit<EvenementDto, 'id' | 'classes' | 'auto' | 'peutGerer'> & { id?: string };

/** Ajout et modification d'un événement du calendrier (SFD § 5.15). */
@Component({
  selector: 'kb-formulaire-evenement',
  imports: [FormsModule, Bandeau, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (formulaire(); as f) {
      <kb-page-header [titre]="f.id ? 'Modifier l\\'événement' : 'Ajouter un événement'">
        <button type="button" class="btn" (click)="retour()">Retour</button>
      </kb-page-header>
      <div class="page etroite">
        <section class="card">
          <label class="ch"
            >Titre<input
              class="inp"
              name="titre"
              [ngModel]="f.titre"
              (ngModelChange)="maj({ titre: $event })"
          /></label>
          <label class="ch"
            >Type
            <select
              class="inp"
              name="type"
              [ngModel]="f.type"
              (ngModelChange)="maj({ type: $event })"
            >
              @for (t of listeTypes; track t) {
                <option [value]="t">{{ types[t].libelle }}</option>
              }
            </select>
          </label>
          <label
            ><input
              type="checkbox"
              name="journee"
              [ngModel]="f.journee"
              (ngModelChange)="changerJournee($event)"
            />
            Toute la journée</label
          >
          <label class="ch" style="margin-top:10px"
            >Début<input
              class="inp"
              [type]="f.journee ? 'date' : 'datetime-local'"
              name="debut"
              [ngModel]="f.debut"
              (ngModelChange)="maj({ debut: $event })"
          /></label>
          <label class="ch"
            >Fin (facultatif)<input
              class="inp"
              [type]="f.journee ? 'date' : 'datetime-local'"
              name="fin"
              [ngModel]="f.fin ?? ''"
              (ngModelChange)="maj({ fin: $event || undefined })"
          /></label>
          <div class="ch">
            Cycles concernés
            <span class="cases">
              @for (c of cyclesFormulaire(); track c.code) {
                <label
                  ><input
                    type="checkbox"
                    [checked]="f.cycles.includes(c.code)"
                    (change)="basculerCycle(c.code)"
                  />
                  {{ c.libelle }}</label
                >
              }
            </span>
          </div>
          <div class="ch">
            Limiter à certaines classes (facultatif)
            <span class="cases">
              @for (c of classesFormulaire(); track c.id) {
                <label
                  ><input
                    type="checkbox"
                    [checked]="f.classeIds.includes(c.id)"
                    (change)="basculerClasse(c.id)"
                  />
                  {{ c.nom }}</label
                >
              } @empty {
                <span class="k">Cochez d'abord un cycle.</span>
              }
            </span>
          </div>
          <label
            ><input
              type="checkbox"
              name="familles"
              [ngModel]="f.visibleFamilles"
              (ngModelChange)="maj({ visibleFamilles: $event })"
            />
            Visible des familles</label
          >
          <label class="ch" style="margin-top:10px"
            >Rappel aux familles
            <select
              class="inp"
              name="rappel"
              [ngModel]="f.rappel"
              (ngModelChange)="maj({ rappel: $event })"
            >
              <option value="aucun">Aucun</option>
              <option value="j-1">La veille</option>
              <option value="j-2">2 jours avant</option>
              <option value="j-7">7 jours avant</option>
            </select>
          </label>
          @if (erreurForm()) {
            <kb-bandeau ton="danger">{{ erreurForm() }}</kb-bandeau>
          }
        </section>
        <div class="actions-form">
          <button type="button" class="btn" (click)="retour()">Annuler</button
          ><button type="button" class="btn p" (click)="enregistrer()">Enregistrer</button>
        </div>
      </div>
    } @else if (erreurForm()) {
      <div class="page">
        <kb-bandeau ton="danger">{{ erreurForm() }}</kb-bandeau>
      </div>
    }
  `,
})
export class FormulaireEvenement {
  /** Absent pour un nouvel événement. */
  readonly id = input<string>();
  private readonly api = inject(CalendrierApi);
  private readonly ref = inject(Referentiel);
  private readonly toasts = inject(Toasts);
  readonly espace = espaceDeRoute();
  private readonly revenir = retourArriere();
  readonly retour = () => this.revenir(['/', this.espace(), 'calendrier']);
  readonly d = signal<CalendrierDto | null>(null);
  readonly formulaire = signal<Formulaire | null>(null);
  readonly erreurForm = signal<string | null>(null);
  readonly types = TYPES_EVENEMENT;
  readonly listeTypes = Object.keys(TYPES_EVENEMENT) as TypeEvenement[];
  readonly cyclesFormulaire = computed(() =>
    CYCLES.filter((c) => this.d()?.cyclesGerables.includes(c.code)),
  );

  /** Classes des cycles cochés. */
  readonly classesFormulaire = computed(() => {
    const cycles = this.formulaire()?.cycles ?? [];
    return this.ref.classes().filter((c) => cycles.includes(c.cycle));
  });

  constructor() {
    effect(() => {
      const espace = this.espace();
      const id = this.id();
      const auj = this.ref.aujourdhui();
      if (!auj) return;
      untracked(() =>
        this.api.charger(espace).subscribe({
          next: (d) => {
            this.d.set(d);
            this.initialiser(d, id, auj);
          },
          error: (e) => this.erreurForm.set(messageErreur(e)),
        }),
      );
    });
  }

  private initialiser(d: CalendrierDto, id: string | undefined, auj: string): void {
    if (!id) {
      const g = d.cyclesGerables;
      this.formulaire.set({
        titre: '',
        type: 'reunion',
        debut: auj,
        journee: true,
        cycles: g.length === 1 ? [...g] : [],
        classeIds: [],
        visibleFamilles: true,
        rappel: 'j-1',
      });
      return;
    }
    const e = d.evenements.find((x) => x.id === id);
    if (!e || !e.peutGerer) {
      this.erreurForm.set('Cet événement est introuvable ou ne peut pas être modifié.');
      return;
    }
    this.formulaire.set({
      id: e.id,
      titre: e.titre,
      type: e.type,
      debut: e.journee ? e.debut.slice(0, 10) : e.debut,
      fin: e.fin,
      journee: e.journee,
      cycles: [...e.cycles],
      classeIds: [...e.classeIds],
      visibleFamilles: e.visibleFamilles,
      rappel: e.rappel,
    });
  }

  maj(patch: Partial<NonNullable<ReturnType<typeof this.formulaire>>>): void {
    this.formulaire.update((f) => (f ? { ...f, ...patch } : f));
  }
  changerJournee(j: boolean): void {
    this.formulaire.update((f) =>
      f
        ? {
            ...f,
            journee: j,
            debut: j ? f.debut.slice(0, 10) : `${f.debut.slice(0, 10)}T08:00`,
            fin: undefined,
          }
        : f,
    );
  }
  basculerCycle(c: CycleCode): void {
    this.formulaire.update((f) => {
      if (!f) return f;
      const cycles = f.cycles.includes(c) ? f.cycles.filter((x) => x !== c) : [...f.cycles, c];
      const classes = this.ref.classes();
      return { ...f, cycles, classeIds: f.classeIds.filter((id) => cycles.includes(classes.find((x) => x.id === id)!.cycle)) };
    });
  }
  basculerClasse(id: string): void {
    this.formulaire.update((f) => (f ? { ...f, classeIds: f.classeIds.includes(id) ? f.classeIds.filter((x) => x !== id) : [...f.classeIds, id] } : f));
  }
  enregistrer(): void {
    const f = this.formulaire();
    if (!f) return;
    const { id, ...corps } = f;
    const obs = id ? this.api.modifier(id, corps) : this.api.creer(corps);
    obs.subscribe({
      next: () => {
        this.toasts.succes(id ? 'Événement modifié' : 'Événement ajouté');
        this.retour();
      },
      error: (e) => this.erreurForm.set(messageErreur(e)),
    });
  }
}
