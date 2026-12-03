import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { PageHeader } from '@shared/ui/petits-composants';
import { formaterDateLongue } from '@shared/utils/format';
import { Referentiel } from '../../data-access/stores/referentiel';
import { Utilisateur } from '../../data-access/stores/utilisateur';

@Component({
  selector: 'kb-tableau-de-bord',
  imports: [PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <kb-page-header [titre]="'Bonjour, ' + (utilisateur.membre()?.prenom ?? '')" [sousTitre]="sousTitre()" />
    <div class="page"><div class="card">Tableau de bord en cours de construction.</div></div>
  `,
})
export class TableauDeBord {
  protected readonly utilisateur = inject(Utilisateur);
  private readonly referentiel = inject(Referentiel);
  sousTitre = () => `${formaterDateLongue(this.referentiel.aujourdhui())} · ${this.referentiel.classes().length} classes`;
}
