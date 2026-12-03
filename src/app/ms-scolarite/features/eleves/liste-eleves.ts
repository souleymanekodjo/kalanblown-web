import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { Toasts } from '@shared/ui/toasts';
import { ActionGroupee, ActionLigne, CelluleDef, ColonneTable, DataTable, FiltreListe, PastilleFiltre } from '@shared/ui/data-table';
import { Icone } from '@shared/ui/icone';
import { Avatar, CyclePastille, PageHeader, Statut } from '@shared/ui/petits-composants';
import { formaterDate, formaterTelephone, initiales } from '@shared/utils/format';
import { ElevesApi } from '../../data-access/api/eleves-api';
import { Referentiel } from '../../data-access/stores/referentiel';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { EspaceCode, estEspace, infoCycle, libelleCycle } from '../../util-modeles/cycles';
import { EleveListeDto } from '../../util-modeles/dto';
import { STATUTS_DOSSIER } from '../../util-modeles/libelles';

@Component({
  selector: 'kb-liste-eleves',
  imports: [DataTable, CelluleDef, PageHeader, Avatar, CyclePastille, Statut, RouterLink, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <kb-page-header titre="Élèves et familles" [sousTitre]="sousTitre()">
      @if (peutGerer()) {
        <a class="btn" [routerLink]="['/', espace(), 'admissions']"><kb-icone nom="admissions" [taille]="16" /> Admissions</a>
        <a class="btn p" [routerLink]="['/', espace(), 'admissions', 'nouvelle']"><kb-icone nom="plus" [taille]="16" /> Inscrire un élève</a>
      }
    </kb-page-header>
    <div class="page">
      <kb-data-table
        [lignes]="lignes()"
        [colonnes]="colonnes"
        [cle]="cle"
        legende="Liste des élèves"
        placeholder="Nom, matricule, parent, téléphone"
        [texteRecherche]="texte"
        [pastilles]="pastilles()"
        [filtres]="filtres()"
        [actionsLigne]="actions"
        [actionsGroupees]="groupees"
        exportNom="eleves"
        [etatCle]="'eleves-' + espace()"
        [triInitial]="{ cle: 'eleve', sens: 'asc' }"
        videTitre="Aucun élève ne correspond"
        videTexte="Modifiez la recherche ou retirez un filtre."
        (actionChoisie)="surAction($event)"
        (groupee)="surGroupee($event)"
      >
        <ng-template kbCellule="eleve" let-e>
          <span class="cluster" style="gap:10px">
            <kb-avatar [initiales]="ini(e)" />
            <span>
              <a [routerLink]="['/', e.cycle ?? espace(), 'eleves', e.id]" style="font-weight:600">{{ e.prenom }} {{ e.nom }}</a>
              <span style="display:block;font-size:12px;color:var(--kb-texte-3)">{{ e.matricule }}</span>
            </span>
          </span>
        </ng-template>
        <ng-template kbCellule="cycle" let-e>
          @if (e.cycle) {
            <kb-cycle [code]="e.cycle" [libelle]="libelleCycle(e.cycle)" />
          }
        </ng-template>
        <ng-template kbCellule="parent" let-e>
          <span>{{ e.parentNom || '—' }}</span>
          <span style="display:block;font-size:12px;color:var(--kb-texte-3)">{{ tel(e.parentTel) }}</span>
        </ng-template>
        <ng-template kbCellule="statut" let-e>
          <kb-statut [libelle]="statut(e).libelle" [ton]="statut(e).ton" />
          @if (e.statut === 'impaye') {
            <span style="font-size:12px;color:var(--kb-texte-3)"> · {{ montant(e.soldeDu) }}</span>
          }
        </ng-template>
      </kb-data-table>
    </div>
  `,
})
export class ListeEleves {
  private readonly api = inject(ElevesApi);
  private readonly referentiel = inject(Referentiel);
  private readonly utilisateur = inject(Utilisateur);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly route = inject(ActivatedRoute);

  readonly espace = toSignal(this.route.paramMap.pipe(map((p) => (estEspace(p.get('espace')) ? (p.get('espace') as EspaceCode) : 'global'))), { initialValue: 'global' as EspaceCode });
  readonly eleves = signal<EleveListeDto[]>([]);
  readonly lignes = this.eleves.asReadonly();
  readonly peutGerer = computed(() => this.utilisateur.peut('admissions', 'gerer', this.espace()));
  readonly libelleCycle = libelleCycle;

  readonly sousTitre = computed(() => {
    const n = this.eleves().length;
    const classes = new Set(this.eleves().map((e) => e.classeId).filter(Boolean)).size;
    return `${n} élève${n > 1 ? 's' : ''} · ${classes} classes · année ${this.referentiel.annee()?.libelle ?? ''}`;
  });

  constructor() {
    effect(() => {
      const e = this.espace();
      this.api.liste(e).subscribe((l) => this.eleves.set(l));
    });
  }

  readonly cle = (e: EleveListeDto) => e.id;
  readonly texte = (e: EleveListeDto) => `${e.prenom} ${e.nom} ${e.matricule} ${e.parentNom} ${e.parentTel.replace(/\s/g, '')} ${e.parentTel}`;
  readonly ini = (e: EleveListeDto) => initiales(`${e.prenom} ${e.nom}`);
  readonly tel = formaterTelephone;
  readonly statut = (e: EleveListeDto) => STATUTS_DOSSIER[e.statut];
  readonly montant = (v: number) => `${v.toLocaleString('fr-FR').replace(/ | /g, ' ')} F`;

  readonly colonnes: ColonneTable<EleveListeDto>[] = [
    { cle: 'eleve', titre: 'Élève', tri: (e) => `${e.nom} ${e.prenom}`, texte: (e) => `${e.prenom} ${e.nom}`, fixe: true },
    { cle: 'matricule', titre: 'Matricule', texte: (e) => e.matricule, masquee: true, tri: (e) => e.matricule },
    { cle: 'classe', titre: 'Classe', tri: (e) => e.classeNom, texte: (e) => e.classeNom },
    { cle: 'cycle', titre: 'Cycle', tri: (e) => e.cycle, texte: (e) => (e.cycle ? libelleCycle(e.cycle) : '') },
    { cle: 'naissance', titre: 'Naissance', texte: (e) => formaterDate(e.dateNaissance), masquee: true, tri: (e) => e.dateNaissance },
    { cle: 'parent', titre: 'Parent principal', tri: (e) => e.parentNom, texte: (e) => `${e.parentNom} ${formaterTelephone(e.parentTel)}`.trim() },
    { cle: 'statut', titre: 'Statut', tri: (e) => e.statut, texte: (e) => STATUTS_DOSSIER[e.statut].libelle },
  ];

  readonly pastilles = computed<PastilleFiltre<EleveListeDto>[]>(() => {
    const cycles = [...new Set(this.eleves().map((e) => e.cycle).filter((c): c is NonNullable<typeof c> => !!c))];
    return [...cycles.map((c) => ({ cle: c, libelle: infoCycle(c).libelle, test: (e: EleveListeDto) => e.cycle === c }))];
  });

  readonly filtres = computed<FiltreListe<EleveListeDto>[]>(() => [
    {
      cle: 'statut',
      libelle: 'Statut',
      options: Object.entries(STATUTS_DOSSIER).filter(([k]) => k !== 'archive').map(([valeur, v]) => ({ valeur, libelle: v.libelle })),
      test: (e, v) => e.statut === v,
    },
    {
      cle: 'classe',
      libelle: 'Classe',
      options: [...new Map(this.eleves().filter((e) => e.classeId).map((e) => [e.classeId!, e.classeNom])).entries()].map(([valeur, libelle]) => ({ valeur, libelle })),
      test: (e, v) => e.classeId === v,
    },
  ]);

  readonly actions = (e: EleveListeDto): ActionLigne[] => [
    { cle: 'ouvrir', libelle: 'Ouvrir le dossier' },
    { cle: 'famille', libelle: 'Contacter la famille' },
    { cle: 'finances', libelle: 'Voir les finances', masquee: !this.utilisateur.peut('finances', 'consulter', (e.cycle ?? 'global') as EspaceCode) },
  ];
  readonly groupees: ActionGroupee[] = [{ cle: 'message', libelle: 'Écrire aux familles', icone: 'envoyer' }];

  surAction(ev: { action: string; ligne: EleveListeDto }): void {
    const e = ev.ligne;
    const base = ['/', e.cycle ?? this.espace(), 'eleves', e.id];
    if (ev.action === 'ouvrir') void this.router.navigate(base);
    else if (ev.action === 'famille') void this.router.navigate([...base, 'communication']);
    else if (ev.action === 'finances') void this.router.navigate([...base, 'finances']);
  }
  surGroupee(ev: { action: string; lignes: EleveListeDto[] }): void {
    this.toasts.info(`${ev.lignes.length} famille${ev.lignes.length > 1 ? 's' : ''} sélectionnée${ev.lignes.length > 1 ? 's' : ''} : la rédaction groupée est disponible dans Communication.`);
  }
}
