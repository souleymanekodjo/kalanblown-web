import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { Icone } from './icone';

export interface Toast {
  id: number;
  ton: 'succes' | 'info' | 'danger' | 'alerte';
  message: string;
}

@Injectable({ providedIn: 'root' })
export class Toasts {
  readonly liste = signal<Toast[]>([]);
  private compteur = 0;

  afficher(message: string, ton: Toast['ton'] = 'succes', dureeMs = 4500): void {
    const id = ++this.compteur;
    this.liste.update((l) => [...l, { id, ton, message }]);
    if (dureeMs > 0) setTimeout(() => this.fermer(id), dureeMs);
  }
  succes(message: string): void {
    this.afficher(message, 'succes');
  }
  info(message: string): void {
    this.afficher(message, 'info');
  }
  erreur(message: string): void {
    this.afficher(message, 'danger', 7000);
  }
  fermer(id: number): void {
    this.liste.update((l) => l.filter((t) => t.id !== id));
  }
}

@Component({
  selector: 'kb-toasts',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .zone {
      position: fixed;
      right: 20px;
      bottom: 20px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      z-index: 2000;
      max-width: 380px;
    }
    .t {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      padding: 12px 14px;
      border-radius: 10px;
      box-shadow: var(--kb-ombre);
      font-size: 14px;
      background: var(--kb-texte);
      color: var(--kb-blanc);
    }
    .t.danger {
      background: var(--kb-danger);
    }
    .t.alerte {
      background: var(--kb-alerte);
    }
    .t.succes {
      background: var(--kb-primaire);
    }
    .t button {
      margin-left: auto;
      border: 0;
      background: transparent;
      color: inherit;
      cursor: pointer;
      padding: 0;
    }
  `,
  template: `<div class="zone" aria-live="polite">
    @for (t of toasts.liste(); track t.id) {
      <div class="t" [class]="t.ton" [attr.role]="t.ton === 'danger' ? 'alert' : 'status'">
        <span>{{ t.message }}</span>
        <button type="button" aria-label="Fermer" (click)="toasts.fermer(t.id)"><kb-icone nom="fermer" [taille]="14" /></button>
      </div>
    }
  </div>`,
})
export class ToastsZone {
  protected readonly toasts = inject(Toasts);
}
