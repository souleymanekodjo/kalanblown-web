import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EtatVide } from '@shared/ui/petits-composants';

@Component({
  selector: 'kb-introuvable',
  imports: [EtatVide, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div style="padding:64px 16px;max-width:520px;margin:0 auto">
      <kb-etat-vide icone="info" titre="Cette page n'existe pas" texte="L'adresse est peut-être incorrecte, ou la page a été déplacée.">
        <a class="btn p" routerLink="/">Retour à l'accueil</a>
      </kb-etat-vide>
    </div>
  `,
})
export class Introuvable {}
