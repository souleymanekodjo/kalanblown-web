import { CdkMenu, CdkMenuItem, CdkMenuItemCheckbox, CdkMenuTrigger } from '@angular/cdk/menu';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  TemplateRef,
  computed,
  contentChildren,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { exporterCsv, exporterExcel } from '../export/export';
import { contientTexte, normaliser } from '../utils/format';
import { Icone } from './icone';
import { Pagination } from './pagination';

export interface ColonneTable<T> {
  cle: string;
  titre: string;
  /** Rend la colonne triable. */
  tri?: (ligne: T) => string | number | null | undefined;
  /** Texte affiché si aucun gabarit [kbCellule] n'est fourni ; sert aussi à la recherche et à l'export. */
  texte?: (ligne: T) => string;
  /** Valeur exportée (par défaut : texte). */
  export?: (ligne: T) => unknown;
  align?: 'gauche' | 'droite';
  largeur?: string;
  /** Colonne masquée par défaut. */
  masquee?: boolean;
  /** Colonne toujours visible (absente du menu des colonnes). */
  fixe?: boolean;
  /** Exclue de l'export (ex. actions). */
  sansExport?: boolean;
}

export interface PastilleFiltre<T> {
  cle: string;
  libelle: string;
  test: (ligne: T) => boolean;
}

export interface FiltreListe<T> {
  cle: string;
  libelle: string;
  options: { valeur: string; libelle: string }[];
  test: (ligne: T, valeur: string) => boolean;
}

export interface ActionLigne {
  cle: string;
  libelle: string;
  danger?: boolean;
  masquee?: boolean;
}

export interface ActionGroupee {
  cle: string;
  libelle: string;
  icone?: string;
}

export interface ExportEffectue {
  format: 'csv' | 'xlsx';
  nbLignes: number;
}

/** Gabarit de cellule : <ng-template kbCellule="cle" let-ligne>…</ng-template>. */
@Directive({ selector: 'ng-template[kbCellule]' })
export class CelluleDef {
  readonly cle = input.required<string>({ alias: 'kbCellule' });
  readonly gabarit = inject<TemplateRef<{ $implicit: unknown }>>(TemplateRef);
}

interface EtatSauvegarde {
  q: string;
  pastille: string;
  filtres: Record<string, string>;
  tri: { cle: string; sens: 'asc' | 'desc' } | null;
  page: number;
  taille: number;
  masquees: string[];
}

/**
 * Tableau standard de toutes les listes (SFD § 5.1, EF-TAB-01 à 08) :
 * recherche, pastilles avec compteurs, filtres déroulants, choix des colonnes, tri, lignes de 54 px,
 * actions de ligne « … » (clavier), pagination, sélection multiple et actions groupées, export, état vide,
 * conservation de l'état au retour sur la liste.
 */
