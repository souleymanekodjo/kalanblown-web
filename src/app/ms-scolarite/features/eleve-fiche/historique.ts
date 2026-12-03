import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { EtatVide } from '@shared/ui/petits-composants';
import { Icone } from '@shared/ui/icone';
import { formaterDate } from '@shared/utils/format';
import { ElevesApi } from '../../data-access/api/eleves-api';
import { FicheEleve } from '../../data-access/stores/fiche-eleve';
import { ActiviteDto } from '../../util-modeles/dto';

const FILTRES: { cle: ActiviteDto['categorie'] | ''; libelle: string }[] = [
  { cle: '', libelle: 'Tout' },
  { cle: 'scolarite', libelle: 'Scolarité' },
  { cle: 'presence', libelle: 'Présence' },
  { cle: 'finances', libelle: 'Finances' },
  { cle: 'documents', libelle: 'Documents' },
  { cle: 'communication', libelle: 'Communication' },
];
const ICONES: Record<ActiviteDto['categorie'], string> = { scolarite: 'pedagogie', presence: 'presences', finances: 'finances', documents: 'fichier', communication: 'communication' };

@Component({
  selector: 'kb-fiche-historique',
  imports: [EtatVide, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .ev { display: flex; gap: 14px; padding: 12px 0; border-bottom: 1px solid var(--kb-separateur); }
    .ev:last-child { border-bottom: 0; }
    .pic { width: 32px; height: 32px; border-radius: 50%; background: var(--kb-primaire-doux); color: var(--kb-primaire); display: inline-flex; align-items: center; justify-content: center; flex: none; }
    .d { width: 90px; flex: none; color: var(--kb-texte-3); font-size: 13px; }
  `,
  template: `
    <div class="page">
      <div class="cluster" role="group" aria-label="Filtrer l'historique">
        @for (f of filtres; track f.cle) {
          <button type="button" class="fp" [class.on]="filtre() === f.cle" [attr.aria-pressed]="filtre() === f.cle" (click)="filtre.set(f.cle)">{{ f.libelle }}</button>
        }
      </div>
      <div class="card">
        @for (a of visibles(); track a.id) {
          <div class="ev">
            <span class="d">{{ date(a.date) }}</span>
            <span class="pic" aria-hidden="true"><kb-icone [nom]="icone(a.categorie)" [taille]="16" /></span>
            <span><strong>{{ a.titre }}</strong><span style="display:block;color:var(--kb-texte-3);font-size:13px">{{ a.detail }}</span></span>
          </div>
        } @empty {
          <kb-etat-vide icone="horloge" titre="Aucun événement" texte="Rien à afficher pour ce filtre." />
        }
      </div>
    </div>
  `,
})
export class OngletHistorique {
  private readonly api = inject(ElevesApi);
  private readonly store = inject(FicheEleve);
  readonly filtres = FILTRES;
  readonly filtre = signal<ActiviteDto['categorie'] | ''>('');
  readonly evenements = signal<ActiviteDto[]>([]);
  readonly visibles = computed(() => this.evenements().filter((e) => !this.filtre() || e.categorie === this.filtre()));
  readonly date = formaterDate;
  readonly icone = (c: ActiviteDto['categorie']) => ICONES[c];

  constructor() {
    effect(() => {
      const e = this.store.eleve();
      if (e) this.api.historique(e.id).subscribe((l) => this.evenements.set(l));
    });
  }
}
