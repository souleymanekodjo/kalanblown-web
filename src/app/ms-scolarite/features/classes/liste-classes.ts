import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { map } from 'rxjs';
import { CelluleDef, ColonneTable, DataTable, PastilleFiltre } from '@shared/ui/data-table';
import { Icone } from '@shared/ui/icone';
import { Modale } from '@shared/ui/modale';
import { Bandeau, CyclePastille, Kpi, PageHeader, Progress, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { ElevesApi } from '../../data-access/api/eleves-api';
import { Referentiel } from '../../data-access/stores/referentiel';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { EspaceCode, estEspace, infoCycle, libelleCycle } from '../../util-modeles/cycles';
import { ClasseDto } from '../../util-modeles/dto';
import { STATUTS_CLASSE } from '../../util-modeles/libelles';

@Component({
  selector: 'kb-liste-classes',
  imports: [DataTable, CelluleDef, PageHeader, Kpi, CyclePastille, Statut, Progress, RouterLink, Icone, Modale, FormsModule, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <kb-page-header titre="Classes" [sousTitre]="'Année ' + (referentiel.annee()?.libelle ?? '') + ' · ' + classes().length + ' classes · ' + totalEleves() + ' élèves'">
      <a class="btn" [routerLink]="['/', espace(), 'emploi-du-temps']"><kb-icone nom="horloge" [taille]="16" /> Emploi du temps</a>
      @if (peutCreer()) {
        <button type="button" class="btn p" (click)="ouvrirCreation()"><kb-icone nom="plus" [taille]="16" /> Créer une classe</button>
      }
    </kb-page-header>
    <div class="page">
      <div class="grid-4">
        <kb-kpi titre="Classes ouvertes" [valeur]="classes().length" [detail]="nbCycles() + ' cycles'" icone="classes" />
        <kb-kpi titre="Élèves" [valeur]="totalEleves()" [detail]="'taux de remplissage ' + remplissage() + ' %'" icone="eleves" />
        <kb-kpi titre="Places disponibles" [valeur]="places()" [detail]="'sur ' + capacite() + ' places'" icone="admissions" />
        <kb-kpi titre="Classes d'examen" [valeur]="examens().length" [detail]="examens().join(', ') || '—'" icone="bulletins" />
      </div>

      <kb-data-table
        [lignes]="classes()"
        [colonnes]="colonnes"
        [cle]="cle"
        legende="Liste des classes"
        placeholder="Classe, titulaire, salle"
        [texteRecherche]="texte"
        [pastilles]="pastilles()"
        exportNom="classes"
        [etatCle]="'classes-' + espace()"
        videTitre="Aucune classe"
      >
        <ng-template kbCellule="nom" let-c><a [routerLink]="['/', c.cycle, 'classes', c.id]" class="strong">{{ c.nom }}</a></ng-template>
        <ng-template kbCellule="cycle" let-c><kb-cycle [code]="c.cycle" [libelle]="cyc(c.cycle)" /></ng-template>
        <ng-template kbCellule="effectif" let-c>
          <div style="min-width:130px"><kb-progress [pourcent]="pct(c)" [valeur]="false" /> <span class="k">{{ c.effectif }}/{{ c.capacite }} · {{ pct(c) }} %</span></div>
        </ng-template>
        <ng-template kbCellule="statut" let-c><kb-statut [libelle]="st(c).libelle" [ton]="st(c).ton" /></ng-template>
      </kb-data-table>
    </div>

    @if (creation()) {
      <kb-modale titre="Créer une classe" (fermer)="creation.set(false)">
        <label class="ch">Niveau
          <select class="inp" [ngModel]="form().niveauId" (ngModelChange)="maj('niveauId', $event)">
            <option value="">Choisir…</option>
            @for (n of niveauxPossibles(); track n.id) { <option [value]="n.id">{{ n.libelle }} · {{ cyc(n.cycle) }}</option> }
          </select>
        </label>
        <div class="deux">
          <label class="ch">Lettre ou nom court<input class="inp" [ngModel]="form().lettre" (ngModelChange)="maj('lettre', $event)" placeholder="A, B, C…" maxlength="3" /></label>
          <label class="ch">Capacité<input class="inp" type="number" min="1" [ngModel]="form().capacite" (ngModelChange)="maj('capacite', $event)" /></label>
        </div>
        <label class="ch">Salle
          <select class="inp" [ngModel]="form().salleId" (ngModelChange)="maj('salleId', $event)">
            <option value="">Aucune</option>
            @for (s of referentiel.salles(); track s.id) { <option [value]="s.id">{{ s.nom }} ({{ s.capacite }} places)</option> }
          </select>
        </label>
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        <div kbPied>
          <button type="button" class="btn" (click)="creation.set(false)">Annuler</button>
          <button type="button" class="btn p" [disabled]="!form().niveauId || !form().lettre" (click)="creer()">Créer</button>
        </div>
      </kb-modale>
    }
  `,
  styles: `.ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; } .deux { display: grid; grid-template-columns: 1fr 1fr; gap: 0 12px; }`,
})
export class ListeClasses {
  private readonly api = inject(ElevesApi);
  private readonly utilisateur = inject(Utilisateur);
  private readonly toasts = inject(Toasts);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly referentiel = inject(Referentiel);

  readonly espace = toSignal(this.route.paramMap.pipe(map((p) => (estEspace(p.get('espace')) ? (p.get('espace') as EspaceCode) : 'global'))), { initialValue: 'global' as EspaceCode });
  readonly classes = signal<ClasseDto[]>([]);
  readonly creation = signal(false);
  readonly erreur = signal<string | null>(null);
  readonly form = signal({ niveauId: '', lettre: '', capacite: 30, salleId: '' });

  readonly totalEleves = computed(() => this.classes().reduce((s, c) => s + c.effectif, 0));
  readonly capacite = computed(() => this.classes().reduce((s, c) => s + c.capacite, 0));
  readonly places = computed(() => Math.max(0, this.capacite() - this.totalEleves()));
  readonly remplissage = computed(() => (this.capacite() ? Math.round((this.totalEleves() / this.capacite()) * 100) : 0));
  readonly nbCycles = computed(() => new Set(this.classes().map((c) => c.cycle)).size);
  readonly examens = computed(() => this.classes().filter((c) => c.examen !== '—').map((c) => `${c.nom} (${c.examen})`));
  readonly peutCreer = computed(() => this.utilisateur.peut('parametres', 'gerer', this.espace()));
  readonly niveauxPossibles = computed(() => this.referentiel.niveaux().filter((n) => this.utilisateur.perimetre().includes(n.cycle) && (this.espace() === 'global' || n.cycle === this.espace())));
  readonly cyc = libelleCycle;
  readonly st = (c: ClasseDto) => STATUTS_CLASSE[c.statut];
  readonly pct = (c: ClasseDto) => Math.round((c.effectif / Math.max(1, c.capacite)) * 100);

  constructor() {
    effect(() => this.charger());
  }
  private charger(): void {
    this.api.classes(this.espace()).subscribe((l) => this.classes.set(l));
  }

  readonly cle = (c: ClasseDto) => c.id;
  readonly texte = (c: ClasseDto) => `${c.nom} ${c.titulaireNom} ${c.salleNom} ${c.niveauNom}`;
  readonly colonnes: ColonneTable<ClasseDto>[] = [
    { cle: 'nom', titre: 'Classe', tri: (c) => c.nom, texte: (c) => c.nom, fixe: true },
    { cle: 'cycle', titre: 'Cycle', tri: (c) => c.cycle, texte: (c) => libelleCycle(c.cycle) },
    { cle: 'niveau', titre: 'Niveau', tri: (c) => c.niveauNom, texte: (c) => c.niveauNom },
    { cle: 'effectif', titre: 'Effectif', tri: (c) => c.effectif / Math.max(1, c.capacite), texte: (c) => `${c.effectif}/${c.capacite}` },
    { cle: 'fg', titre: 'Filles · garçons', texte: (c) => `${c.filles} · ${c.garcons}` },
    { cle: 'titulaire', titre: 'Titulaire / prof. principal', tri: (c) => c.titulaireNom, texte: (c) => c.titulaireNom },
    { cle: 'salle', titre: 'Salle', texte: (c) => c.salleNom },
    { cle: 'examen', titre: 'Examen', texte: (c) => c.examen },
    { cle: 'statut', titre: 'Statut', tri: (c) => c.statut, texte: (c) => STATUTS_CLASSE[c.statut].libelle },
  ];
  readonly pastilles = computed<PastilleFiltre<ClasseDto>[]>(() => [
    ...[...new Set(this.classes().map((c) => c.cycle))].map((cy) => ({ cle: cy, libelle: infoCycle(cy).libelle, test: (c: ClasseDto) => c.cycle === cy })),
  ]);

  ouvrirCreation(): void {
    this.erreur.set(null);
    this.form.set({ niveauId: '', lettre: '', capacite: 30, salleId: '' });
    this.creation.set(true);
  }
  maj(cle: string, v: string | number): void {
    this.form.update((f) => ({ ...f, [cle]: cle === 'capacite' ? Number(v) : v }));
  }
  creer(): void {
    const f = this.form();
    this.api.creerClasse({ niveauId: f.niveauId, lettre: f.lettre, capacite: f.capacite, salleId: f.salleId || undefined }).subscribe({
      next: (c) => {
        this.creation.set(false);
        this.toasts.succes(`Classe ${c.nom} créée`);
        this.charger();
        void this.router.navigate(['/', c.cycle, 'classes', c.id]);
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
}
