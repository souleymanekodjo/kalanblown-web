import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PageHeader } from '@shared/ui/petits-composants';

/** Cadre « Équipe et accès » : membres, fonctions et droits, journal d'audit (SFD § 4 et § 5.17). */
@Component({
  selector: 'kb-cadre-equipe',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .onglets { display: flex; gap: 4px; border-bottom: 1px solid var(--kb-separateur); margin-bottom: 4px; }
    .onglets a { padding: 10px 14px; text-decoration: none; color: var(--kb-texte-2); border-bottom: 2px solid transparent; font-weight: 500; }
    .onglets a.on { color: var(--kb-primaire); border-color: var(--kb-primaire); font-weight: 600; }
  `,
  template: `
    <kb-page-header titre="Équipe et accès" sousTitre="Un seul compte par personne, quel nombre de cycles elle couvre" />
    <div class="page">
      <nav class="onglets" aria-label="Sections de l'équipe">
        <a routerLink="." routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page">Membres</a>
        <a routerLink="fonctions" routerLinkActive="on" ariaCurrentWhenActive="page">Fonctions et droits</a>
        <a routerLink="audit" routerLinkActive="on" ariaCurrentWhenActive="page">Journal d'audit</a>
      </nav>
      <router-outlet />
    </div>
  `,
})
export class CadreEquipe {}
