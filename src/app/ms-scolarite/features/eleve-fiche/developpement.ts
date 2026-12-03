import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import { Bandeau, EtatVide, Statut } from '@shared/ui/petits-composants';
import { PrescolaireApi } from '../../data-access/api/prescolaire-api';
import { FicheEleve } from '../../data-access/stores/fiche-eleve';
import { DeveloppementEleveDto } from '../../util-modeles/dto';

const NIVEAUX = { acquis: { libelle: 'Acquis', ton: 'succes' }, en_cours: { libelle: 'En cours', ton: 'info' }, a_renforcer: { libelle: 'À renforcer', ton: 'alerte' } } as const;

/** Développement de l'enfant par domaine et par période, pour la crèche et la maternelle (SFD § 5.10). */
@Component({
  selector: 'kb-fiche-developpement',
  imports: [Statut, EtatVide, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (d(); as d) {
      <div class="page">
        <section class="card">
          <h2 class="h">Développement de l'enfant</h2>
          <table class="tbl">
            <thead><tr><th>Domaine</th>@for (p of d.periodes; track p.id) { <th>{{ p.libelle }}</th> }<th>Observation</th></tr></thead>
            <tbody>
              @for (x of d.domaines; track x.domaine) {
                <tr>
                  <td><strong>{{ x.domaine }}</strong></td>
                  @for (p of d.periodes; track p.id) {
                    <td>@if (niveau(x, p.id); as n) { <kb-statut [libelle]="niveaux[n.niveau].libelle" [ton]="niveaux[n.niveau].ton" /> } @else { <span class="k">—</span> }</td>
                  }
                  <td>{{ derniere(x) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </section>
      </div>
    } @else if (erreur()) { <div class="page"><kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau></div> }
    @else if (vide()) { <div class="page"><div class="card"><kb-etat-vide icone="info" titre="Carnet non renseigné" texte="Aucune évaluation n'a encore été saisie." /></div></div> }
  `,
})
export class OngletDeveloppement {
  private readonly api = inject(PrescolaireApi);
  private readonly store = inject(FicheEleve);
  readonly d = signal<DeveloppementEleveDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly vide = signal(false);
  readonly niveaux = NIVEAUX;
  niveau(x: DeveloppementEleveDto['domaines'][number], periode: string) {
    return x.niveaux.find((n) => n.periode === periode);
  }
  derniere(x: DeveloppementEleveDto['domaines'][number]): string {
    return [...x.niveaux].reverse().find((n) => n.observation)?.observation ?? '';
  }

  constructor() {
    effect(() => {
      const e = this.store.eleve();
      if (!e) return;
      untracked(() =>
        this.api.developpementEleve(e.id).subscribe({
          next: (d) => {
            this.d.set(d);
            this.vide.set(!d.domaines.some((x) => x.niveaux.length));
          },
          error: (err) => this.erreur.set(err?.error?.message ?? 'Carnet indisponible'),
        }),
      );
    });
  }
}