@Component({
  selector: 'kb-data-table',
  imports: [Icone, Pagination, NgTemplateOutlet, CdkMenuTrigger, CdkMenu, CdkMenuItem, CdkMenuItemCheckbox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .dt {
      background: var(--kb-surface);
      border: 1px solid var(--kb-bord);
      border-radius: var(--kb-rayon-carte);
      overflow: hidden;
    }
    .tool {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      padding: 12px 16px;
      border-bottom: 1px solid var(--kb-bord);
    }
    .rech {
      position: relative;
      width: 280px;
      max-width: 100%;
    }
    .rech input {
      width: 100%;
      height: 38px;
      padding: 0 12px 0 36px;
      border: 1px solid var(--kb-bord-fort);
      border-radius: 8px;
      background: var(--kb-surface);
      font-size: 14px;
    }
    .rech kb-icone {
      position: absolute;
      left: 11px;
      top: 11px;
      color: var(--kb-texte-3);
    }
    .pastilles {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .droite {
      margin-left: auto;
      display: flex;
      gap: 8px;
      align-items: center;
    }
    select.filtre {
      height: 38px;
      padding: 0 10px;
      border: 1px solid var(--kb-bord-fort);
      border-radius: 8px;
      background: var(--kb-surface);
      font-size: 13px;
      color: var(--kb-texte-2);
    }
    .groupe {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 16px;
      background: var(--kb-primaire-doux);
      border-bottom: 1px solid var(--kb-bord);
      font-size: 13px;
      color: var(--kb-primaire);
      font-weight: 600;
    }
    .scroll {
      position: relative;
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      font-size: 14px;
    }
    th {
      text-align: left;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: var(--kb-texte-3);
      padding: 0 14px;
      height: 42px;
      border-bottom: 1px solid var(--kb-bord);
      background: var(--kb-surface-2);
      white-space: nowrap;
    }
    th.d,
    td.d {
      text-align: right;
    }
    th button.tri {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      border: 0;
      background: transparent;
      padding: 0;
      font: inherit;
      letter-spacing: inherit;
      text-transform: inherit;
      color: inherit;
      cursor: pointer;
    }
    th button.tri:hover {
      color: var(--kb-texte);
    }
    td {
      padding: 0 14px;
      height: var(--kb-h-ligne);
      border-bottom: 1px solid var(--kb-separateur);
      vertical-align: middle;
    }
    td.d {
      font-variant-numeric: tabular-nums;
    }
    tbody tr:nth-child(even) td {
      background: var(--kb-surface-2);
    }
    tbody tr:hover td {
      background: var(--kb-survol-ligne);
    }
    tbody tr.sel td {
      background: var(--kb-primaire-doux);
    }
    tbody tr:last-child td {
      border-bottom: 0;
    }
    .cc {
      width: 44px;
    }
    .cc input {
      width: 16px;
      height: 16px;
      accent-color: var(--kb-primaire);
    }
    .vide {
      padding: 48px 16px;
      text-align: center;
      color: var(--kb-texte-3);
    }
    .vide strong {
      display: block;
      color: var(--kb-texte);
      font-size: 15px;
      margin-bottom: 4px;
    }
    @media (max-width: 720px) {
      .tool {
        padding: 10px;
      }
      .rech {
        width: 100%;
      }
      .pastilles {
        flex-wrap: nowrap;
        overflow-x: auto;
        max-width: 100%;
        padding-bottom: 2px;
      }
      select.filtre {
        flex: 1 1 140px;
        min-width: 0;
      }
      .droite {
        width: 100%;
        margin-left: 0;
        flex-wrap: wrap;
        justify-content: flex-end;
      }
      th,
      td {
        padding: 0 10px;
      }
    }
    .menu {
      min-width: 180px;
      padding: 6px;
      background: var(--kb-surface);
      border: 1px solid var(--kb-bord);
      border-radius: 10px;
      box-shadow: var(--kb-ombre);
      display: flex;
      flex-direction: column;
    }
    .menu button {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 36px;
      padding: 0 10px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      font-size: 14px;
      text-align: left;
      cursor: pointer;
      color: var(--kb-texte);
    }
    .menu button:hover,
    .menu button:focus-visible {
      background: var(--kb-fond);
    }
    .menu button.danger {
      color: var(--kb-danger);
    }
    .menu button .coche {
      width: 16px;
      display: inline-flex;
    }
  `,
  template: `
    <div class="dt">
      @if (avecBarre()) {
        <div class="tool" role="search">
          @if (rechercheActive()) {
            <div class="rech">
              <kb-icone nom="recherche" [taille]="16" />
              <input
                type="search"
                [placeholder]="placeholder()"
                [attr.aria-label]="placeholder()"
                [value]="q()"
                (input)="q.set($any($event.target).value); page.set(1); sauver()"
              />
            </div>
          }
          @if (pastilles().length) {
            <div class="pastilles" role="group" aria-label="Filtres rapides">
              <button type="button" class="chip" [attr.aria-pressed]="pastille() === ''" (click)="choisirPastille('')">
                Tous <b>{{ lignes().length }}</b>
              </button>
              @for (p of pastilles(); track p.cle) {
                <button type="button" class="chip" [attr.aria-pressed]="pastille() === p.cle" (click)="choisirPastille(p.cle)">
                  {{ p.libelle }} <b>{{ comptes()[p.cle] }}</b>
                </button>
              }
            </div>
          }
          @for (f of filtres(); track f.cle) {
            <select class="filtre" [attr.aria-label]="f.libelle" (change)="choisirFiltre(f.cle, $any($event.target).value)">
              <option value="" [selected]="!filtresActifs()[f.cle]">{{ f.libelle }} : tous</option>
              @for (o of f.options; track o.valeur) {
                <option [value]="o.valeur" [selected]="filtresActifs()[f.cle] === o.valeur">{{ o.libelle }}</option>
              }
            </select>
          }
          <div class="droite">
            <ng-content select="[kbBarre]" />
            @if (colonnesMasquables().length) {
              <button type="button" class="fp" [cdkMenuTriggerFor]="menuColonnes" aria-label="Choisir les colonnes">
                <kb-icone nom="colonnes" [taille]="16" />Colonnes
              </button>
            }
            @if (exportNom()) {
              <button type="button" class="fp" [cdkMenuTriggerFor]="menuExport" aria-label="Exporter">
                <kb-icone nom="telecharger" [taille]="16" />Exporter
              </button>
            }
          </div>
        </div>
      }
      @if (selection().size && actionsGroupees().length) {
        <div class="groupe" role="status">
          <span>{{ selection().size }} sélectionné(s)</span>
          @for (a of actionsGroupees(); track a.cle) {
            <button type="button" class="btn sm" (click)="declencherGroupee(a)">
              @if (a.icone) {
                <kb-icone [nom]="a.icone" [taille]="14" />
              }{{ a.libelle }}
            </button>
          }
          <button type="button" class="btn sm ghost" (click)="selection.set(emptySet)">Annuler</button>
        </div>
      }
      <div class="scroll">
        <table>
          <caption class="sr-only">
            {{ legende() }}
          </caption>
          <thead>
            <tr>
              @if (actionsGroupees().length) {
                <th class="cc" scope="col">
                  <input type="checkbox" aria-label="Tout sélectionner (page)" [checked]="toutePageCochee()" (change)="basculerPage($any($event.target).checked)" />
                </th>
              }
              @for (c of colonnesVisibles(); track c.cle) {
                <th
                  scope="col"
                  [class.d]="c.align === 'droite'"
                  [style.width]="c.largeur"
                  [attr.aria-sort]="c.tri ? (tri()?.cle === c.cle ? (tri()!.sens === 'asc' ? 'ascending' : 'descending') : 'none') : null"
                >
                  @if (c.tri) {
                    <button type="button" class="tri" (click)="trier(c.cle)">
                      {{ c.titre }}
                      @if (tri()?.cle === c.cle) {
                        <kb-icone [nom]="tri()!.sens === 'asc' ? 'tri-haut' : 'tri-bas'" [taille]="12" />
                      } @else {
                        <kb-icone nom="haut-bas" [taille]="12" />
                      }
                    </button>
                  } @else {
                    {{ c.titre }}
                  }
                </th>
              }
              @if (actionsLigne()) {
                <th scope="col" class="d" style="width: 56px"><span class="sr-only">Actions</span></th>
              }
            </tr>
          </thead>
          <tbody>
            @for (l of pageCourante(); track cle()(l)) {
              <tr [class.sel]="selection().has(cle()(l))">
                @if (actionsGroupees().length) {
                  <td class="cc">
                    <input type="checkbox" [attr.aria-label]="'Sélectionner la ligne'" [checked]="selection().has(cle()(l))" (change)="basculer(cle()(l))" />
                  </td>
                }
                @for (c of colonnesVisibles(); track c.cle) {
                  <td [class.d]="c.align === 'droite'">
                    @if (gabaritDe(c.cle); as g) {
                      <ng-container [ngTemplateOutlet]="g" [ngTemplateOutletContext]="{ $implicit: l }" />
                    } @else {
                      {{ c.texte ? c.texte(l) : '' }}
                    }
                  </td>
                }
                @if (actionsLigne(); as fnActions) {
                  <td class="d">
                    @if (visibles(fnActions(l)); as acts) {
                      @if (acts.length) {
                        <button
                          type="button"
                          class="ib sm"
                          aria-label="Actions de la ligne"
                          [cdkMenuTriggerFor]="menuLigne"
                          (cdkMenuOpened)="ligneMenu.set(l)"
                        >
                          <kb-icone nom="plus_h" [taille]="16" />
                        </button>
                      }
                    }
                  </td>
                }
              </tr>
            } @empty {
              <tr>
                <td [attr.colspan]="nbColonnesTotal()" style="height:auto;padding:0">
                  <div class="vide">
                    <strong>{{ lignes().length ? 'Aucun résultat' : videTitre() }}</strong>
                    {{ lignes().length ? 'Aucune ligne ne correspond à la recherche ou aux filtres.' : videTexte() }}
                    <div style="margin-top:12px">
                      @if (lignes().length) {
                        <button type="button" class="btn sm" (click)="reinitialiser()">Effacer les filtres</button>
                      } @else {
                        <ng-content select="[kbVide]" />
                      }
                    </div>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (pagination()) {
        <kb-pagination [total]="filtrees().length" [(page)]="page" [(taille)]="taille" (pageChange)="sauver()" (tailleChange)="sauver()" />
      }
    </div>

    <ng-template #menuColonnes>
      <div class="menu" cdkMenu aria-label="Colonnes affichées">
        @for (c of colonnesMasquables(); track c.cle) {
          <button type="button" cdkMenuItemCheckbox [cdkMenuItemChecked]="!masquees().has(c.cle)" (cdkMenuItemTriggered)="basculerColonne(c.cle)">
            <span class="coche">
              @if (!masquees().has(c.cle)) {
                <kb-icone nom="valider" [taille]="14" />
              }
            </span>
            {{ c.titre }}
          </button>
        }
      </div>
    </ng-template>

    <ng-template #menuExport>
      <div class="menu" cdkMenu aria-label="Format d'export">
        <button type="button" cdkMenuItem (cdkMenuItemTriggered)="exporter('csv')">Export CSV</button>
        <button type="button" cdkMenuItem (cdkMenuItemTriggered)="exporter('xlsx')">Export Excel</button>
      </div>
    </ng-template>

    <ng-template #menuLigne>
      <div class="menu" cdkMenu aria-label="Actions de la ligne">
        @if (ligneMenu(); as l) {
          @for (a of visibles(actionsLigne()!(l)); track a.cle) {
            <button type="button" cdkMenuItem [class.danger]="a.danger" (cdkMenuItemTriggered)="actionChoisie.emit({ action: a.cle, ligne: l })">
              {{ a.libelle }}
            </button>
          }
        }
      </div>
    </ng-template>
  `,
})
export class DataTable<T extends object> {
  readonly lignes = input.required<readonly T[]>();
  readonly colonnes = input.required<readonly ColonneTable<T>[]>();
  readonly cle = input.required<(ligne: T) => string>();
  readonly legende = input('Liste');
  readonly placeholder = input('Rechercher…');
  readonly rechercheActive = input(true);
  /** Texte indexé pour la recherche plein texte ; par défaut : colonnes à texte. */
  readonly texteRecherche = input<((ligne: T) => string) | null>(null);
  readonly pastilles = input<readonly PastilleFiltre<T>[]>([]);
  readonly filtres = input<readonly FiltreListe<T>[]>([]);
  readonly actionsLigne = input<((ligne: T) => ActionLigne[]) | null>(null);
  readonly actionsGroupees = input<readonly ActionGroupee[]>([]);
  readonly exportNom = input<string | null>(null);
  readonly pagination = input(true);
  readonly tailleInitiale = input(25);
  readonly triInitial = input<{ cle: string; sens: 'asc' | 'desc' } | null>(null);
  readonly videTitre = input('Aucune donnée');
  readonly videTexte = input('');
  /** Clé de sauvegarde de l'état (sessionStorage) : EF-TAB-06. */
  readonly etatCle = input<string | null>(null);
  readonly avecBarre = input(true);

  readonly actionChoisie = output<{ action: string; ligne: T }>();
  readonly groupee = output<{ action: string; lignes: T[] }>();
  readonly exporte = output<ExportEffectue>();

  protected readonly emptySet = new Set<string>();
  protected readonly q = signal('');
  protected readonly pastille = signal('');
  protected readonly filtresActifs = signal<Record<string, string>>({});
  protected readonly tri = signal<{ cle: string; sens: 'asc' | 'desc' } | null>(null);
  protected readonly page = signal(1);
  protected readonly taille = signal(25);
  protected readonly masquees = signal<Set<string>>(new Set());
  protected readonly selection = signal<Set<string>>(new Set());
  protected readonly ligneMenu = signal<T | null>(null);

  private readonly gabarits = contentChildren(CelluleDef);
  private restaure = false;
  private triInit = false;

  constructor() {
    effect(() => {
      const cleEtat = this.etatCle();
      const cols = this.colonnes();
      untracked(() => {
        if (!this.triInit) {
          this.triInit = true;
          this.taille.set(this.tailleInitiale());
          this.tri.set(this.triInitial());
          this.masquees.set(new Set(cols.filter((c) => c.masquee).map((c) => c.cle)));
        }
        if (cleEtat && !this.restaure) {
          this.restaure = true;
          this.restaurer(cleEtat);
        }
      });
    });
    // Revenir à la première page si le jeu de données se réduit.
    effect(() => {
      const total = this.filtrees().length;
      const max = Math.max(1, Math.ceil(total / this.taille()));
      untracked(() => {
        if (this.page() > max) this.page.set(max);
      });
    });
  }

  protected readonly colonnesVisibles = computed(() => this.colonnes().filter((c) => c.fixe || !this.masquees().has(c.cle)));
  protected readonly colonnesMasquables = computed(() => this.colonnes().filter((c) => !c.fixe));
  protected readonly nbColonnesTotal = computed(
    () => this.colonnesVisibles().length + (this.actionsLigne() ? 1 : 0) + (this.actionsGroupees().length ? 1 : 0),
  );

  protected readonly comptes = computed(() => {
    const res: Record<string, number> = {};
    for (const p of this.pastilles()) res[p.cle] = this.lignes().filter(p.test).length;
    return res;
  });

  protected readonly filtrees = computed(() => {
    let res = [...this.lignes()];
    const q = this.q();
    if (q.trim()) {
      const cols = this.colonnes();
      const texte = this.texteRecherche();
      res = res.filter((l) => contientTexte(texte ? texte(l) : cols.map((c) => (c.texte ? c.texte(l) : '')).join(' '), q));
    }
    const p = this.pastilles().find((x) => x.cle === this.pastille());
    if (p) res = res.filter(p.test);
    for (const f of this.filtres()) {
      const v = this.filtresActifs()[f.cle];
      if (v) res = res.filter((l) => f.test(l, v));
    }
    const tri = this.tri();
    if (tri) {
      const col = this.colonnes().find((c) => c.cle === tri.cle);
      if (col?.tri) {
        const f = tri.sens === 'asc' ? 1 : -1;
        const cle = col.tri;
        res.sort((a, b) => {
          const va = cle(a);
          const vb = cle(b);
          const aVide = va === null || va === undefined || va === '';
          const bVide = vb === null || vb === undefined || vb === '';
          if (aVide && bVide) return 0;
          if (aVide) return 1;
          if (bVide) return -1;
          if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * f;
          return String(va).localeCompare(String(vb), 'fr', { numeric: true, sensitivity: 'base' }) * f;
        });
      }
    }
    return res;
  });

  protected readonly pageCourante = computed(() => {
    const l = this.filtrees();
    if (!this.pagination()) return l;
    const t = this.taille();
    return l.slice((this.page() - 1) * t, this.page() * t);
  });

  protected readonly toutePageCochee = computed(() => {
    const p = this.pageCourante();
    return p.length > 0 && p.every((l) => this.selection().has(this.cle()(l)));
  });

  protected gabaritDe(cle: string): TemplateRef<{ $implicit: unknown }> | null {
    return this.gabarits().find((g) => g.cle() === cle)?.gabarit ?? null;
  }

  protected visibles(actions: ActionLigne[]): ActionLigne[] {
    return actions.filter((a) => !a.masquee);
  }

  protected choisirPastille(cle: string): void {
    this.pastille.set(cle);
    this.page.set(1);
    this.sauver();
  }

  protected choisirFiltre(cle: string, valeur: string): void {
    this.filtresActifs.update((f) => ({ ...f, [cle]: valeur }));
    this.page.set(1);
    this.sauver();
  }

  protected trier(cle: string): void {
    const t = this.tri();
    if (!t || t.cle !== cle) this.tri.set({ cle, sens: 'asc' });
    else if (t.sens === 'asc') this.tri.set({ cle, sens: 'desc' });
    else this.tri.set(null);
    this.sauver();
  }

  protected basculerColonne(cle: string): void {
    this.masquees.update((s) => {
      const n = new Set(s);
      if (n.has(cle)) n.delete(cle);
      else n.add(cle);
      return n;
    });
    this.sauver();
  }

  protected basculer(id: string): void {
    this.selection.update((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  protected basculerPage(coche: boolean): void {
    this.selection.update((s) => {
      const n = new Set(s);
      for (const l of this.pageCourante()) {
        if (coche) n.add(this.cle()(l));
        else n.delete(this.cle()(l));
      }
      return n;
    });
  }

  protected declencherGroupee(a: ActionGroupee): void {
    const ids = this.selection();
    this.groupee.emit({ action: a.cle, lignes: this.lignes().filter((l) => ids.has(this.cle()(l))) });
  }

  protected reinitialiser(): void {
    this.q.set('');
    this.pastille.set('');
    this.filtresActifs.set({});
    this.page.set(1);
    this.sauver();
  }

  protected exporter(format: 'csv' | 'xlsx'): void {
    const cols = this.colonnesVisibles().filter((c) => !c.sansExport && (c.export || c.texte));
    const lignes = this.filtrees().map((l) => cols.map((c) => (c.export ? c.export(l) : c.texte!(l))));
    const nom = this.exportNom() ?? 'export';
    const entetes = cols.map((c) => c.titre);
    if (format === 'csv') exporterCsv(nom, entetes, lignes);
    else exporterExcel(nom, entetes, lignes, this.legende());
    this.exporte.emit({ format, nbLignes: lignes.length });
  }

  // ------------------------------------------------ Conservation de l'état (EF-TAB-06)
  protected sauver(): void {
    const k = this.etatCle();
    if (!k) return;
    const etat: EtatSauvegarde = {
      q: this.q(),
      pastille: this.pastille(),
      filtres: this.filtresActifs(),
      tri: this.tri(),
      page: this.page(),
      taille: this.taille(),
      masquees: [...this.masquees()],
    };
    try {
      sessionStorage.setItem(`kb.table.${k}`, JSON.stringify(etat));
    } catch {
      /* stockage indisponible : on ignore */
    }
  }

  private restaurer(k: string): void {
    try {
      const brut = sessionStorage.getItem(`kb.table.${k}`);
      if (!brut) return;
      const e = JSON.parse(brut) as EtatSauvegarde;
      this.q.set(e.q ?? '');
      this.pastille.set(e.pastille ?? '');
      this.filtresActifs.set(e.filtres ?? {});
      this.tri.set(e.tri ?? this.triInitial());
      this.page.set(e.page ?? 1);
      this.taille.set(e.taille ?? this.tailleInitiale());
      if (e.masquees) this.masquees.set(new Set(e.masquees));
    } catch {
      /* état corrompu : on ignore */
    }
  }

  /** Utilisé par les tests. */
  static normaliserRecherche(s: string): string {
    return normaliser(s);
  }
}
