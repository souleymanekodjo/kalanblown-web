import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CelluleDef, ColonneTable, DataTable, PastilleFiltre } from '@shared/ui/data-table';
import { Icone } from '@shared/ui/icone';
import { Avatar, CyclePastille, PageHeader, Statut } from '@shared/ui/petits-composants';
import { formaterDate, formaterTelephone, initiales } from '@shared/utils/format';
import { AdmissionsApi } from '../../data-access/api/admissions-api';
import { Referentiel } from '../../data-access/stores/referentiel';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { EspaceCode, estEspace, libelleCycle } from '../../util-modeles/cycles';
import { AdmissionListeDto } from '../../util-modeles/dto';
import { STATUTS_ADMISSION } from '../../util-modeles/libelles';
import { StatutAdmission } from '../../util-modeles/modeles';

const ETAPES: { statut: StatutAdmission; libelle: string }[] = [
  { statut: 'nouveau', libelle: 'Nouveaux dossiers' },
  { statut: 'a_completer', libelle: 'À compléter' },
  { statut: 'en_verification', libelle: 'En vérification' },
  { statut: 'accepte', libelle: 'Acceptés' },
  { statut: 'inscrit', libelle: 'Inscrits' },
];

@Component({
  selector: 'kb-liste-admissions',
  imports: [DataTable, CelluleDef, PageHeader, Avatar, CyclePastille, Statut, RouterLink, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .etapes { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
    .etape { background: var(--kb-surface); border: 1px solid var(--kb-bord); border-radius: var(--kb-rayon-carte); padding: 14px 16px; text-align: left; cursor: pointer; font: inherit; color: var(--kb-texte); display: flex; flex-direction: column; gap: 4px; }
    .etape:hover { border-color: var(--kb-primaire); }
    .etape[aria-pressed='true'] { border-color: var(--kb-primaire); background: var(--kb-primaire-doux); }
    .etape .n { font-size: 24px; font-weight: 700; } .etape .l { font-size: 13px; color: var(--kb-texte-2); } .etape .i { font-size: 11px; color: var(--kb-texte-3); }
    @media (max-width: 900px) { .etapes { grid-template-columns: repeat(2, 1fr); } }
  `,
  template: `
    <kb-page-header titre="Admissions" [sousTitre]="enCours() + ' demandes en cours · ' + inscrits() + ' élèves déjà inscrits'">
      @if (peutGerer()) {
        <a class="btn p" [routerLink]="['/', espace(), 'admissions', 'nouvelle']"><kb-icone nom="plus" [taille]="16" /> Nouvelle demande</a>
      }
    </kb-page-header>
    <div class="page">
      <div class="etapes" role="group" aria-label="Étapes du parcours d'admission">
        @for (e of etapes; track e.statut; let i = $index) {
          <button type="button" class="etape" [attr.aria-pressed]="filtre() === e.statut" (click)="basculer(e.statut)">
            <span class="i">Étape {{ i + 1 }}</span>
            <span class="n">{{ compte(e.statut) }}</span>
            <span class="l">{{ e.libelle }}</span>
          </button>
        }
      </div>
      <kb-data-table
        [lignes]="lignesFiltrees()"
        [colonnes]="colonnes"
        [cle]="cle"
        legende="Demandes d'admission"
        placeholder="Candidat, responsable, téléphone"
        [texteRecherche]="texte"
        [pastilles]="pastilles()"
        exportNom="admissions"
        [etatCle]="'admissions-' + espace()"
        [triInitial]="{ cle: 'recue', sens: 'desc' }"
        videTitre="Aucune demande"
        videTexte="Aucune demande ne correspond à ces critères."
      >
        <ng-template kbCellule="candidat" let-a>
          <span class="cluster" style="gap:10px"><kb-avatar [initiales]="ini(a)" />
            <span><a [routerLink]="['/', espace(), 'admissions', a.id]" class="strong">{{ a.candidat }}</a>
              <span style="display:block;font-size:12px;color:var(--kb-texte-3)">{{ a.numero }}{{ a.brouillon ? ' · brouillon' : '' }}</span></span></span>
        </ng-template>
        <ng-template kbCellule="niveau" let-a>{{ a.niveauNom }} <kb-cycle [code]="a.cycle" [libelle]="cyc(a.cycle)" /></ng-template>
        <ng-template kbCellule="parent" let-a>{{ a.parentNom }}<span style="display:block;font-size:12px;color:var(--kb-texte-3)">{{ tel(a.parentTel) }}</span></ng-template>
        <ng-template kbCellule="pieces" let-a>
          <span [class.txt-alerte]="a.piecesRecues < a.piecesTotal">{{ a.piecesRecues }}/{{ a.piecesTotal }}</span>
        </ng-template>
        <ng-template kbCellule="etape" let-a><kb-statut [libelle]="st(a).libelle" [ton]="st(a).ton" /></ng-template>
        <ng-template kbCellule="action" let-a><a class="btn sm" [routerLink]="['/', espace(), 'admissions', a.id]">Ouvrir</a></ng-template>
      </kb-data-table>
    </div>
  `,
})
export class ListeAdmissions {
  private readonly api = inject(AdmissionsApi);
  private readonly utilisateur = inject(Utilisateur);
  private readonly route = inject(ActivatedRoute);
  private readonly referentiel = inject(Referentiel);

  readonly espace = toSignal(this.route.paramMap.pipe(map((p) => (estEspace(p.get('espace')) ? (p.get('espace') as EspaceCode) : 'global'))), { initialValue: 'global' as EspaceCode });
  readonly demandes = signal<AdmissionListeDto[]>([]);
  readonly filtre = signal<StatutAdmission | null>(null);
  readonly etapes = ETAPES;
  readonly peutGerer = computed(() => this.utilisateur.peut('admissions', 'gerer', this.espace()));
  readonly inscrits = computed(() => Object.values(this.referentiel.effectifs()).reduce((s, n) => s + n, 0));
  readonly enCours = computed(() => this.demandes().filter((d) => !['inscrit', 'refuse', 'abandonne'].includes(d.statut)).length);
  readonly lignesFiltrees = computed(() => this.demandes().filter((d) => !this.filtre() || d.statut === this.filtre()));
  readonly cyc = libelleCycle;

  constructor() {
    effect(() => this.api.liste(this.espace()).subscribe((l) => this.demandes.set(l)));
  }

  compte(s: StatutAdmission): number {
    return s === 'inscrit' ? this.inscrits() : this.demandes().filter((d) => d.statut === s).length;
  }
  basculer(s: StatutAdmission): void {
    this.filtre.update((f) => (f === s ? null : s));
  }

  readonly cle = (a: AdmissionListeDto) => a.id;
  readonly ini = (a: AdmissionListeDto) => initiales(a.candidat);
  readonly tel = formaterTelephone;
  readonly st = (a: AdmissionListeDto) => STATUTS_ADMISSION[a.statut];
  readonly texte = (a: AdmissionListeDto) => `${a.candidat} ${a.numero} ${a.parentNom} ${a.parentTel} ${a.niveauNom}`;
  readonly colonnes: ColonneTable<AdmissionListeDto>[] = [
    { cle: 'candidat', titre: 'Candidat', tri: (a) => a.candidat, texte: (a) => a.candidat, fixe: true },
    { cle: 'niveau', titre: 'Niveau demandé', tri: (a) => a.niveauNom, texte: (a) => `${a.niveauNom} ${libelleCycle(a.cycle)}` },
    { cle: 'parent', titre: 'Responsable', tri: (a) => a.parentNom, texte: (a) => `${a.parentNom} ${formaterTelephone(a.parentTel)}` },
    { cle: 'recue', titre: 'Reçue le', tri: (a) => a.creeLe, texte: (a) => formaterDate(a.creeLe) },
    { cle: 'pieces', titre: 'Pièces', tri: (a) => a.piecesRecues / Math.max(1, a.piecesTotal), texte: (a) => `${a.piecesRecues}/${a.piecesTotal}` },
    { cle: 'etape', titre: 'Étape', tri: (a) => a.statut, texte: (a) => STATUTS_ADMISSION[a.statut].libelle },
    { cle: 'action', titre: '', sansExport: true, fixe: true },
  ];
  readonly pastilles = computed<PastilleFiltre<AdmissionListeDto>[]>(() => [
    { cle: 'cours', libelle: 'En cours', test: (a) => !['inscrit', 'refuse', 'abandonne'].includes(a.statut) },
    { cle: 'clos', libelle: 'Clôturées', test: (a) => ['inscrit', 'refuse', 'abandonne'].includes(a.statut) },
  ]);
}
