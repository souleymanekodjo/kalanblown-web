import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PageHeader } from '@shared/ui/petits-composants';

/** Cadre du centre de communication : messages aux familles, annonces, modèles (SFD § 5.14). */
@Component({
  selector: 'kb-cadre-communication',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `


  `,
  template: `
    <kb-page-header titre="Communication" sousTitre="Messages aux familles, annonces et modèles" />
    <div class="page">
      <nav class="tabs" aria-label="Sections de la communication">
        <a routerLink="." routerLinkActive="actif" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page">Messages</a>
        <a routerLink="annonces" routerLinkActive="actif" ariaCurrentWhenActive="page">Annonces</a>
        <a routerLink="modeles" routerLinkActive="actif" ariaCurrentWhenActive="page">Modèles de message</a>
      </nav>
      <router-outlet />
    </div>
  `,
})
export class CadreCommunication {}
