import { Dialog, DialogModule, DialogRef, DIALOG_DATA } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

export interface OptionsConfirmation {
  titre: string;
  message?: string;
  libelleOk?: string;
  libelleAnnuler?: string;
  danger?: boolean;
  /** Affiche un champ motif ; obligatoire si motifObligatoire. */
  motif?: { libelle: string; obligatoire: boolean };
  /** Choix d'une valeur dans une liste (ex. type de sortie). */
  choix?: { libelle: string; options: { valeur: string; libelle: string }[]; valeurInitiale?: string };
}

export interface ResultatConfirmation {
  ok: boolean;
  motif: string;
  choix: string;
}

@Component({
  selector: 'kb-dialogue-confirmation',
  imports: [FormsModule, DialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .boite {
      background: var(--kb-surface);
      border-radius: 14px;
      box-shadow: var(--kb-ombre);
      width: min(480px, calc(100vw - 32px));
      padding: 22px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    h2 {
      font-size: 18px;
      font-weight: 700;
    }
    p {
      margin: 0;
      color: var(--kb-texte-2);
      line-height: 1.5;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      margin-top: 4px;
    }
  `,
  template: `
    <div class="boite" role="alertdialog" aria-modal="true" [attr.aria-label]="o.titre">
      <h2>{{ o.titre }}</h2>
      @if (o.message) {
        <p>{{ o.message }}</p>
      }
      @if (o.choix; as c) {
        <div class="field">
          <label class="lab" for="dlg-choix">{{ c.libelle }}</label>
          <select id="dlg-choix" class="inp" [ngModel]="choix()" (ngModelChange)="choix.set($event)">
            @for (op of c.options; track op.valeur) {
              <option [value]="op.valeur">{{ op.libelle }}</option>
            }
          </select>
        </div>
      }
      @if (o.motif; as m) {
        <div class="field">
          <label class="lab" for="dlg-motif">{{ m.libelle }}{{ m.obligatoire ? ' (obligatoire)' : '' }}</label>
          <textarea id="dlg-motif" class="inp" [ngModel]="motif()" (ngModelChange)="motif.set($event)"></textarea>
        </div>
      }
      <div class="actions">
        <button type="button" class="btn" (click)="fermer(false)">{{ o.libelleAnnuler ?? 'Annuler' }}</button>
        <button type="button" class="btn" [class.p]="!o.danger" [class.d]="o.danger" [disabled]="!valide()" (click)="fermer(true)">
          {{ o.libelleOk ?? 'Confirmer' }}
        </button>
      </div>
    </div>
  `,
})
export class DialogueConfirmation {
  protected readonly o = inject<OptionsConfirmation>(DIALOG_DATA);
  private readonly ref = inject<DialogRef<ResultatConfirmation>>(DialogRef);
  protected readonly motif = signal('');
  protected readonly choix = signal(this.o.choix?.valeurInitiale ?? this.o.choix?.options[0]?.valeur ?? '');

  protected valide(): boolean {
    return !(this.o.motif?.obligatoire && this.motif().trim().length < 3);
  }

  protected fermer(ok: boolean): void {
    this.ref.close({ ok, motif: this.motif().trim(), choix: this.choix() });
  }
}

@Injectable({ providedIn: 'root' })
export class Dialogues {
  private readonly dialog = inject(Dialog);

  async confirmer(options: OptionsConfirmation): Promise<ResultatConfirmation> {
    const ref = this.dialog.open<ResultatConfirmation>(DialogueConfirmation, {
      data: options,
      hasBackdrop: true,
      backdropClass: 'kb-voile',
      autoFocus: 'first-tabbable',
    });
    const res = await new Promise<ResultatConfirmation | undefined>((resolve) => ref.closed.subscribe(resolve));
    return res ?? { ok: false, motif: '', choix: '' };
  }
}
