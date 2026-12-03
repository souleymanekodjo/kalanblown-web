import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PageHeader } from '@shared/ui/petits-composants';

/** Cadre du centre de communication : messages aux familles, annonces, modèles (SFD § 5.14). */
@Component({
  selector: 'kb-cadre-communication',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .onglets { display: flex; gap: 4px; border-bottom: 1px solid var(--kb-separateur); margin-bottom: 4px; }
    .onglets a { padding: 10px 14px; text-decoration: none; color: var(--kb-texte-2); border-bottom: 2px solid transparent; font-weight: 500; }
    .onglets a.on { color: var(--kb-primaire); border-color: var(--kb-primaire); font-weight: 600; }
  `,
  template: `
    <kb-page-header titre="Communication" sousTitre="Messages aux familles, annonces et modèles" />
    <div class="page">
      <nav class="onglets" aria-label="Sections de la communication">
        <a routerLink="." routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page">Messages</a>
        <a routerLink="annonces" routerLinkActive="on" ariaCurrentWhenActive="page">Annonces</a>
        <a routerLink="modeles" routerLinkActive="on" ariaCurrentWhenActive="page">Modèles de message</a>
      </nav>
      <router-outlet />
    </div>
  `,
})
export class CadreCommunication {}
