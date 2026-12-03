import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Bandeau, EtatVide, Kpi, Statut } from '@shared/ui/petits-composants';
import { formaterNombre } from '@shared/utils/format';
import { BulletinsApi } from '../../data-access/api/bulletins-api';
import { FicheEleve } from '../../data-access/stores/fiche-eleve';
import { BulletinDto } from '../../util-modeles/dto';
import { ETAPES_BULLETIN } from '../../util-modeles/libelles';
import { OngletDeveloppement } from './developpement';

/** Onglet « Scolarité » de la fiche élève : notes de la période, moyenne, rang, accès au bulletin (SFD § 5.3 et § 5.9). */
@Component({
  selector: 'kb-fiche-scolarite',
  imports: [Kpi, Statut, EtatVide, Bandeau, RouterLink, OngletDeveloppement],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (prescolaire()) { <kb-fiche-developpement /> }
    @else if (b(); as b) {
      <div class="page">
        <div class="grid-4">
          <kb-kpi titre="Moyenne" [valeur]="b.moyenne === null ? '—' : nb(b.moyenne) + ' / 20'" [detail]="b.periode.libelle" [ton]="b.moyenne !== null && b.moyenne < 10 ? 'alerte' : 'succes'" />
          <kb-kpi titre="Rang" [valeur]="b.rang + ' / ' + b.classe.effectif" [detail]="b.classe.nom" />
          <kb-kpi titre="Moyenne de la classe" [valeur]="b.moyenneClasse === null ? '—' : nb(b.moyenneClasse)" />
          <kb-kpi titre="Mention proposée" [valeur]="b.mentionProposee || '—'" />
        </div>
        @if (b.matieresBloquees.length) { <kb-bandeau>Composition manquante : {{ b.matieresBloquees.join(', ') }}.</kb-bandeau> }
        <section class="card">
          <div class="cluster" style="justify-content:space-between;margin-bottom:8px">
            <h2 class="h" style="margin:0">Notes · {{ b.periode.libelle }}</h2>
            <span class="cluster"><kb-statut [libelle]="etape().libelle" [ton]="etape().ton" />
              <a class="btn sm p" [routerLink]="['/', b.classe.cycle, 'bulletins', b.classe.id, b.eleve.id]" [queryParams]="{ periode: b.periode.id }">Voir le bulletin</a></span>
          </div>
          <table class="tbl">
            <thead><tr><th>Matière</th><th class="num">Coef.</th><th class="num">Moy. classe</th><th class="num">Composition</th><th class="num">Moyenne</th><th>Appréciation</th></tr></thead>
            <tbody>
              @for (l of b.lignes; track l.matiere) {
                <tr><td><strong>{{ l.matiere }}</strong></td><td class="num">{{ l.coefficient }}</td><td class="num">{{ n(l.moyenneClasseEleve) }}</td><td class="num">{{ n(l.composition) }}</td><td class="num"><strong>{{ n(l.moyenne) }}</strong></td><td>{{ l.appreciation }}</td></tr>
              }
            </tbody>
          </table>
        </section>
      </div>
    } @else if (erreur()) { <div class="page"><kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau></div> }
    @else if (vide()) { <div class="page"><div class="card"><kb-etat-vide icone="info" titre="Pas encore de résultats" texte="Les notes de la période n'ont pas encore été saisies." /></div></div> }
  `,
})
export class OngletScolarite {
  private readonly api = inject(BulletinsApi);
  private readonly store = inject(FicheEleve);
  readonly b = signal<BulletinDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly vide = signal(false);
  readonly nb = (v: number) => formaterNombre(v, 2);
  readonly n = (v: number | null) => (v === null ? '—' : formaterNombre(v, 2));
  readonly etape = () => ETAPES_BULLETIN[this.b()?.etape ?? 1];
  readonly prescolaire = computed(() => ['creche', 'maternelle'].includes(this.store.classe()?.cycle ?? ''));

  constructor() {
    effect(() => {
      const e = this.store.eleve();
      if (!e || this.prescolaire()) return;
      untracked(() =>
        this.api.eleve(e.id).subscribe({
          next: (b) => {
            this.b.set(b);
            this.vide.set(!b.lignes.length);
          },
          error: (err) => {
            if (err?.status === 404) this.vide.set(true);
            else this.erreur.set(err?.error?.message ?? 'Résultats indisponibles');
          },
        }),
      );
    });
  }
}
