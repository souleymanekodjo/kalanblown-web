import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PageHeader } from '@shared/ui/petits-composants';

/** Cadre des paramètres : navigation latérale entre les rubriques (SFD § 5.15). */
@Component({
  selector: 'kb-cadre-parametres',
  imports: [PageHeader, RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .corps { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 24px; align-items: start; }
    .sous { display: flex; flex-direction: column; gap: 2px; position: sticky; top: 16px; }
    .sous a { padding: 9px 12px; border-radius: 10px; color: var(--kb-texte-2); text-decoration: none; font-size: 14px; }
    .sous a:hover { background: var(--kb-surface-2); }
    .sous a.on { background: var(--kb-primaire-doux); color: var(--kb-primaire); font-weight: 600; }
    .corps > * { min-width: 0; }
    @media (max-width: 900px) { .corps { grid-template-columns: minmax(0, 1fr); gap: 14px; } .sous { flex-direction: row; position: static; overflow-x: auto; padding-bottom: 4px; } .sous a { white-space: nowrap; } }
  `,
  template: `
    <kb-page-header titre="Paramètres" sousTitre="Organisation du préscolaire, du fondamental et du lycée selon le système malien" />
    <div class="page">
      <div class="corps">
        <nav class="sous" aria-label="Rubriques des paramètres">
          @for (r of rubriques; track r.chemin) { <a [routerLink]="r.chemin" routerLinkActive="on">{{ r.libelle }}</a> }
          @if (peutEquipe()) { <a [routerLink]="['/', espace(), 'equipe']">Équipe et accès ↗</a> }
        </nav>
        <div><router-outlet /></div>
      </div>
    </div>
  `,
})
export class CadreParametres {
  readonly rubriques = [
    { chemin: 'etablissement', libelle: 'Établissement' },
    { chemin: 'niveaux', libelle: 'Cycles et niveaux' },
    { chemin: 'matieres', libelle: 'Matières et coefficients' },
    { chemin: 'notation', libelle: 'Périodes et notation' },
    { chemin: 'regles', libelle: 'Frais et règles de gestion' },
  ];
  readonly espace = espaceDeRoute();
  private readonly utilisateur = inject(Utilisateur);
  readonly peutEquipe = () => this.utilisateur.peut('equipe', 'consulter');
}
