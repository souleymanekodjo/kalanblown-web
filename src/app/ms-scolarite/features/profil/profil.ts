import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { PageHeader } from '@shared/ui/petits-composants';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { libelleCycle } from '../../util-modeles/cycles';

@Component({
  selector: 'kb-profil',
  imports: [PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <kb-page-header titre="Mon profil" sousTitre="Vos informations et votre périmètre d'accès" />
    <div class="page">
      <div class="card">
        <dl style="display:grid;grid-template-columns:180px 1fr;gap:10px 16px;margin:0">
          <dt>Nom</dt><dd>{{ u.membre()?.prenom }} {{ u.membre()?.nom }}</dd>
          <dt>Fonction</dt><dd>{{ u.fonction()?.libelle }}</dd>
          <dt>Périmètre</dt><dd>{{ perimetre() }}</dd>
          <dt>Téléphone</dt><dd>{{ u.membre()?.telephone }}</dd>
          <dt>E-mail</dt><dd>{{ u.membre()?.email ?? '—' }}</dd>
        </dl>
      </div>
    </div>
  `,
})
export class Profil {
  protected readonly u = inject(Utilisateur);
  perimetre = () => this.u.perimetre().map((c) => libelleCycle(c)).join(', ') || '—';
}
