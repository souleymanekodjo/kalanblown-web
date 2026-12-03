import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PageHeader } from '@shared/ui/petits-composants';

/** Cadre « Équipe et accès » : membres, fonctions et droits, journal d'audit (SFD § 4 et § 5.17). */
@Component({
  selector: 'kb-cadre-equipe',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `


  `,
  template: `
    <kb-page-header titre="Équipe et accès" sousTitre="Un seul compte par personne, quel nombre de cycles elle couvre" />
    <div class="page">
      <nav class="tabs" aria-label="Sections de l'équipe">
        <a routerLink="." routerLinkActive="actif" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page">Membres</a>
        <a routerLink="fonctions" routerLinkActive="actif" ariaCurrentWhenActive="page">Fonctions et droits</a>
        <a routerLink="audit" routerLinkActive="actif" ariaCurrentWhenActive="page">Journal d'audit</a>
      </nav>
      <router-outlet />
    </div>
  `,
})
export class CadreEquipe {}
