import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Bandeau, EtatVide, Kpi, PageHeader, Progress } from '@shared/ui/petits-composants';
import { imprimer } from '@shared/export/export';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { PrescolaireApi } from '../../data-access/api/prescolaire-api';
import { DeveloppementClasseDto, LigneDeveloppementDto } from '../../util-modeles/dto';
import { NiveauDeveloppement } from '../../util-modeles/modeles';

const NIVEAUX: { v: NiveauDeveloppement; l: string }[] = [
  { v: 'acquis', l: 'Acquis' },
  { v: 'en_cours', l: 'En cours' },
  { v: 'a_renforcer', l: 'À renforcer' },
];

/** Développement de l'enfant : crèche (journal et développement) et carnet de la maternelle, par domaine sans note (SFD § 5.10). */
@Component({
  selector: 'kb-grille-developpement',
  imports: [PageHeader, Kpi, Progress, Bandeau, EtatVide, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .zone-impression { break-before: avoid; } .a4 { break-after: page; padding: 8px; } .a4 td { white-space: normal; }
    .signatures { display: flex; justify-content: space-between; margin-top: 48px; }
    .zone { overflow-x: auto; } .tbl td, .tbl th { white-space: nowrap; }
    .niv { display: inline-flex; border: 1px solid var(--kb-bord-fort); border-radius: 10px; overflow: hidden; }
    .niv button { padding: 5px 9px; border: 0; background: var(--kb-surface); font: inherit; font-size: 12px; color: var(--kb-texte-2); cursor: pointer; border-right: 1px solid var(--kb-bord-fort); } .niv button:last-child { border-right: 0; }
    .niv button.acquis.on { background: var(--kb-succes-doux); color: var(--kb-succes); font-weight: 600; }
    .niv button.en_cours.on { background: var(--kb-info-doux); color: var(--kb-info); font-weight: 600; }
    .niv button.a_renforcer.on { background: var(--kb-alerte-doux); color: var(--kb-alerte); font-weight: 600; }
    .niv button:disabled { cursor: default; }
    .barre { display: flex; flex-wrap: wrap; max-width: 100%; gap: 8px; align-items: center; } .barre select.inp { width: auto; min-width: 180px; }
  `,
  template: `
    @if (d(); as d) {
      <kb-page-header class="no-print" [titre]="(cycle() === 'creche' ? 'Développement · ' : 'Carnet de développement · ') + d.classe.nom" [sousTitre]="d.periode.libelle + ' · ' + d.classe.effectif + ' enfants · ' + d.renseignes + ' carnets complets'">
        <div class="barre">
          @if (d.classes.length > 1) { <select class="inp" aria-label="Groupe" [ngModel]="d.classe.id" (ngModelChange)="classeId.set($event)">@for (c of d.classes; track c.id) { <option [value]="c.id">{{ c.nom }}</option> }</select> }
          @if (d.lignes.length) { <button type="button" class="btn" (click)="imprimerCarnets()">Imprimer les carnets (PDF)</button> }
          <select class="inp" aria-label="Période" [ngModel]="d.periode.id" (ngModelChange)="periode.set($event)">@for (p of d.periodes; track p.id) { <option [value]="p.id">{{ p.libelle }}</option> }</select>
        </div>
      </kb-page-header>
      <div class="zone-impression print-only">
        @for (l of d.lignes; track l.eleveId) {
          <article class="a4">
            <h2>Carnet de développement · {{ d.periode.libelle }}</h2>
            <p><strong>{{ l.nom }}</strong> · {{ d.classe.nom }}</p>
            <table class="tbl">
              <thead><tr><th>Domaine</th><th>Niveau</th><th>Observation</th></tr></thead>
              <tbody>
                @for (dom of d.domaines; track dom) {
                  <tr><td>{{ dom }}</td><td>{{ libelle(l.niveaux[dom]?.niveau) }}</td><td>{{ l.niveaux[dom]?.observation }}</td></tr>
                }
              </tbody>
            </table>
            <p class="signatures"><span>L'enseignant(e)</span><span>La direction</span><span>La famille</span></p>
          </article>
        }
      </div>
      <div class="page no-print">
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        <div class="grid-4">
          <kb-kpi titre="Carnets complets" [valeur]="d.renseignes + ' / ' + d.attendus" [ton]="d.renseignes < d.attendus ? 'alerte' : 'succes'" />
          <kb-kpi titre="Niveaux acquis" [valeur]="compte('acquis')" ton="succes" />
          <kb-kpi titre="En cours" [valeur]="compte('en_cours')" />
          <kb-kpi titre="À renforcer" [valeur]="compte('a_renforcer')" [ton]="compte('a_renforcer') ? 'alerte' : 'neutre'" />
        </div>
        <section class="card">
          <kb-progress [pourcent]="pourcent()" />
          <div class="zone" style="margin-top:12px">
            <table class="tbl" aria-label="Carnet de développement">
              <thead><tr><th>Élève</th>@for (dom of d.domaines; track dom) { <th>{{ dom }}</th> }</tr></thead>
              <tbody>
                @for (l of d.lignes; track l.eleveId) {
                  <tr>
                    <td><strong>{{ l.nom }}</strong></td>
                    @for (dom of d.domaines; track dom) {
                      <td>
                        <span class="niv" role="group" [attr.aria-label]="dom + ' ' + l.nom">
                          @for (n of niveaux; track n.v) { <button type="button" [class]="n.v" [class.on]="l.niveaux[dom]?.niveau === n.v" [disabled]="!d.peutSaisir" (click)="noter(l, dom, n.v)">{{ n.l }}</button> }
                        </span>
                      </td>
                    }
                  </tr>
                } @empty { <tr><td [attr.colspan]="d.domaines.length + 1"><kb-etat-vide icone="eleves" titre="Aucun enfant" texte="Ce groupe n'a pas encore d'enfant inscrit." /></td></tr> }
              </tbody>
            </table>
          </div>
          <p class="k">Évaluation par domaine, sans note. Les carnets complets sont visibles par les familles. Cliquer sur un niveau pour l'enregistrer.</p>
        </section>
      </div>
    }
  `,
})
export class GrilleDeveloppement {
  /** Fourni par `data` de la route : crèche ou maternelle. */
  readonly cycle = input<'creche' | 'maternelle'>('creche');
  private readonly api = inject(PrescolaireApi);
  readonly d = signal<DeveloppementClasseDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly classeId = signal<string | undefined>(undefined);
  readonly periode = signal<string | undefined>(undefined);
  readonly niveaux = NIVEAUX;
  readonly compte = (n: NiveauDeveloppement) => this.d()?.lignes.reduce((s, l) => s + Object.values(l.niveaux).filter((x) => x?.niveau === n).length, 0) ?? 0;
  readonly pourcent = computed(() => {
    const d = this.d();
    return d && d.attendus ? Math.round((d.renseignes / d.attendus) * 100) : 0;
  });

  constructor() {
    effect(() => {
      const c = this.cycle();
      const id = this.classeId();
      const p = this.periode();
      untracked(() => this.api.developpement(c, id, p).subscribe({ next: (d) => this.d.set(d), error: (e) => this.erreur.set(messageErreur(e)) }));
    });
  }
  libelle(n: NiveauDeveloppement | undefined): string {
    return NIVEAUX.find((x) => x.v === n)?.l ?? 'Non évalué';
  }
  imprimerCarnets(): void {
    imprimer();
  }
  noter(l: LigneDeveloppementDto, domaine: string, niveau: NiveauDeveloppement): void {
    const d = this.d()!;
    this.erreur.set(null);
    this.api.noter({ eleveId: l.eleveId, periodeId: d.periode.id, domaine, niveau }).subscribe({ next: (r) => this.d.set(r), error: (e) => this.erreur.set(messageErreur(e)) });
  }
}
