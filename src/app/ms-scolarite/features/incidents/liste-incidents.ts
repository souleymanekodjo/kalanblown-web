import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CelluleDef, ColonneTable, DataTable, PastilleFiltre } from '@shared/ui/data-table';
import { CyclePastille, Kpi, PageHeader, Statut } from '@shared/ui/petits-composants';
import { formaterDate } from '@shared/utils/format';
import { IncidentsApi } from '../../data-access/api/incidents-api';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { EspaceCode, estEspace, libelleCycle } from '../../util-modeles/cycles';
import { IncidentDto } from '../../util-modeles/dto';
import { STATUTS_INCIDENT } from '../../util-modeles/libelles';

/** Registre des incidents : déclaration, information de la famille, lecture, suivi disciplinaire (SFD § 5.12). */
@Component({
  selector: 'kb-liste-incidents',
  imports: [DataTable, CelluleDef, PageHeader, Kpi, Statut, CyclePastille, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <kb-page-header titre="Incidents" [sousTitre]="liste().length + ' incidents enregistrés'">
      @if (peutDeclarer()) { <a class="btn p" routerLink="declarer">Déclarer un incident</a> }
    </kb-page-header>
    <div class="page">
      <div class="grid-4">
        <kb-kpi titre="Incidents du mois" [valeur]="liste().length" />
        <kb-kpi titre="Famille à prévenir" [valeur]="aPrevenir()" [ton]="aPrevenir() ? 'danger' : 'succes'" />
        <kb-kpi titre="Signature demandée" [valeur]="nbSignature()" detail="en attente de lecture" />
        <kb-kpi titre="Suivi disciplinaire" [valeur]="nbDiscipline()" />
      </div>
      <kb-data-table [lignes]="liste()" [colonnes]="colonnes" [cle]="cle" legende="Incidents" placeholder="Élève, type, lieu" [texteRecherche]="texte" [pastilles]="pastilles" exportNom="incidents" [etatCle]="'incidents-' + espace()" videTitre="Aucun incident">
        <ng-template kbCellule="date" let-i>{{ jour(i.dateHeure) }} · {{ i.dateHeure.slice(11, 16) }}</ng-template>
        <ng-template kbCellule="eleve" let-i><strong>{{ i.eleveNom }}</strong><span class="k" style="display:block">{{ i.classeNom }}</span></ng-template>
        <ng-template kbCellule="cycle" let-i>@if (i.cycle) { <kb-cycle [code]="i.cycle" [libelle]="cyc(i.cycle)" /> }</ng-template>
        <ng-template kbCellule="famille" let-i><kb-statut [libelle]="st(i).libelle" [ton]="st(i).ton" /></ng-template>
        <ng-template kbCellule="action" let-i><a class="btn sm" [routerLink]="[i.id]">Ouvrir</a></ng-template>
      </kb-data-table>
    </div>

  `,
})
export class ListeIncidents {
  private readonly api = inject(IncidentsApi);
  private readonly utilisateur = inject(Utilisateur);
  private readonly route = inject(ActivatedRoute);
  readonly espace = toSignal(this.route.paramMap.pipe(map((p) => (estEspace(p.get('espace')) ? (p.get('espace') as EspaceCode) : 'global'))), { initialValue: 'global' as EspaceCode });
  readonly liste = signal<IncidentDto[]>([]);
  readonly jour = formaterDate;
  readonly cyc = (c: string) => libelleCycle(c);
  readonly st = (i: IncidentDto) => (i.statut === 'famille_prevenue' && i.signatureDemandee ? { libelle: 'Signature demandée', ton: 'alerte' as const } : STATUTS_INCIDENT[i.statut]);
  readonly peutDeclarer = computed(() => this.utilisateur.peut('incidents', 'gerer'));
  readonly aPrevenir = computed(() => this.liste().filter((i) => i.statut === 'declare').length);
  readonly nbSignature = computed(() => this.liste().filter((i) => i.signatureDemandee && i.statut !== 'clos' && i.statut !== 'lu').length);
  readonly nbDiscipline = computed(() => this.liste().filter((i) => i.discipline && i.discipline.mesure !== 'aucune').length);
  readonly cle = (i: IncidentDto) => i.id;
  readonly texte = (i: IncidentDto) => `${i.eleveNom} ${i.type} ${i.lieu} ${i.declarant}`;
  readonly pastilles: PastilleFiltre<IncidentDto>[] = [{ cle: 'aprevenir', libelle: 'À prévenir', test: (i) => i.statut === 'declare' }];
  readonly colonnes: ColonneTable<IncidentDto>[] = [
    { cle: 'date', titre: 'Date', tri: (i) => i.dateHeure, texte: (i) => formaterDate(i.dateHeure.slice(0, 10)) + ' ' + i.dateHeure.slice(11, 16) },
    { cle: 'eleve', titre: 'Élève', tri: (i) => i.eleveNom, texte: (i) => `${i.eleveNom} ${i.classeNom}`, fixe: true },
    { cle: 'cycle', titre: 'Cycle', tri: (i) => i.cycle, texte: (i) => (i.cycle ? libelleCycle(i.cycle) : '') },
    { cle: 'type', titre: 'Type', tri: (i) => i.type, texte: (i) => i.type },
    { cle: 'lieu', titre: 'Lieu', texte: (i) => i.lieu },
    { cle: 'par', titre: 'Déclaré par', texte: (i) => i.declarant },
    { cle: 'famille', titre: 'Famille', tri: (i) => i.statut, texte: (i) => this.st(i).libelle },
    { cle: 'action', titre: '', fixe: true, export: () => '' },
  ];

  constructor() {
    effect(() => {
      const e = this.espace();
      untracked(() => this.charger(e));
    });
  }
  private charger(e: EspaceCode): void {
    this.api.liste(e).subscribe((l) => this.liste.set(l));
  }
}
