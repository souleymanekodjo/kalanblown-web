import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { imprimer } from '@shared/export/export';
import { Bandeau, PageHeader } from '@shared/ui/petits-composants';
import { formaterDate } from '@shared/utils/format';
import { retourArriere } from '@shared/utils/retour';
import { FicheEleve } from '../../data-access/stores/fiche-eleve';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { Referentiel } from '../../data-access/stores/referentiel';

/** Aperçu imprimable du certificat de scolarité. */
@Component({
  selector: 'kb-certificat',
  imports: [Bandeau, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .card {
      overflow-wrap: anywhere;
    }
  `,
  template: `
    @if (f(); as fi) {
      <kb-page-header [titre]="'Certificat de scolarité'">
        <button type="button" class="btn" (click)="retour()">Retour</button>
      </kb-page-header>
      <div class="page etroite">
        <section class="card">
          <div
            class="zone-impression"
            style="padding:clamp(4px, 3vw, 32px);font-family:var(--kb-police)"
          >
            <h1 style="text-align:center;margin:0 0 4px">Certificat de scolarité</h1>
            <p style="text-align:center;color:var(--kb-texte-3);margin:0">
              {{ etablissement()?.nom }}
            </p>
            <p style="margin-top:36px;line-height:1.9">
              La direction certifie que <strong>{{ fi.eleve.prenom }} {{ fi.eleve.nom }}</strong
              >, né(e) le {{ date(fi.eleve.dateNaissance) }} à {{ fi.eleve.lieuNaissance }},
              matricule <strong>{{ fi.eleve.matricule }}</strong>, est régulièrement inscrit(e) en
              <strong>{{ fi.classe?.nom ?? '—' }}</strong> pour l'année scolaire
              {{ annee()?.libelle }}.
            </p>
            <p style="margin-top:48px">Fait le {{ date(aujourdhui()) }}</p>
            <p style="margin-top:48px">La direction</p>
          </div>
        </section>
        <div class="actions-form">
          <button type="button" class="btn p" (click)="imprimerCertificat()">Imprimer</button>
        </div>
      </div>
    } @else if (store.erreur()) {
      <div class="page">
        <kb-bandeau ton="danger">{{ store.erreur() }}</kb-bandeau>
      </div>
    }
  `,
})
export class Certificat {
  readonly id = input.required<string>();
  protected readonly store = inject(FicheEleve);
  private readonly referentiel = inject(Referentiel);
  private readonly espace = espaceDeRoute();
  private readonly revenir = retourArriere();
  readonly retour = () => this.revenir(['/', this.espace(), 'eleves', this.id(), 'documents']);
  readonly f = computed(() =>
    this.store.fiche()?.eleve.id === this.id() ? this.store.fiche() : null,
  );
  readonly date = formaterDate;
  readonly etablissement = this.referentiel.etablissement;
  readonly annee = this.referentiel.annee;
  readonly aujourdhui = this.referentiel.aujourdhui;

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.store.charger(id));
    });
  }

  imprimerCertificat(): void {
    imprimer(true);
  }
}
