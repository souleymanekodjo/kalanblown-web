import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CelluleDef, ColonneTable, DataTable } from '@shared/ui/data-table';
import { CyclePastille, Kpi, PageHeader, Progress, Statut } from '@shared/ui/petits-composants';
import { formaterDateLongue, formaterNombre } from '@shared/utils/format';
import { PresencesApi } from '../../data-access/api/presences-api';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { EspaceCode, estEspace, libelleCycle } from '../../util-modeles/cycles';
import { ClasseJourDto, JourPresencesDto } from '../../util-modeles/dto';

/** Présences du jour par classe : où en est l'appel, qui est absent (SFD § 5.6). */
@Component({
  selector: 'kb-presences-jour',
  imports: [DataTable, CelluleDef, PageHeader, Kpi, Progress, Statut, CyclePastille, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <kb-page-header titre="Présences" [sousTitre]="jourLong()">
      <a class="btn" [routerLink]="['/', espace(), 'presences', 'justifications']">Justificatifs reçus</a>
      <a class="btn" [routerLink]="['/', espace(), 'presences', 'absences']">Absences à justifier</a>
    </kb-page-header>
    <div class="page">
      @if (jour(); as j) {
        <div class="grid-4">
          <kb-kpi titre="Élèves attendus" [valeur]="j.effectif" [detail]="j.classes.length + ' classes'" />
          <kb-kpi titre="Présents" [valeur]="j.presents" [detail]="tauxGlobal() + ' % · appels faits'" ton="succes" />
          <kb-kpi titre="Absents" [valeur]="j.absents" [detail]="j.retards + ' retards'" [ton]="j.absents ? 'alerte' : 'neutre'" />
          <kb-kpi titre="Appels à faire" [valeur]="j.appelsAFaire" [detail]="j.appelsAFaire ? 'après 08:30' : 'tout est à jour'" [ton]="j.appelsAFaire ? 'danger' : 'succes'" />
        </div>
        <kb-data-table
          [lignes]="j.classes"
          [colonnes]="colonnes"
          [cle]="cle"
          legende="Appels par classe"
          placeholder="Classe, enseignant"
          [texteRecherche]="texte"
          exportNom="presences-du-jour"
          [etatCle]="'presences-' + espace()"
          [tailleInitiale]="25"
          videTitre="Aucune classe"
        >
          <ng-template kbCellule="classe" let-c>
            <a [routerLink]="['/', c.cycle, 'presences', 'appel', c.classeId]" class="strong">{{ c.nom }}</a>
            <span style="display:block;font-size:12px;color:var(--kb-texte-3)">{{ c.remplacant ?? c.titulaireNom }}</span>
          </ng-template>
          <ng-template kbCellule="cycle" let-c><kb-cycle [code]="c.cycle" [libelle]="cyc(c.cycle)" /></ng-template>
          <ng-template kbCellule="presents" let-c>{{ c.presents ?? '—' }}</ng-template>
          <ng-template kbCellule="taux" let-c>
            @if (c.fait) { <kb-progress [pourcent]="taux(c)" /> } @else { <span class="k">—</span> }
          </ng-template>
          <ng-template kbCellule="etat" let-c>
            @if (c.fait) { <kb-statut libelle="Appel fait" ton="succes" /> }
            @else if (enRetard(c)) { <kb-statut libelle="Appel à faire" ton="danger" /> }
            @else { <kb-statut libelle="Pas encore commencé" ton="neutre" /> }
          </ng-template>
          <ng-template kbCellule="action" let-c>
            @if (peutFaire()) { <a class="btn sm" [class.p]="!c.fait" [routerLink]="['/', c.cycle, 'presences', 'appel', c.classeId]">{{ c.fait ? 'Voir' : "Faire l'appel" }}</a> }
          </ng-template>
        </kb-data-table>
      }
    </div>
  `,
})
export class PresencesJour {
  private readonly api = inject(PresencesApi);
  private readonly utilisateur = inject(Utilisateur);
  private readonly route = inject(ActivatedRoute);
  readonly espace = toSignal(this.route.paramMap.pipe(map((p) => (estEspace(p.get('espace')) ? (p.get('espace') as EspaceCode) : 'global'))), { initialValue: 'global' as EspaceCode });
  readonly jour = signal<JourPresencesDto | null>(null);
  readonly cyc = libelleCycle;
  readonly jourLong = computed(() => (this.jour() ? formaterDateLongue(this.jour()!.date) : ''));
  readonly peutFaire = computed(() => this.utilisateur.peut('presences', 'consulter', this.espace()));
  readonly tauxGlobal = computed(() => {
    const j = this.jour();
    return j && j.presents + j.absents ? formaterNombre((j.presents / (j.presents + j.absents)) * 100, 1) : '—';
  });

  constructor() {
    effect(() => this.api.jour(this.espace()).subscribe((j) => this.jour.set(j)));
  }

  readonly taux = (c: ClasseJourDto) => (c.effectif ? Math.round(((c.presents ?? 0) / c.effectif) * 100) : 0);
  readonly enRetard = (c: ClasseJourDto) => !c.fait && c.creneaux.some((x) => x.debut <= '08:30');
  readonly cle = (c: ClasseJourDto) => c.classeId;
  readonly texte = (c: ClasseJourDto) => `${c.nom} ${c.titulaireNom}`;
  readonly colonnes: ColonneTable<ClasseJourDto>[] = [
    { cle: 'classe', titre: 'Classe', tri: (c) => c.nom, texte: (c) => c.nom, fixe: true },
    { cle: 'cycle', titre: 'Cycle', tri: (c) => c.cycle, texte: (c) => libelleCycle(c.cycle) },
    { cle: 'effectif', titre: 'Élèves', align: 'droite', tri: (c) => c.effectif, texte: (c) => String(c.effectif) },
    { cle: 'presents', titre: 'Présents', align: 'droite', tri: (c) => c.presents ?? -1, texte: (c) => String(c.presents ?? '') },
    { cle: 'absents', titre: 'Absents', align: 'droite', tri: (c) => c.absents, texte: (c) => String(c.absents) },
    { cle: 'retards', titre: 'Retards', align: 'droite', tri: (c) => c.retards, texte: (c) => String(c.retards) },
    { cle: 'taux', titre: 'Taux', tri: (c) => (c.fait ? c.presents! / Math.max(1, c.effectif) : -1), texte: (c) => (c.fait ? this.taux(c) + ' %' : '') },
    { cle: 'etat', titre: 'Appel', tri: (c) => (c.fait ? 1 : 0), texte: (c) => (c.fait ? 'Fait' : 'À faire') },
    { cle: 'action', titre: '', fixe: true, export: () => '' },
  ];
}
