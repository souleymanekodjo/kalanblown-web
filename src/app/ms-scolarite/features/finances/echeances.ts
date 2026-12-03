import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CelluleDef, ColonneTable, DataTable, PastilleFiltre } from '@shared/ui/data-table';
import { Bandeau, CyclePastille } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate, formaterMontant, formaterTelephone } from '@shared/utils/format';
import { FinancesApi } from '../../data-access/api/finances-api';
import { FinancesEtat, espaceDeRoute } from '../../data-access/stores/finances-etat';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { libelleCycle } from '../../util-modeles/cycles';
import { ImpayeDto, PaiementLigneDto } from '../../util-modeles/dto';
import { ModalePaiement } from '../../ui/modale-paiement';
import { ModaleRecu } from '../../ui/modale-recu';

/** Échéances échues et impayés par élève, avec relance SMS et encaissement direct (SFD § 5.13). */
@Component({
  selector: 'kb-finance-echeances',
  imports: [DataTable, CelluleDef, CyclePastille, RouterLink, ModalePaiement, ModaleRecu, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.num { font-variant-numeric: tabular-nums; } .retard { color: var(--kb-danger); font-weight: 600; }`,
  template: `
    @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
    <kb-data-table [lignes]="liste()" [colonnes]="colonnes" [cle]="cle" legende="Impayés" placeholder="Élève, famille, classe" [texteRecherche]="texte" [pastilles]="pastilles" exportNom="impayes" [etatCle]="'impayes-' + espace()" videTitre="Aucun impayé">
      <ng-template kbCellule="eleve" let-i><a [routerLink]="['/', espace(), 'eleves', i.eleveId, 'finances']"><strong>{{ i.eleveNom }}</strong></a><span class="k" style="display:block">{{ i.classeNom }}</span></ng-template>
      <ng-template kbCellule="cycle" let-i>@if (i.cycle) { <kb-cycle [code]="i.cycle" [libelle]="cyc(i.cycle)" /> }</ng-template>
      <ng-template kbCellule="payeur" let-i>{{ i.payeur }}<span class="k" style="display:block">{{ tel(i.telephone) }}</span></ng-template>
      <ng-template kbCellule="reste" let-i><strong class="num">{{ montant(i.reste, false) }}</strong></ng-template>
      <ng-template kbCellule="retard" let-i><span [class.retard]="i.joursRetard > 15">{{ i.joursRetard }} j</span><span class="k" style="display:block">depuis le {{ date(i.plusAncienne) }}</span></ng-template>
      <ng-template kbCellule="relance" let-i>{{ i.derniereRelance ? date(i.derniereRelance) : '—' }}</ng-template>
      <ng-template kbCellule="action" let-i>
        @if (peutGerer()) {
          <span class="cluster" style="flex-wrap:nowrap">
            <button type="button" class="btn sm" (click)="relancer(i)">Relancer</button>
            <button type="button" class="btn sm p" (click)="encaisser.set(i.eleveId)">Encaisser</button>
          </span>
        }
      </ng-template>
    </kb-data-table>
    @if (encaisser(); as id) { <kb-modale-paiement [eleveId]="id" (fermer)="encaisser.set(null)" (termine)="etat.modifie()" (recu)="recu.set($event.id); encaisser.set(null)" /> }
    @if (recu(); as id) { <kb-modale-recu [paiementId]="id" (fermer)="recu.set(null)" /> }
  `,
})
export class FinanceEcheances {
  private readonly api = inject(FinancesApi);
  private readonly toasts = inject(Toasts);
  readonly etat = inject(FinancesEtat);
  private readonly utilisateur = inject(Utilisateur);
  readonly espace = espaceDeRoute();
  readonly liste = signal<ImpayeDto[]>([]);
  readonly encaisser = signal<string | null>(null);
  readonly recu = signal<string | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly montant = formaterMontant;
  readonly date = formaterDate;
  readonly tel = formaterTelephone;
  readonly cyc = (c: string) => libelleCycle(c);
  readonly peutGerer = () => this.utilisateur.peut('finances', 'gerer');
  readonly cle = (i: ImpayeDto) => i.eleveId;
  readonly texte = (i: ImpayeDto) => `${i.eleveNom} ${i.classeNom} ${i.payeur}`;
  readonly pastilles: PastilleFiltre<ImpayeDto>[] = [
    { cle: 'retard', libelle: 'En retard (+15 j)', test: (i) => i.joursRetard > 15 },
    { cle: 'jamais', libelle: 'Jamais relancés', test: (i) => !i.derniereRelance },
  ];
  readonly colonnes: ColonneTable<ImpayeDto>[] = [
    { cle: 'eleve', titre: 'Élève', tri: (i) => i.eleveNom, texte: (i) => `${i.eleveNom} ${i.classeNom}`, fixe: true },
    { cle: 'cycle', titre: 'Cycle', tri: (i) => i.cycle, texte: (i) => (i.cycle ? libelleCycle(i.cycle) : '') },
    { cle: 'payeur', titre: 'Payeur', texte: (i) => `${i.payeur} ${i.telephone}` },
    { cle: 'lignes', titre: 'Échéances', align: 'droite', tri: (i) => i.nbLignes, texte: (i) => String(i.nbLignes) },
    { cle: 'reste', titre: 'Reste dû (F CFA)', align: 'droite', tri: (i) => i.reste, texte: (i) => String(i.reste), export: (i) => i.reste },
    { cle: 'retard', titre: 'Retard', tri: (i) => i.joursRetard, texte: (i) => `${i.joursRetard} jours` },
    { cle: 'relance', titre: 'Dernière relance', tri: (i) => i.derniereRelance ?? '', texte: (i) => (i.derniereRelance ? formaterDate(i.derniereRelance) : '') },
    { cle: 'action', titre: '', fixe: true, sansExport: true },
  ];

  constructor() {
    effect(() => {
      const e = this.espace();
      this.etat.version();
      untracked(() => this.api.impayes(e).subscribe((l) => this.liste.set(l)));
    });
  }

  relancer(i: ImpayeDto): void {
    this.erreur.set(null);
    this.api.relancer([i.eleveId]).subscribe({
      next: (x) => {
        this.etat.modifie();
        this.toasts.succes(x.envoyees ? 'Relance envoyée par SMS' : 'Aucun responsable à relancer');
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
}
export type { PaiementLigneDto };
