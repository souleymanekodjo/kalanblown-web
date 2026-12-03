import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CelluleDef, ColonneTable, DataTable, PastilleFiltre } from '@shared/ui/data-table';
import { Bandeau, CyclePastille } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { ParametresApi } from '../../data-access/api/parametres-api';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { libelleCycle } from '../../util-modeles/cycles';
import { LigneNiveauDto } from '../../util-modeles/dto';

/** Cycles et niveaux : activation d'un niveau, effectifs, mode d'évaluation, examen de fin (SFD § 5.15). */
@Component({
  selector: 'kb-param-niveaux',
  imports: [DataTable, CelluleDef, CyclePastille, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.sw { appearance: none; width: 38px; height: 22px; border-radius: 999px; background: var(--kb-bord-fort); position: relative; cursor: pointer; border: 0; transition: background .15s; } .sw::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: var(--kb-blanc); transition: left .15s; } .sw:checked { background: var(--kb-primaire); } .sw:checked::after { left: 19px; } .sw:disabled { opacity: .5; cursor: not-allowed; }`,
  template: `
    <section class="card">
      <h2 class="h">Cycles et niveaux</h2>
      <p class="k">Désactiver un niveau masque ses modules, sans supprimer de données. Un niveau qui compte des élèves ne peut pas être désactivé.</p>
      @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
      <kb-data-table [lignes]="lignes()" [colonnes]="colonnes" [cle]="cle" legende="Niveaux" placeholder="Niveau" [texteRecherche]="texte" [pastilles]="pastilles" exportNom="niveaux" etatCle="param-niveaux">
        <ng-template kbCellule="cycle" let-n><kb-cycle [code]="n.cycle" [libelle]="cyc(n.cycle)" /></ng-template>
        <ng-template kbCellule="niveau" let-n><strong>{{ n.libelle }}</strong></ng-template>
        <ng-template kbCellule="actif" let-n><input type="checkbox" class="sw" role="switch" [checked]="n.actif" [disabled]="!peutModifier()" [attr.aria-label]="'Niveau ' + n.libelle + ' actif'" (change)="basculer(n, $any($event.target).checked)" /></ng-template>
      </kb-data-table>
    </section>
  `,
})
export class ParamNiveaux {
  private readonly api = inject(ParametresApi);
  private readonly toasts = inject(Toasts);
  private readonly utilisateur = inject(Utilisateur);
  readonly lignes = signal<LigneNiveauDto[]>([]);
  readonly erreur = signal<string | null>(null);
  readonly peutModifier = computed(() => this.utilisateur.peut('parametres', 'gerer'));
  readonly cyc = (c: string) => libelleCycle(c);
  readonly cle = (n: LigneNiveauDto) => n.id;
  readonly texte = (n: LigneNiveauDto) => `${n.libelle} ${libelleCycle(n.cycle)}`;
  readonly pastilles: PastilleFiltre<LigneNiveauDto>[] = [
    { cle: 'actifs', libelle: 'Actifs', test: (n) => n.actif },
    { cle: 'inactifs', libelle: 'Désactivés', test: (n) => !n.actif },
  ];
  readonly colonnes: ColonneTable<LigneNiveauDto>[] = [
    { cle: 'cycle', titre: 'Cycle', tri: (n) => n.cycle, texte: (n) => libelleCycle(n.cycle) },
    { cle: 'niveau', titre: 'Niveau', tri: (n) => n.libelle, texte: (n) => n.libelle, fixe: true },
    { cle: 'classes', titre: 'Classes', align: 'droite', tri: (n) => n.classes, texte: (n) => String(n.classes) },
    { cle: 'eleves', titre: 'Élèves', align: 'droite', tri: (n) => n.eleves, texte: (n) => String(n.eleves) },
    { cle: 'eval', titre: 'Évaluation', texte: (n) => n.evaluation },
    { cle: 'examen', titre: 'Examen de fin', texte: (n) => n.examen },
    { cle: 'actif', titre: 'Actif', fixe: true, export: (n) => (n.actif ? 'Oui' : 'Non') },
  ];

  constructor() {
    this.charger();
  }
  private charger(): void {
    this.api.niveaux().subscribe((l) => this.lignes.set(l));
  }
  basculer(n: LigneNiveauDto, actif: boolean): void {
    this.erreur.set(null);
    this.api.majNiveau(n.id, { actif }).subscribe({
      next: () => {
        this.toasts.succes(actif ? `${n.libelle} activé` : `${n.libelle} désactivé`);
        this.charger();
      },
      error: (e) => {
        this.erreur.set(messageErreur(e));
        this.charger();
      },
    });
  }
}
