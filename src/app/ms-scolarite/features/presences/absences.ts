import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CelluleDef, ColonneTable, DataTable } from '@shared/ui/data-table';
import { Modale } from '@shared/ui/modale';
import { Bandeau, PageHeader, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate } from '@shared/utils/format';
import { PresencesApi } from '../../data-access/api/presences-api';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { EspaceCode, estEspace } from '../../util-modeles/cycles';
import { AbsenceDto } from '../../util-modeles/dto';
import { MotifAbsence } from '../../util-modeles/modeles';

const MOTIFS: MotifAbsence[] = ['Maladie', 'Rendez-vous médical', 'Transport', 'Famille', 'Autre'];

/** Absences et retards à justifier, justificatifs reçus des familles à examiner (SFD § 5.6). */
@Component({
  selector: 'kb-absences',
  imports: [DataTable, CelluleDef, PageHeader, Statut, RouterLink, Modale, FormsModule, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; }`,
  template: `
    <kb-page-header [titre]="titre()" [sousTitre]="lignes().length + ' à traiter'">
      <a class="btn" [routerLink]="['/', espace(), 'presences']">Retour aux présences</a>
    </kb-page-header>
    <div class="page">
      @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
      <div class="cluster" role="group" aria-label="Filtrer">
        <a class="fp" [attr.aria-pressed]="filtre() === 'toutes'" [routerLink]="['/', espace(), 'presences', 'absences']">Toutes</a>
        <a class="fp" [attr.aria-pressed]="filtre() === 'absences'" [routerLink]="['/', espace(), 'presences', 'absences']" [queryParams]="{ ancien: 1 }">Sans justificatif depuis plus de 48 h</a>
        <a class="fp" [attr.aria-pressed]="filtre() === 'justifications'" [routerLink]="['/', espace(), 'presences', 'justifications']">Justificatifs reçus</a>
      </div>
      <kb-data-table
        [lignes]="lignes()"
        [colonnes]="colonnes"
        [cle]="cle"
        legende="Absences à justifier"
        placeholder="Élève, classe"
        [texteRecherche]="texte"
        exportNom="absences-a-justifier"
        [etatCle]="'absences-' + espace()"
        [triInitial]="{ cle: 'date', sens: 'desc' }"
        videTitre="Rien à justifier"
        videTexte="Toutes les absences de ce périmètre sont justifiées."
      >
        <ng-template kbCellule="eleve" let-a><a [routerLink]="['/', a.cycle, 'eleves', a.eleveId, 'presence']" class="strong">{{ a.eleveNom }}</a><span style="display:block;font-size:12px;color:var(--kb-texte-3)">{{ a.classeNom }}</span></ng-template>
        <ng-template kbCellule="type" let-a>{{ a.statut === 'retard' ? 'Retard' + (a.heureArrivee ? ' · ' + a.heureArrivee : '') : 'Absence · ' + a.creneau }}</ng-template>
        <ng-template kbCellule="etat" let-a>
          @if (a.justification?.statut === 'en_attente') { <kb-statut libelle="Justificatif reçu" ton="info" /> }
          @else if (a.ageHeures > 48) { <kb-statut libelle="Sans justificatif · +48 h" ton="danger" /> }
          @else { <kb-statut libelle="À justifier" ton="alerte" /> }
        </ng-template>
        <ng-template kbCellule="action" let-a>
          @if (peutGerer()) { <button type="button" class="btn sm" (click)="ouvrir(a)">Traiter</button> }
        </ng-template>
      </kb-data-table>
    </div>
    @if (cible(); as c) {
      <kb-modale [titre]="'Justifier · ' + c.eleveNom" (fermer)="cible.set(null)">
        <p class="k" style="margin-top:0">{{ date(c.date) }} · {{ c.statut === 'retard' ? 'Retard' : 'Absence' }} · {{ c.classeNom }}</p>
        @if (c.justification?.piece) { <p>Pièce jointe par la famille : <strong>{{ c.justification!.piece }}</strong></p> }
        <label class="ch">Motif
          <select class="inp" [ngModel]="motif()" (ngModelChange)="motif.set($event)">
            @for (m of motifs; track m) { <option>{{ m }}</option> }
          </select>
        </label>
        <label class="ch">Précision (facultatif)<input class="inp" [ngModel]="precision()" (ngModelChange)="precision.set($event)" /></label>
        <div kbPied>
          <button type="button" class="btn" (click)="decider('refusee')">Refuser</button>
          <button type="button" class="btn p" (click)="decider('acceptee')">Accepter la justification</button>
        </div>
      </kb-modale>
    }
  `,
})
export class Absences {
  /** Filtre imposé par la route : 'justifications' (justificatifs reçus) ou 'toutes'. */
  readonly filtreRoute = input<'justifications' | 'toutes'>('toutes', { alias: 'filtre' });
  private readonly api = inject(PresencesApi);
  private readonly utilisateur = inject(Utilisateur);
  private readonly toasts = inject(Toasts);
  private readonly route = inject(ActivatedRoute);

  readonly espace = toSignal(this.route.paramMap.pipe(map((p) => (estEspace(p.get('espace')) ? (p.get('espace') as EspaceCode) : 'global'))), { initialValue: 'global' as EspaceCode });
  private readonly ancien = toSignal(this.route.queryParamMap.pipe(map((q) => q.has('ancien'))), { initialValue: false });
  readonly filtre = computed<'toutes' | 'justifications' | 'absences'>(() => (this.filtreRoute() === 'justifications' ? 'justifications' : this.ancien() ? 'absences' : 'toutes'));
  readonly titre = computed(() => (this.filtre() === 'justifications' ? 'Justificatifs reçus' : 'Absences à justifier'));
  readonly lignes = signal<AbsenceDto[]>([]);
  readonly cible = signal<AbsenceDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly motif = signal<MotifAbsence>('Maladie');
  readonly precision = signal('');
  readonly motifs = MOTIFS;
  readonly date = formaterDate;
  readonly peutGerer = computed(() => this.utilisateur.peut('presences', 'gerer', this.espace()));

  constructor() {
    effect(() => this.charger());
  }
  private charger(): void {
    this.api.absences(this.espace(), this.filtre()).subscribe((l) => this.lignes.set(l));
  }
  ouvrir(a: AbsenceDto): void {
    this.cible.set(a);
    this.motif.set(a.justification?.motif ?? 'Maladie');
    this.precision.set(a.justification?.precision ?? '');
    this.erreur.set(null);
  }
  decider(statut: 'acceptee' | 'refusee'): void {
    const c = this.cible();
    if (!c) return;
    this.api.justifier(c.presenceId, { statut, motif: this.motif(), precision: this.precision() }).subscribe({
      next: () => {
        this.cible.set(null);
        this.toasts.succes(statut === 'acceptee' ? 'Justification acceptée' : 'Justification refusée');
        this.charger();
      },
      error: (e) => {
        this.cible.set(null);
        this.erreur.set(messageErreur(e));
      },
    });
  }

  readonly cle = (a: AbsenceDto) => a.presenceId;
  readonly texte = (a: AbsenceDto) => `${a.eleveNom} ${a.classeNom}`;
  readonly colonnes: ColonneTable<AbsenceDto>[] = [
    { cle: 'eleve', titre: 'Élève', tri: (a) => a.eleveNom, texte: (a) => a.eleveNom, fixe: true },
    { cle: 'date', titre: 'Date', tri: (a) => a.date, texte: (a) => formaterDate(a.date) },
    { cle: 'type', titre: 'Nature', texte: (a) => (a.statut === 'retard' ? 'Retard' : 'Absence') },
    { cle: 'etat', titre: 'État', tri: (a) => a.ageHeures, texte: (a) => (a.justification ? 'Justificatif reçu' : 'À justifier') },
    { cle: 'action', titre: '', fixe: true, export: () => '' },
  ];
}
