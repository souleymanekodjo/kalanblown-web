import { A11yModule } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icone } from './icone';

/** Fenêtre modale accessible (focus piégé, Échap pour fermer). Pied de page : <div kbPied>…</div>. */
@Component({
  selector: 'kb-modale',
  imports: [A11yModule, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .voile { position: fixed; inset: 0; background: var(--kb-voile); z-index: 200; display: flex; align-items: flex-start; justify-content: center; padding: 8vh 16px 16px; overflow: auto; }
    .fenetre { background: var(--kb-surface); border-radius: 14px; box-shadow: var(--kb-ombre); width: var(--largeur, 560px); max-width: 100%; display: flex; flex-direction: column; max-height: 84vh; }
    header { display: flex; justify-content: space-between; align-items: center; padding: 16px 20px; border-bottom: 1px solid var(--kb-separateur); }
    h2 { font-size: 17px; margin: 0; }
    .corps { padding: 18px 20px; overflow: auto; }
    footer { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 20px; border-top: 1px solid var(--kb-separateur); }
    footer:empty { display: none; }
    footer { flex-wrap: wrap; }
    @media (max-width: 600px) {
      .voile { padding: 0; align-items: flex-end; overflow: hidden; }
      .fenetre { width: 100%; max-height: 92dvh; border-radius: 16px 16px 0 0; }
      footer ::ng-deep .btn { flex: 1 1 auto; }
    }
    .x { width: 34px; height: 34px; border: 0; background: none; border-radius: 8px; cursor: pointer; color: var(--kb-texte-3); display: inline-flex; align-items: center; justify-content: center; &:hover { background: var(--kb-survol-ligne); } }
  `,
  host: { '(document:keydown.escape)': 'fermer.emit()' },
  template: `
    <div class="voile" (mousedown)="$event.target === $event.currentTarget && fermer.emit()">
      <div class="fenetre" role="dialog" aria-modal="true" [attr.aria-label]="titre()" cdkTrapFocus cdkTrapFocusAutoCapture [style.--largeur]="largeur()">
        <header>
          <h2>{{ titre() }}</h2>
          <button type="button" class="x" aria-label="Fermer" (click)="fermer.emit()"><kb-icone nom="fermer" [taille]="18" /></button>
        </header>
        <div class="corps"><ng-content /></div>
        <footer><ng-content select="[kbPied]" /></footer>
      </div>
    </div>
  `,
})
export class Modale {
  readonly titre = input.required<string>();
  readonly largeur = input('560px');
  readonly fermer = output<void>();
}
