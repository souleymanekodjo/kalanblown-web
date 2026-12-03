import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FicheEleve } from '../../data-access/stores/fiche-eleve';
import { FilMessages } from '../../ui/fil-messages';

/** Onglet « Communication » de la fiche élève : fil de messages avec la famille (SFD § 5.14). */
@Component({
  selector: 'kb-fiche-communication',
  imports: [FilMessages, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <section class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <h2 class="h" style="margin:0">Messages avec la famille</h2>
          <a class="btn sm" [routerLink]="['/', espace(), 'communication']">Centre de communication</a>
        </div>
        @if (id(); as id) { <kb-fil-messages [eleveId]="id" /> }
      </section>
    </div>
  `,
})
export class OngletCommunication {
  private readonly fiche = inject(FicheEleve);
  readonly id = computed(() => this.fiche.eleve()?.id ?? null);
  readonly espace = computed(() => this.fiche.classe()?.cycle ?? 'global');
}
