import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { Icone } from './icone';

/** Pagination (EF-TAB-04) : « Affichage de x à y sur N », 10/25/50, Précédent/Suivant, numéros avec ellipses. */
export function pagesAffichees(courante: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const res: (number | '…')[] = [1];
  const debut = Math.max(2, courante - 1);
  const fin = Math.min(total - 1, courante + 1);
  if (debut > 2) res.push('…');
  for (let p = debut; p <= fin; p++) res.push(p);
  if (fin < total - 1) res.push('…');
  res.push(total);
  return res;
}

@Component({
  selector: 'kb-pagination',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
      padding: 12px 16px;
      border-top: 1px solid var(--kb-bord);
      background: var(--kb-surface);
      font-size: 13px;
      color: var(--kb-texte-3);
    }
    strong {
      color: var(--kb-texte);
    }
    .sel {
      height: 34px;
      padding: 0 8px;
      border: 1px solid var(--kb-bord-fort);
      border-radius: 8px;
      background: var(--kb-surface);
      font-size: 13px;
    }
    .pb {
      min-width: 34px;
      height: 34px;
      padding: 0 8px;
      border: 1px solid var(--kb-bord);
      border-radius: 8px;
      background: var(--kb-surface);
      font-size: 13px;
      font-weight: 600;
      color: var(--kb-texte-2);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
    }
    .pb:hover:not(:disabled) {
      background: var(--kb-fond);
    }
    .pb[aria-current='page'] {
      background: var(--kb-primaire);
      border-color: var(--kb-primaire);
      color: var(--kb-blanc);
    }
    .pb:disabled {
      opacity: 0.45;
      cursor: default;
    }
    .gap {
      min-width: 24px;
      text-align: center;
    }
    .nav {
      margin-left: auto;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    @media (max-width: 720px) {
      :host {
        padding: 10px;
        justify-content: center;
      }
      .nav {
        flex-wrap: wrap;
        justify-content: center;
        margin: 0;
      }
    }
  `,
  template: `
    <span aria-live="polite"
      >Affichage de <strong>{{ debut() }}</strong> à <strong>{{ fin() }}</strong> sur <strong>{{ total() }}</strong></span
    >
    <label class="cluster" style="--gap:6px"
      >Lignes
      <select class="sel" [value]="taille()" (change)="changerTaille($event)">
        @for (t of tailles(); track t) {
          <option [value]="t" [selected]="t === taille()">{{ t }}</option>
        }
      </select>
    </label>
    <nav class="nav" aria-label="Pagination">
      <button type="button" class="pb" [disabled]="page() <= 1" (click)="aller(page() - 1)">
        <kb-icone nom="chevron-gauche" [taille]="14" />Précédent
      </button>
      @for (p of pages(); track $index) {
        @if (p === '…') {
          <span class="gap" aria-hidden="true">…</span>
        } @else {
          <button type="button" class="pb" [attr.aria-current]="p === page() ? 'page' : null" [attr.aria-label]="'Page ' + p" (click)="aller(p)">
            {{ p }}
          </button>
        }
      }
      <button type="button" class="pb" [disabled]="page() >= nbPages()" (click)="aller(page() + 1)">
        Suivant<kb-icone nom="chevron-droite" [taille]="14" />
      </button>
    </nav>
  `,
})
export class Pagination {
  readonly total = input.required<number>();
  readonly page = model(1);
  readonly taille = model(25);
  readonly tailles = input<number[]>([10, 25, 50]);

  protected readonly nbPages = computed(() => Math.max(1, Math.ceil(this.total() / this.taille())));
  protected readonly debut = computed(() => (this.total() === 0 ? 0 : (this.page() - 1) * this.taille() + 1));
  protected readonly fin = computed(() => Math.min(this.total(), this.page() * this.taille()));
  protected readonly pages = computed(() => pagesAffichees(this.page(), this.nbPages()));

  protected aller(p: number): void {
    this.page.set(Math.min(Math.max(1, p), this.nbPages()));
  }

  protected changerTaille(e: Event): void {
    this.taille.set(Number((e.target as HTMLSelectElement).value));
    this.page.set(1);
  }
}
