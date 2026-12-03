import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CelluleDef, ColonneTable, DataTable, PastilleFiltre } from '@shared/ui/data-table';
import { CyclePastille, PageHeader, Progress, Statut } from '@shared/ui/petits-composants';
import { formaterDateLongue, formaterNombre } from '@shared/utils/format';
import { BulletinsApi } from '../../data-access/api/bulletins-api';
import { EspaceCode, estEspace, libelleCycle } from '../../util-modeles/cycles';
import { BulletinsListeDto, LigneBulletinsClasseDto } from '../../util-modeles/dto';
import { ETAPES_BULLETIN } from '../../util-modeles/libelles';

const ETAPES = [1, 2, 3, 4, 5] as const;
const PRECISIONS: Record<number, string> = { 1: 'saisie ouverte', 2: 'par le titulaire', 3: 'par la direction', 4: 'conseil de classe', 5: 'remise aux familles' };

/** Circuit des bulletins par classe : saisie, vérification, validation, conseil, publication (SFD § 5.9). */
@Component({
  selector: 'kb-liste-bulletins',
  imports: [DataTable, CelluleDef, PageHeader, Progress, Statut, CyclePastille, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .etapes { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
    .etape { background: var(--kb-surface); border: 1px solid var(--kb-bord); border-radius: var(--kb-rayon-carte); padding: 14px 16px; text-align: left; cursor: pointer; font: inherit; color: var(--kb-texte); display: flex; flex-direction: column; gap: 4px; }
    .etape[aria-pressed='true'] { border-color: var(--kb-primaire); background: var(--kb-primaire-doux); }
    .etape:hover { border-color: var(--kb-primaire); }
    .etape .n { font-size: 24px; font-weight: 700; } .etape .l { font-size: 13px; color: var(--kb-texte-2); } .etape .i { font-size: 11px; color: var(--kb-texte-3); }
    @media (max-width: 900px) { .etapes { grid-template-columns: repeat(2, 1fr); } }
  `,
  template: `
    <kb-page-header [titre]="'Bulletins · ' + (d()?.periode?.libelle ?? '')" [sousTitre]="sousTitre()">
      <a class="btn" [routerLink]="['/', espace(), 'notes']">Saisie des notes</a>
    </kb-page-header>
    @if (d(); as d) {
      <nav class="tabs" aria-label="Périodes">
        @for (p of d.periodes; track p.id) {
          <button type="button" [attr.aria-selected]="p.id === d.periode.id" [class.actif]="p.id === d.periode.id" (click)="periode.set(p.id)">{{ p.libelle }}</button>
        }
      </nav>
      <div class="page">
        <div class="etapes" role="group" aria-label="Étapes du circuit">
          @for (e of etapes; track e) {
            <button type="button" class="etape" [attr.aria-pressed]="filtreEtape() === e" (click)="filtreEtape.set(filtreEtape() === e ? 0 : e)">
              <span class="i">Étape {{ e }}</span>
              <span class="n">{{ nb(e) }}</span>
              <span class="l">{{ libelleEtape(e) }} · {{ precision(e, d) }}</span>
            </button>
          }
        </div>
        <kb-data-table
          [lignes]="lignes()"
          [colonnes]="colonnes"
          [cle]="cle"
          legende="Bulletins par classe"
          placeholder="Classe, titulaire"
          [texteRecherche]="texte"
          [pastilles]="pastilles()"
          exportNom="bulletins"
          [etatCle]="'bulletins-' + espace()"
          videTitre="Aucune classe"
        >
          <ng-template kbCellule="classe" let-c><a class="strong" [routerLink]="['/', c.cycle, 'bulletins', c.classeId]" [queryParams]="{ periode: d.periode.id }">{{ c.nom }}</a></ng-template>
          <ng-template kbCellule="cycle" let-c><kb-cycle [code]="c.cycle" [libelle]="cyc(c.cycle)" /></ng-template>
          <ng-template kbCellule="notes" let-c><kb-progress [pourcent]="c.pourcentNotes" /></ng-template>
          <ng-template kbCellule="etape" let-c><kb-statut [libelle]="etape(c).libelle" [ton]="etape(c).ton" /></ng-template>
          <ng-template kbCellule="moy" let-c>{{ c.moyenneClasse === null ? '—' : nombre(c.moyenneClasse) }}</ng-template>
          <ng-template kbCellule="prets" let-c>{{ c.bulletinsPrets }} / {{ c.effectif }}</ng-template>
          <ng-template kbCellule="action" let-c><a class="btn sm" [class.p]="c.etape === 3" [routerLink]="['/', c.cycle, 'bulletins', c.classeId]" [queryParams]="{ periode: d.periode.id }">{{ action(c.etape) }}</a></ng-template>
        </kb-data-table>
      </div>
    }
  `,
})
export class ListeBulletins {
  readonly action = (e: 1 | 2 | 3 | 4 | 5) => ETAPES_BULLETIN[e].action;
  private readonly api = inject(BulletinsApi);
  private readonly route = inject(ActivatedRoute);
  readonly espace = toSignal(this.route.paramMap.pipe(map((p) => (estEspace(p.get('espace')) ? (p.get('espace') as EspaceCode) : 'global'))), { initialValue: 'global' as EspaceCode });
  readonly d = signal<BulletinsListeDto | null>(null);
  readonly periode = signal<string | undefined>(undefined);
  readonly filtreEtape = signal<number>(0);
  readonly etapes = ETAPES;
  readonly ETAPES_BULLETIN = ETAPES_BULLETIN;
  readonly cyc = libelleCycle;
  readonly nombre = (v: number) => formaterNombre(v, 2);
  readonly etape = (c: LigneBulletinsClasseDto) => ETAPES_BULLETIN[c.etape];
  readonly libelleEtape = (e: 1 | 2 | 3 | 4 | 5) => ETAPES_BULLETIN[e].libelle;
  readonly nb = (e: number) => this.d()?.lignes.filter((l) => l.etape === e).length ?? 0;
  readonly precision = (e: number, d: BulletinsListeDto) => (e === 1 ? 'clôture le ' + d.periode.clotureNotes.split('-').reverse().join('/') : e === 4 ? 'le ' + d.periode.conseil.split('-').reverse().join('/') : e === 5 ? 'remise le ' + d.periode.remiseBulletins.split('-').reverse().join('/') : PRECISIONS[e]);
  readonly lignes = computed(() => (this.d()?.lignes ?? []).filter((l) => !this.filtreEtape() || l.etape === this.filtreEtape()));
  readonly sousTitre = computed(() => {
    const d = this.d();
    return d ? `${d.lignes.length} classes · remise aux familles le ${formaterDateLongue(d.periode.remiseBulletins)}` : '';
  });
  readonly pastilles = computed<PastilleFiltre<LigneBulletinsClasseDto>[]>(() => [{ cle: 'avalider', libelle: 'À valider', test: (l) => l.etape === 3 }]);

  constructor() {
    effect(() => this.api.liste(this.espace(), this.periode()).subscribe((d) => this.d.set(d)));
  }

  readonly cle = (c: LigneBulletinsClasseDto) => c.classeId;
  readonly texte = (c: LigneBulletinsClasseDto) => `${c.nom} ${c.titulaireNom}`;
  readonly colonnes: ColonneTable<LigneBulletinsClasseDto>[] = [
    { cle: 'classe', titre: 'Classe', tri: (c) => c.nom, texte: (c) => c.nom, fixe: true },
    { cle: 'cycle', titre: 'Cycle', tri: (c) => c.cycle, texte: (c) => libelleCycle(c.cycle) },
    { cle: 'titulaire', titre: 'Titulaire / prof. principal', tri: (c) => c.titulaireNom, texte: (c) => c.titulaireNom },
    { cle: 'notes', titre: 'Notes saisies', tri: (c) => c.pourcentNotes, texte: (c) => c.pourcentNotes + ' %' },
    { cle: 'etape', titre: 'Étape', tri: (c) => c.etape, texte: (c) => ETAPES_BULLETIN[c.etape].libelle },
    { cle: 'moy', titre: 'Moyenne de classe', align: 'droite', tri: (c) => c.moyenneClasse, texte: (c) => (c.moyenneClasse === null ? '' : formaterNombre(c.moyenneClasse, 2)) },
    { cle: 'prets', titre: 'Bulletins prêts', align: 'droite', tri: (c) => c.bulletinsPrets, texte: (c) => `${c.bulletinsPrets}/${c.effectif}` },
    { cle: 'action', titre: 'Action', fixe: true, export: () => '' },
  ];
}
