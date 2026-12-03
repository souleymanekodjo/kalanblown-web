import { ChangeDetectionStrategy, Component } from '@angular/core';
import { EtatVide } from '@shared/ui/petits-composants';

@Component({
  selector: 'kb-onglet-a-venir',
  imports: [EtatVide],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="page"><div class="card"><kb-etat-vide icone="info" titre="Cet onglet arrive bientôt" texte="Il sera disponible dans une prochaine étape du projet." /></div></div>`,
})
export class OngletAVenir {}
