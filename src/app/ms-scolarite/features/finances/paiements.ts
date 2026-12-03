import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import { CelluleDef, ColonneTable, DataTable, PastilleFiltre } from '@shared/ui/data-table';
import { Modale } from '@shared/ui/modale';
import { Bandeau, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { FormsModule } from '@angular/forms';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate, formaterMontant } from '@shared/utils/format';
import { FinancesApi } from '../../data-access/api/finances-api';
import { FinancesEtat, espaceDeRoute } from '../../data-access/stores/finances-etat';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { CaisseDto, PaiementLigneDto } from '../../util-modeles/dto';
import { MODES_PAIEMENT, STATUTS_PAIEMENT } from '../../util-modeles/libelles';
import { ModaleRecu } from '../../ui/modale-recu';

/** Liste des paiements du mois et caisse du jour (SFD § 5.13). */
@Component({
  selector: 'kb-finance-paiements',
  imports: [DataTable, CelluleDef, Statut, Modale, ModaleRecu, FormsModule, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .caisse { display: flex; flex-wrap: wrap; gap: 8px 24px; align-items: center; justify-content: space-between; }
    .caisse .vals { display: flex; gap: 24px; flex-wrap: wrap; } .caisse .vals div { display: flex; flex-direction: column; } .caisse b { font-size: 16px; font-variant-numeric: tabular-nums; }
    .ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; }
    .num { font-variant-numeric: tabular-nums; } code { white-space: nowrap; }
  `,
  template: `
    @if (caisse(); as c) {
      <section class="card caisse" aria-label="Caisse du jour">
        <div>
          <h2 class="h" style="margin:0 0 4px">Caisse du {{ date(c.date) }}</h2>
          @if (c.session; as s) {
            <span class="k">{{ s.clotureeLe ? 'Clôturée à ' + s.clotureeLe.slice(11, 16) : 'Ouverte à ' + s.ouverteLe.slice(11, 16) }} · {{ s.caissier }}</span>
          } @else { <span class="k">Aucune caisse ouverte : les espèces ne peuvent pas être encaissées.</span> }
        </div>
        @if (c.session; as s) {
          <div class="vals">
            <div><span class="k">Fond initial</span><b>{{ montant(s.fondInitial) }}</b></div>
            <div><span class="k">Espèces encaissées</span><b>{{ montant(c.encaisseEspeces) }}</b></div>
            <div><span class="k">Attendu en caisse</span><b>{{ montant(c.especesAttendues) }}</b></div>
            @if (s.clotureeLe) { <div><span class="k">Comptées · écart</span><b>{{ montant(s.especesComptees) }} · {{ montant(s.ecart) }}</b></div> }
          </div>
        }
        <span class="cluster">
          @if (c.peutOuvrir) { <button type="button" class="btn" (click)="ouvrirCaisse()">Ouvrir la caisse</button> }
          @if (c.session && !c.session.clotureeLe && c.peutCloturer) { <button type="button" class="btn" (click)="cloturerCaisse()">Clôturer la caisse</button> }
        </span>
      </section>
    }
    <kb-data-table [lignes]="liste()" [colonnes]="colonnes" [cle]="cle" legende="Paiements" placeholder="Élève, référence, motif" [texteRecherche]="texte" [pastilles]="pastilles" exportNom="paiements" [etatCle]="'paiements-' + espace()" videTitre="Aucun paiement">
      <ng-template kbCellule="date" let-p>{{ date(p.dateHeure) }}</ng-template>
      <ng-template kbCellule="ref" let-p><code>{{ p.reference }}</code></ng-template>
      <ng-template kbCellule="eleve" let-p><strong>{{ p.eleveNom }}</strong><span class="k" style="display:block">{{ p.classeNom }}</span></ng-template>
      <ng-template kbCellule="montant" let-p><strong class="num">{{ montant(p.montant, false) }}</strong></ng-template>
      <ng-template kbCellule="statut" let-p><kb-statut [libelle]="st(p).libelle" [ton]="st(p).ton" /></ng-template>
      <ng-template kbCellule="action" let-p>
        <span class="cluster" style="flex-wrap:nowrap">
        @if (p.statut === 'valide' || p.statut === 'annule') { <button type="button" class="btn sm" (click)="recu.set(p.id)">Reçu</button> }
        @if (p.statut === 'valide' && peutAnnuler()) { <button type="button" class="btn sm" (click)="annulation.set(p); motif.set(''); erreur.set(null)">Annuler</button> }
        </span>
      </ng-template>
    </kb-data-table>

    @if (recu(); as id) { <kb-modale-recu [paiementId]="id" (fermer)="recu.set(null)" /> }

    @if (annulation(); as p) {
      <kb-modale [titre]="'Annuler le paiement ' + p.reference" (fermer)="annulation.set(null)">
        <p>Paiement de <strong>{{ montant(p.montant) }}</strong> pour {{ p.eleveNom }}. Les échéances concernées redeviennent dues et un contre-reçu est émis.</p>
        <label class="ch">Motif de l'annulation (obligatoire)<input class="inp" name="motif" [ngModel]="motif()" (ngModelChange)="motif.set($event)" /></label>
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        <div kbPied><button type="button" class="btn" (click)="annulation.set(null)">Retour</button><button type="button" class="btn p" (click)="annuler(p)">Annuler le paiement</button></div>
      </kb-modale>
    }

    @if (modaleCaisse(); as m) {
      <kb-modale [titre]="m === 'ouvrir' ? 'Ouvrir la caisse' : 'Clôturer la caisse'" (fermer)="modaleCaisse.set(null)">
        @if (m === 'ouvrir') {
          <label class="ch">Fond de caisse (F CFA)<input class="inp" type="number" min="0" name="fond" [ngModel]="nombreSaisi()" (ngModelChange)="nombreSaisi.set($event)" /></label>
        } @else {
          <p>Espèces attendues en caisse : <strong>{{ montant(caisse()!.especesAttendues) }}</strong></p>
          <label class="ch">Espèces comptées (F CFA)<input class="inp" type="number" min="0" name="comptees" [ngModel]="nombreSaisi()" (ngModelChange)="nombreSaisi.set($event)" /></label>
          <label class="ch">Commentaire (obligatoire en cas d'écart)<input class="inp" name="commentaire" [ngModel]="motif()" (ngModelChange)="motif.set($event)" /></label>
        }
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        <div kbPied><button type="button" class="btn" (click)="modaleCaisse.set(null)">Annuler</button><button type="button" class="btn p" (click)="validerCaisse(m)">{{ m === 'ouvrir' ? 'Ouvrir' : 'Clôturer' }}</button></div>
      </kb-modale>
    }
  `,
})
export class FinancePaiements {
  private readonly api = inject(FinancesApi);
  private readonly toasts = inject(Toasts);
  private readonly etat = inject(FinancesEtat);
  private readonly utilisateur = inject(Utilisateur);
  readonly espace = espaceDeRoute();
  readonly liste = signal<PaiementLigneDto[]>([]);
  readonly caisse = signal<CaisseDto | null>(null);
  readonly recu = signal<string | null>(null);
  readonly annulation = signal<PaiementLigneDto | null>(null);
  readonly modaleCaisse = signal<'ouvrir' | 'cloturer' | null>(null);
  readonly motif = signal('');
  readonly nombreSaisi = signal<number | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly montant = formaterMontant;
  readonly date = formaterDate;
  readonly st = (p: PaiementLigneDto) => STATUTS_PAIEMENT[p.statut];
  readonly peutAnnuler = () => this.utilisateur.permission('finances.annuler');
  readonly cle = (p: PaiementLigneDto) => p.id;
  readonly texte = (p: PaiementLigneDto) => `${p.eleveNom} ${p.reference} ${p.motif} ${p.payeur}`;
  readonly pastilles: PastilleFiltre<PaiementLigneDto>[] = [
    { cle: 'especes', libelle: 'Espèces', test: (p) => p.mode === 'especes' },
    { cle: 'mm', libelle: 'Mobile Money', test: (p) => p.mode === 'orange_money' || p.mode === 'moov_money' },
    { cle: 'virement', libelle: 'Virement', test: (p) => p.mode === 'virement' },
    { cle: 'cours', libelle: 'En cours', test: (p) => p.statut === 'en_cours' },
    { cle: 'annule', libelle: 'Annulés', test: (p) => p.statut === 'annule' || p.statut === 'expire' },
  ];
  readonly colonnes: ColonneTable<PaiementLigneDto>[] = [
    { cle: 'date', titre: 'Date', tri: (p) => p.dateHeure, texte: (p) => formaterDate(p.dateHeure) },
    { cle: 'ref', titre: 'Référence', tri: (p) => p.reference, texte: (p) => p.reference },
    { cle: 'eleve', titre: 'Élève', tri: (p) => p.eleveNom, texte: (p) => `${p.eleveNom} ${p.classeNom}`, fixe: true },
    { cle: 'motif', titre: 'Motif', texte: (p) => p.motif },
    { cle: 'mode', titre: 'Mode', tri: (p) => p.mode, texte: (p) => MODES_PAIEMENT[p.mode] },
    { cle: 'par', titre: 'Encaissé par', texte: (p) => p.encaissePar },
    { cle: 'montant', titre: 'Montant (F CFA)', align: 'droite', tri: (p) => p.montant, texte: (p) => String(p.montant), export: (p) => p.montant },
    { cle: 'statut', titre: 'Statut', tri: (p) => p.statut, texte: (p) => STATUTS_PAIEMENT[p.statut].libelle },
    { cle: 'action', titre: 'Reçu', fixe: true, sansExport: true },
  ];

  constructor() {
    effect(() => {
      const e = this.espace();
      this.etat.version();
      untracked(() => {
        this.api.paiements(e).subscribe((l) => this.liste.set(l));
        this.api.caisse().subscribe({ next: (c) => this.caisse.set(c), error: () => this.caisse.set(null) });
      });
    });
  }

  annuler(p: PaiementLigneDto): void {
    this.api.annuler(p.id, this.motif()).subscribe({
      next: () => {
        this.annulation.set(null);
        this.etat.modifie();
        this.toasts.succes('Paiement annulé, contre-reçu émis');
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  ouvrirCaisse(): void {
    this.nombreSaisi.set(50000);
    this.erreur.set(null);
    this.modaleCaisse.set('ouvrir');
  }
  cloturerCaisse(): void {
    this.nombreSaisi.set(this.caisse()?.especesAttendues ?? 0);
    this.motif.set('');
    this.erreur.set(null);
    this.modaleCaisse.set('cloturer');
  }
  validerCaisse(m: 'ouvrir' | 'cloturer'): void {
    const n = Number(this.nombreSaisi());
    const obs = m === 'ouvrir' ? this.api.ouvrirCaisse(n) : this.api.cloturerCaisse(n, this.motif());
    obs.subscribe({
      next: (c) => {
        this.caisse.set(c);
        this.modaleCaisse.set(null);
        this.toasts.succes(m === 'ouvrir' ? 'Caisse ouverte' : 'Caisse clôturée');
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
}
