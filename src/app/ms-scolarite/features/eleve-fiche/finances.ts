import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { imprimer } from '@shared/export/export';
import { Modale } from '@shared/ui/modale';
import { Bandeau, EtatVide, Kpi, Progress, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate, formaterMontant } from '@shared/utils/format';
import { FinancesApi } from '../../data-access/api/finances-api';
import { FicheEleve } from '../../data-access/stores/fiche-eleve';
import { EcheancierEleveDto, LigneEcheancierDto } from '../../util-modeles/dto';
import { MODES_PAIEMENT, STATUTS_LIGNE, STATUTS_PAIEMENT } from '../../util-modeles/libelles';
import { ModalePaiement } from '../../ui/modale-paiement';
import { ModaleRecu } from '../../ui/modale-recu';

/** Onglet « Finances » de la fiche élève : échéancier, historique des paiements, encaissement, remise (SFD § 5.13). */
@Component({
  selector: 'kb-fiche-finances',
  imports: [Kpi, Statut, Progress, EtatVide, Bandeau, Modale, FormsModule, ModalePaiement, ModaleRecu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .tete { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 8px; }
    .num { font-variant-numeric: tabular-nums; text-align: right; } .ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; }
    .remise { color: var(--kb-succes); font-size: 12px; display: block; }
  `,
  template: `
    @if (d(); as d) {
      <div class="page">
        <div class="grid-4">
          <kb-kpi titre="Total de l'année" [valeur]="montant(d.total)" detail="scolarité, cantine, transport" />
          <kb-kpi titre="Déjà payé" [valeur]="montant(d.paye)" [detail]="d.pourcentPaye + ' %'" ton="succes" />
          <kb-kpi titre="Reste à payer" [valeur]="montant(d.reste)" [detail]="d.prochaine ? 'dont ' + montant(d.prochaine.montant) + ' avant le ' + date(d.prochaine.date) : 'Soldé'" />
          <kb-kpi titre="Retard" [valeur]="montant(d.retard)" [detail]="d.retard ? 'à régler au plus vite' : 'aucun impayé'" [ton]="d.retard ? 'danger' : 'succes'" />
        </div>
        <kb-progress [pourcent]="d.pourcentPaye" />
        <section class="card zone-impression">
          <div class="tete">
            <h2 class="h" style="margin:0">Échéancier 2026-2027</h2>
            <span class="cluster">
              <button type="button" class="btn" (click)="imprimer()">Imprimer l'échéancier</button>
              @if (d.peutEncaisser && d.reste > 0) { <button type="button" class="btn p" (click)="paiement.set(true)">Enregistrer un paiement</button> }
            </span>
          </div>
          <div style="overflow-x:auto">
            <table class="tbl">
              <thead><tr><th>Libellé</th><th>Échéance</th><th class="num">Montant (F CFA)</th><th class="num">Payé</th><th>Statut</th>@if (d.peutRemise) { <th></th> }</tr></thead>
              <tbody>
                @for (l of d.lignes; track l.id) {
                  <tr>
                    <td>{{ l.libelle }}@if (l.remise) { <span class="remise">Remise {{ montant(l.remise) }} · {{ l.motifRemise }}</span> }</td>
                    <td>{{ date(l.echeance) }}</td>
                    <td class="num">{{ montant(l.montant - l.remise, false) }}</td>
                    <td class="num">{{ montant(l.paye, false) }}</td>
                    <td><kb-statut [libelle]="st(l).libelle" [ton]="st(l).ton" /></td>
                    @if (d.peutRemise) { <td>@if (l.reste > 0) { <button type="button" class="btn sm" (click)="ouvrirRemise(l)">Remise</button> }</td> }
                  </tr>
                } @empty { <tr><td colspan="6"><kb-etat-vide icone="finances" titre="Aucune échéance" texte="Aucun frais n'est rattaché à cet élève." /></td></tr> }
              </tbody>
            </table>
          </div>
        </section>
        <section class="card">
          <h2 class="h">Historique des paiements</h2>
          <div style="overflow-x:auto">
            <table class="tbl">
              <thead><tr><th>Date</th><th>Référence</th><th>Motif</th><th>Mode</th><th>Encaissé par</th><th class="num">Montant (F CFA)</th><th>Statut</th><th>Reçu</th></tr></thead>
              <tbody>
                @for (p of d.paiements; track p.id) {
                  <tr>
                    <td>{{ date(p.dateHeure) }}</td><td><code>{{ p.reference }}</code></td><td>{{ p.motif }}</td><td>{{ modes[p.mode] }}</td><td>{{ p.encaissePar }}</td>
                    <td class="num"><strong>{{ montant(p.montant, false) }}</strong></td>
                    <td><kb-statut [libelle]="stp[p.statut].libelle" [ton]="stp[p.statut].ton" /></td>
                    <td>@if (p.statut === 'valide' || p.statut === 'annule') { <button type="button" class="btn sm" (click)="recu.set(p.id)">PDF</button> }</td>
                  </tr>
                } @empty { <tr><td colspan="8"><span class="k">Aucun paiement enregistré.</span></td></tr> }
              </tbody>
            </table>
          </div>
        </section>
      </div>
      @if (paiement()) { <kb-modale-paiement [eleveId]="d.eleveId" (fermer)="paiement.set(false)" (termine)="version.update(v => v + 1)" (recu)="recu.set($event.id); paiement.set(false)" /> }
      @if (recu(); as id) { <kb-modale-recu [paiementId]="id" (fermer)="recu.set(null)" /> }
      @if (remise(); as l) {
        <kb-modale [titre]="'Remise · ' + l.libelle" (fermer)="remise.set(null)">
          <p class="k">Reste dû sur cette échéance : {{ montant(l.reste) }}. La remise est tracée dans le journal d'audit.</p>
          <label class="ch">Montant de la remise (F CFA)<input class="inp" type="number" min="1" name="remise" [ngModel]="montantRemise()" (ngModelChange)="montantRemise.set($event)" /></label>
          <label class="ch">Motif (obligatoire)<input class="inp" name="motif" [ngModel]="motif()" (ngModelChange)="motif.set($event)" /></label>
          @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
          <div kbPied><button type="button" class="btn" (click)="remise.set(null)">Annuler</button><button type="button" class="btn p" (click)="accorder(l)">Accorder la remise</button></div>
        </kb-modale>
      }
    } @else if (erreurChargement()) {
      <div class="page"><kb-bandeau ton="danger">{{ erreurChargement() }}</kb-bandeau></div>
    }
  `,
})
export class OngletFinances {
  private readonly api = inject(FinancesApi);
  private readonly fiche = inject(FicheEleve);
  private readonly toasts = inject(Toasts);
  readonly d = signal<EcheancierEleveDto | null>(null);
  readonly erreurChargement = signal<string | null>(null);
  readonly paiement = signal(false);
  readonly recu = signal<string | null>(null);
  readonly remise = signal<LigneEcheancierDto | null>(null);
  readonly montantRemise = signal<number | null>(null);
  readonly motif = signal('');
  readonly erreur = signal<string | null>(null);
  readonly version = signal(0);
  readonly montant = formaterMontant;
  readonly date = formaterDate;
  readonly modes: Record<string, string> = MODES_PAIEMENT;
  readonly stp = STATUTS_PAIEMENT;
  readonly st = (l: LigneEcheancierDto) => STATUTS_LIGNE[l.statut];
  readonly imprimer = () => imprimer(true);

  constructor() {
    effect(() => {
      const id = this.fiche.eleve()?.id;
      this.version();
      if (id) untracked(() => this.api.eleve(id).subscribe({ next: (x) => this.d.set(x), error: (e) => this.erreurChargement.set(messageErreur(e)) }));
    });
  }

  ouvrirRemise(l: LigneEcheancierDto): void {
    this.montantRemise.set(l.reste);
    this.motif.set('');
    this.erreur.set(null);
    this.remise.set(l);
  }
  accorder(l: LigneEcheancierDto): void {
    this.api.remise(l.id, Number(this.montantRemise()), this.motif()).subscribe({
      next: (x) => {
        this.d.set(x);
        this.remise.set(null);
        this.toasts.succes('Remise accordée');
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
}
