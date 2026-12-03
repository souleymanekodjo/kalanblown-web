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
import { forkJoin } from 'rxjs';
import { Bandeau, PageHeader } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { retourArriere } from '@shared/utils/retour';
import { EquipeApi } from '../../data-access/api/equipe-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { DOMAINES, Domaine, NiveauDroit, PERMISSIONS, Permission } from '../../util-modeles/acces';
import { CYCLES, CycleCode, libelleCycle } from '../../util-modeles/cycles';
import { FicheMembreDto, FonctionDto } from '../../util-modeles/dto';

/** Modification de la fonction, des cycles et des ajustements de droits d'un membre (SFD § 4.3). */
@Component({
  selector: 'kb-droits-membre',
  imports: [FormsModule, Bandeau, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .mat {
      overflow-x: auto;
    }
    table {
      border-collapse: collapse;
      width: 100%;
    }
    th,
    td {
      padding: 8px 10px;
      border-bottom: 1px solid var(--kb-separateur);
      text-align: left;
      font-size: 13px;
    }
    th {
      font-size: 12px;
      color: var(--kb-texte-3);
    }
    th:first-child,
    td:first-child {
      position: sticky;
      left: 0;
      background: var(--kb-surface);
    }
    .aj {
      background: var(--kb-alerte-doux);
    }
    select:not(.inp) {
      font: inherit;
      font-size: 13px;
      border: 1px solid var(--kb-bord);
      border-radius: 8px;
      padding: 5px 4px;
      background: var(--kb-surface);
      color: var(--kb-texte);
    }
  `,
  template: `
    @if (edition(); as e) {
      <kb-page-header
        [titre]="'Modifier les droits'"
        [sousTitre]="f()!.membre.prenom + ' ' + f()!.membre.nom"
      >
        <button type="button" class="btn" (click)="retour()">Retour</button>
      </kb-page-header>
      <div class="page etroite">
        <section class="card">
          <label class="ch"
            >Fonction
            <select
              class="inp"
              name="fonction"
              [ngModel]="e.fonctionId"
              (ngModelChange)="changerFonction($event)"
            >
              @for (x of fonctions(); track x.id) {
                <option [value]="x.id">{{ x.libelle }}</option>
              }
            </select>
          </label>
          @if (fonctionEdition()?.type === 'cycle') {
            <div class="ch">
              Cycles accessibles
              <span class="cases">
                @for (c of cycles; track c.code) {
                  <label
                    ><input
                      type="checkbox"
                      [checked]="e.perimetre.includes(c.code)"
                      (change)="basculerCycle(c.code)"
                    />
                    {{ c.libelle }}</label
                  >
                }
              </span>
            </div>
          }
          <p class="k">
            Une valeur différente de la fonction devient un ajustement (surligné), tracé dans le
            journal d'audit.
          </p>
          <div class="mat">
            <table>
              <thead>
                <tr>
                  <th>Domaine</th>
                  @for (c of cyclesEdition(); track c) {
                    <th>{{ cyc(c) }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (d of domaines; track d.code) {
                  <tr>
                    <td>{{ d.libelle }}</td>
                    @for (c of cyclesEdition(); track c) {
                      <td [class.aj]="e.droits[d.code][c] !== defaut(d.code)">
                        <select
                          [attr.aria-label]="d.libelle + ' · ' + cyc(c)"
                          [ngModel]="e.droits[d.code][c]"
                          (ngModelChange)="changerDroit(d.code, c, $event)"
                        >
                          <option value="aucun">Aucun</option>
                          <option value="consulter">Consulter</option>
                          <option value="gerer">Gérer</option>
                        </select>
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <h3 class="h" style="margin-top:16px">Permissions détaillées</h3>
          <div class="cases">
            @for (p of permissions; track p.code) {
              <label
                ><input
                  type="checkbox"
                  [checked]="e.permissions.includes(p.code)"
                  (change)="basculerPermission(p.code)"
                />
                {{ p.libelle }}</label
              >
            }
          </div>
          @if (erreur()) {
            <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau>
          }
        </section>
        <div class="actions-form">
          <button type="button" class="btn" (click)="retour()">Annuler</button
          ><button type="button" class="btn" (click)="revenirDefaut()">
            Revenir aux droits de la fonction</button
          ><button type="button" class="btn p" (click)="enregistrer()">Enregistrer</button>
        </div>
      </div>
    } @else if (erreur()) {
      <div class="page">
        <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau>
      </div>
    }
  `,
})
export class DroitsMembre {
  readonly id = input.required<string>();
  private readonly api = inject(EquipeApi);
  private readonly toasts = inject(Toasts);
  readonly espace = espaceDeRoute();
  private readonly revenir = retourArriere();
  readonly retour = () => this.revenir(['/', this.espace(), 'equipe', 'membres', this.id()]);
  readonly f = signal<FicheMembreDto | null>(null);
  readonly fonctions = signal<FonctionDto[]>([]);
  readonly erreur = signal<string | null>(null);
  readonly edition = signal<{
    fonctionId: string;
    perimetre: CycleCode[];
    droits: Record<string, Record<string, NiveauDroit>>;
    permissions: Permission[];
  } | null>(null);
  readonly cycles = CYCLES;
  readonly domaines = DOMAINES;
  readonly permissions = PERMISSIONS;
  readonly cyc = libelleCycle;
  readonly fonctionEdition = computed(() =>
    this.fonctions().find((x) => x.id === this.edition()?.fonctionId),
  );
  readonly cyclesEdition = computed<CycleCode[]>(() => {
    const e = this.edition();
    const fn = this.fonctionEdition();
    if (!e || !fn) return [];
    return fn.type === 'globale'
      ? CYCLES.map((c) => c.code)
      : CYCLES.map((c) => c.code).filter((c) => e.perimetre.includes(c));
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() =>
        forkJoin([this.api.fiche(id), this.api.fonctions()]).subscribe({
          next: ([fiche, fonctions]) => {
            this.f.set(fiche);
            this.fonctions.set(fonctions);
            if (!fiche.peutModifier)
              this.erreur.set('Vous ne pouvez pas modifier les droits de ce membre.');
            else
              this.construire(
                fiche.fonction.id,
                fiche.membre.typeFonction === 'cycle' ? [...fiche.cycles] : [],
                fiche.matrice,
              );
          },
          error: (e) => this.erreur.set(messageErreur(e)),
        }),
      );
    });
  }

  defaut(domaine: string): NiveauDroit {
    return (this.fonctionEdition()?.droits[domaine] ?? 'aucun') as NiveauDroit;
  }

  // ---- Édition des droits
  private construire(
    fonctionId: string,
    perimetre: CycleCode[],
    ajust: FicheMembreDto['matrice'] | null,
  ): void {
    const fn = this.fonctions().find((x) => x.id === fonctionId);
    const droits: Record<string, Record<string, NiveauDroit>> = {};
    for (const d of DOMAINES) {
      droits[d.code] = {};
      for (const c of CYCLES) {
        const ligne = ajust
          ?.find((l) => l.domaine === d.code)
          ?.cycles.find((x) => x.cycle === c.code);
        droits[d.code][c.code] = (
          ligne ? ligne.niveau : (fn?.droits[d.code] ?? 'aucun')
        ) as NiveauDroit;
      }
    }
    const f = this.f()!;
    this.edition.set({
      fonctionId,
      perimetre,
      droits,
      permissions: f.permissions.filter((p) => p.actif).map((p) => p.code as Permission),
    });
  }
  changerFonction(id: string): void {
    const e = this.edition();
    if (!e) return;
    const fn = this.fonctions().find((x) => x.id === id);
    this.construire(id, fn?.type === 'cycle' ? e.perimetre : [], null);
    const f = this.f()!;
    this.edition.update((x) =>
      x ? { ...x, permissions: (fn?.permissions ?? []) as Permission[] } : x,
    );
    void f;
  }
  revenirDefaut(): void {
    const e = this.edition();
    if (e) this.changerFonction(e.fonctionId);
  }
  basculerCycle(c: CycleCode): void {
    this.edition.update((e) =>
      e
        ? {
            ...e,
            perimetre: e.perimetre.includes(c)
              ? e.perimetre.filter((x) => x !== c)
              : [...e.perimetre, c],
          }
        : e,
    );
  }
  changerDroit(domaine: Domaine, cycle: CycleCode, niveau: NiveauDroit): void {
    this.edition.update((e) =>
      e
        ? { ...e, droits: { ...e.droits, [domaine]: { ...e.droits[domaine], [cycle]: niveau } } }
        : e,
    );
  }
  basculerPermission(p: Permission): void {
    this.edition.update((e) =>
      e
        ? {
            ...e,
            permissions: e.permissions.includes(p)
              ? e.permissions.filter((x) => x !== p)
              : [...e.permissions, p],
          }
        : e,
    );
  }
  enregistrer(): void {
    const e = this.edition();
    const fn = this.fonctionEdition();
    if (!e || !fn) return;
    const ajustements: { cycle: CycleCode; domaine: Domaine; niveau: NiveauDroit }[] = [];
    for (const c of this.cyclesEdition())
      for (const d of DOMAINES)
        if (e.droits[d.code][c] !== fn.droits[d.code])
          ajustements.push({ cycle: c, domaine: d.code, niveau: e.droits[d.code][c] });
    const base = new Set(fn.permissions);
    this.api
      .modifier(this.id(), {
        fonctionId: e.fonctionId,
        perimetre: fn.type === 'cycle' ? e.perimetre : [],
        ajustements,
        permissionsAjoutees: e.permissions.filter((p) => !base.has(p)),
        permissionsRetirees: [...base].filter(
          (p) => !e.permissions.includes(p as Permission),
        ) as Permission[],
      })
      .subscribe({
        next: (x) => {
          this.f.set(x);
          this.toasts.succes('Droits enregistrés');
          this.retour();
        },
        error: (err) => this.erreur.set(messageErreur(err)),
      });
  }
}
