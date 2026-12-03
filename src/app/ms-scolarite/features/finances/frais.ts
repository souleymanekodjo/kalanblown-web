import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CelluleDef, ColonneTable, DataTable } from '@shared/ui/data-table';
import { Modale } from '@shared/ui/modale';
import { Bandeau, CyclePastille } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterMontant } from '@shared/utils/format';
import { FinancesApi } from '../../data-access/api/finances-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { libelleCycle } from '../../util-modeles/cycles';
import { FraisDto } from '../../util-modeles/dto';
import { TYPES_FRAIS } from '../../util-modeles/libelles';
import { TypeFrais } from '../../util-modeles/modeles';

/** Grille des frais par cycle et niveau ; seule la direction modifie un montant (SFD § 5.13). */
@Component({
  selector: 'kb-finance-frais',
  imports: [DataTable, CelluleDef, CyclePastille, Modale, FormsModule, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; } .num { font-variant-numeric: tabular-nums; }`,
  template: `
    <kb-data-table [lignes]="liste()" [colonnes]="colonnes" [cle]="cle" legende="Grille des frais" placeholder="Libellé, niveau" [texteRecherche]="texte" exportNom="grille-frais" [etatCle]="'frais-' + espace()" videTitre="Aucun frais">
      <ng-template kbCellule="cycle" let-f><kb-cycle [code]="f.cycle" [libelle]="cyc(f.cycle)" /></ng-template>
      <ng-template kbCellule="montant" let-f><strong class="num">{{ montant(f.montant, false) }}</strong></ng-template>
      <ng-template kbCellule="action" let-f>@if (peutModifier()) { <button type="button" class="btn sm" (click)="edition.set(f); valeur.set(f.montant); erreur.set(null)">Modifier</button> }</ng-template>
    </kb-data-table>
    @if (edition(); as f) {
      <kb-modale [titre]="f.libelle" (fermer)="edition.set(null)">
        <p class="k">{{ f.niveaux }} · le nouveau montant s'applique aux échéanciers créés ensuite ; les échéanciers existants ne changent pas.</p>
        <label class="ch">Montant (F CFA)<input class="inp" type="number" min="0" name="montant" [ngModel]="valeur()" (ngModelChange)="valeur.set($event)" /></label>
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        <div kbPied><button type="button" class="btn" (click)="edition.set(null)">Annuler</button><button type="button" class="btn p" (click)="enregistrer(f)">Enregistrer</button></div>
      </kb-modale>
    }
  `,
})
export class FinanceFrais {
  private readonly api = inject(FinancesApi);
  private readonly toasts = inject(Toasts);
  private readonly utilisateur = inject(Utilisateur);
  readonly espace = espaceDeRoute();
  readonly liste = signal<FraisDto[]>([]);
  readonly edition = signal<FraisDto | null>(null);
  readonly valeur = signal<number | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly montant = formaterMontant;
  readonly cyc = (c: string) => libelleCycle(c);
  readonly peutModifier = () => this.utilisateur.peut('finances', 'gerer', 'global');
  readonly cle = (f: FraisDto) => f.id;
  readonly texte = (f: FraisDto) => `${f.libelle} ${f.niveaux} ${f.type}`;
  readonly colonnes: ColonneTable<FraisDto>[] = [
    { cle: 'libelle', titre: 'Libellé', tri: (f) => f.libelle, texte: (f) => f.libelle, fixe: true },
    { cle: 'type', titre: 'Type', tri: (f) => f.type, texte: (f) => TYPES_FRAIS[f.type as TypeFrais] ?? f.type },
    { cle: 'cycle', titre: 'Cycle', tri: (f) => f.cycle, texte: (f) => libelleCycle(f.cycle) },
    { cle: 'niveaux', titre: 'Niveaux', texte: (f) => f.niveaux },
    { cle: 'montant', titre: 'Montant (F CFA)', align: 'droite', tri: (f) => f.montant, texte: (f) => String(f.montant), export: (f) => f.montant },
    { cle: 'periodicite', titre: 'Périodicité', texte: (f) => f.periodicite },
    { cle: 'echeances', titre: 'Échéances', texte: (f) => f.echeances },
    { cle: 'optionnel', titre: 'Option', texte: (f) => (f.optionnel ? 'Optionnel' : 'Obligatoire') },
    { cle: 'action', titre: '', fixe: true, sansExport: true },
  ];

  constructor() {
    effect(() => {
      const e = this.espace();
      untracked(() => this.api.frais(e).subscribe((l) => this.liste.set(l)));
    });
  }

  enregistrer(f: FraisDto): void {
    this.api.modifierFrais(f.id, Number(this.valeur())).subscribe({
      next: () => {
        this.liste.update((l) => l.map((x) => (x.id === f.id ? { ...x, montant: Number(this.valeur()) } : x)));
        this.edition.set(null);
        this.toasts.succes('Montant mis à jour');
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
}
