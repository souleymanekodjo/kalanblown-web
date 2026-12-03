import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Avatar, Kpi, PageHeader, Statut } from '@shared/ui/petits-composants';
import { initiales } from '@shared/utils/format';
import { DetailClasseDto, ElevesApi } from '../../data-access/api/eleves-api';
import { Referentiel } from '../../data-access/stores/referentiel';
import { STATUTS_CLASSE, STATUTS_DOSSIER } from '../../util-modeles/libelles';

@Component({
  selector: 'kb-detail-classe',
  imports: [PageHeader, Kpi, Avatar, Statut, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (d(); as det) {
      <kb-page-header [titre]="det.classe.nom" [sousTitre]="det.classe.niveauNom + ' · salle ' + det.classe.salleNom + ' · ' + det.classe.titulaireNom">
        <a class="btn" [routerLink]="['/', det.classe.cycle, 'classes']">Toutes les classes</a>
      </kb-page-header>
      <div class="page">
        <div class="grid-4">
          <kb-kpi titre="Effectif" [valeur]="det.classe.effectif + ' / ' + det.classe.capacite" [detail]="statut(det.classe.statut)" />
          <kb-kpi titre="Filles" [valeur]="det.classe.filles" />
          <kb-kpi titre="Garçons" [valeur]="det.classe.garcons" />
          <kb-kpi titre="Examen" [valeur]="det.classe.examen" />
        </div>
        <div class="grid-main">
          <section class="card" style="padding:0">
            <h2 class="h" style="padding:16px 20px 0">Élèves</h2>
            <table class="tbl">
              <thead><tr><th>Élève</th><th>Parent principal</th><th>Statut</th></tr></thead>
              <tbody>
                @for (e of det.eleves; track e.id) {
                  <tr>
                    <td><span class="cluster" style="gap:10px"><kb-avatar [initiales]="ini(e)" [taille]="30" /><a [routerLink]="['/', det.classe.cycle, 'eleves', e.id]" class="strong">{{ e.prenom }} {{ e.nom }}</a></span></td>
                    <td>{{ e.parent || '—' }}</td>
                    <td><kb-statut [libelle]="sd(e.statut).libelle" [ton]="sd(e.statut).ton" /></td>
                  </tr>
                }
              </tbody>
            </table>
          </section>
          <section class="card">
            <h2 class="h">Équipe pédagogique</h2>
            @for (a of det.enseignants; track a.membreId + (a.matiereId ?? '')) {
              <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--kb-separateur)">
                <span>{{ a.nom }}</span><span class="k">{{ a.role === 'titulaire' ? 'Titulaire' : a.role === 'principal' ? 'Professeur principal' : matiere(a.matiereId) }}</span>
              </div>
            } @empty {
              <p class="muted">Aucune affectation.</p>
            }
          </section>
        </div>
      </div>
    }
  `,
})
export class DetailClasse {
  readonly id = input.required<string>();
  private readonly api = inject(ElevesApi);
  private readonly referentiel = inject(Referentiel);
  readonly d = signal<DetailClasseDto | null>(null);
  readonly ini = (e: { prenom: string; nom: string }) => initiales(`${e.prenom} ${e.nom}`);
  readonly sd = (s: string) => STATUTS_DOSSIER[s];
  readonly statut = (s: string) => STATUTS_CLASSE[s].libelle;
  readonly matiere = (id?: string) => this.referentiel.matiere(id)?.nom ?? 'Enseignant';

  constructor() {
    effect(() => this.api.classe(this.id()).subscribe((x) => this.d.set(x)));
  }
}
