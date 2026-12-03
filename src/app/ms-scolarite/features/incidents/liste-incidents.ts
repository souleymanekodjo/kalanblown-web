import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { CelluleDef, ColonneTable, DataTable, PastilleFiltre } from '@shared/ui/data-table';
import { Modale } from '@shared/ui/modale';
import { Bandeau, CyclePastille, Kpi, PageHeader, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate } from '@shared/utils/format';
import { ElevesApi } from '../../data-access/api/eleves-api';
import { IncidentsApi } from '../../data-access/api/incidents-api';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { EspaceCode, estEspace, libelleCycle } from '../../util-modeles/cycles';
import { EleveListeDto, IncidentDto } from '../../util-modeles/dto';
import { STATUTS_INCIDENT, TYPES_INCIDENT } from '../../util-modeles/libelles';

const MESURES = [
  { code: 'aucune', libelle: 'Aucune mesure' },
  { code: 'convocation', libelle: 'Convocation des parents' },
  { code: 'avertissement', libelle: 'Avertissement' },
  { code: 'blame', libelle: 'Blâme' },
  { code: 'exclusion_temporaire', libelle: 'Exclusion temporaire (direction)' },
];

/** Registre des incidents : déclaration, information de la famille, lecture, suivi disciplinaire (SFD § 5.12). */
@Component({
  selector: 'kb-liste-incidents',
  imports: [DataTable, CelluleDef, PageHeader, Kpi, Statut, CyclePastille, Modale, FormsModule, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; } textarea.inp { min-height: 70px; }
    .res { max-height: 160px; overflow: auto; border: 1px solid var(--kb-bord); border-radius: 10px; margin-top: 6px; }
    .res button { display: block; width: 100%; text-align: left; padding: 8px 12px; border: 0; background: transparent; font: inherit; color: var(--kb-texte); cursor: pointer; } .res button:hover { background: var(--kb-primaire-doux); }
    dl { display: grid; grid-template-columns: 140px 1fr; gap: 6px 12px; margin: 0 0 12px; } dt { color: var(--kb-texte-3); font-size: 13px; } dd { margin: 0; }
    .sep { border-top: 1px solid var(--kb-separateur); margin: 14px 0; padding-top: 14px; }
  `,
  template: `
    <kb-page-header titre="Incidents" [sousTitre]="liste().length + ' incidents enregistrés'">
      @if (peutDeclarer()) { <button type="button" class="btn p" (click)="ouvrirDeclaration()">Déclarer un incident</button> }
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
        <ng-template kbCellule="action" let-i><button type="button" class="btn sm" (click)="ouvrir(i)">Ouvrir</button></ng-template>
      </kb-data-table>
    </div>

    @if (detail(); as i) {
      <kb-modale [titre]="i.type + ' · ' + i.eleveNom" largeur="640px" (fermer)="detail.set(null)">
        <dl>
          <dt>Date</dt><dd>{{ jour(i.dateHeure) }} à {{ i.dateHeure.slice(11, 16) }}</dd>
          <dt>Classe</dt><dd>{{ i.classeNom }}</dd>
          <dt>Lieu</dt><dd>{{ i.lieu }}</dd>
          <dt>Déclaré par</dt><dd>{{ i.declarant }}</dd>
          <dt>Description</dt><dd>{{ i.description }}</dd>
          <dt>Soins</dt><dd>{{ i.soins }}</dd>
          <dt>Famille</dt><dd><kb-statut [libelle]="st(i).libelle" [ton]="st(i).ton" />@if (i.famillePrevenueLe) { <span class="k"> · prévenue le {{ jour(i.famillePrevenueLe) }} à {{ i.famillePrevenueLe.slice(11, 16) }}</span> }@if (i.signatureDemandee) { <span class="k"> · signature demandée</span> }</dd>
        </dl>
        @if (erreurDetail()) { <kb-bandeau ton="danger">{{ erreurDetail() }}</kb-bandeau> }
        @if (i.peutGerer) {
          <div class="cluster">
            @if (i.statut === 'declare') { <button type="button" class="btn p" (click)="prevenir(i)">Prévenir la famille</button> }
            @if (i.statut === 'famille_prevenue') { <button type="button" class="btn" (click)="lu(i)">Marquer comme lu (démo)</button> }
            @if (i.statut !== 'declare' && i.statut !== 'clos') { <button type="button" class="btn" (click)="clore(i)">Clore l'incident</button> }
          </div>
          <div class="sep">
            <h3 class="h">Suivi disciplinaire</h3>
            <label class="ch">Faits<textarea class="inp" [ngModel]="faits()" (ngModelChange)="faits.set($event)"></textarea></label>
            <label class="ch">Mesure<select class="inp" [ngModel]="mesure()" (ngModelChange)="mesure.set($event)">@for (m of mesures; track m.code) { <option [value]="m.code">{{ m.libelle }}</option> }</select></label>
            <label class="ch">Suivi<input class="inp" [ngModel]="suivi()" (ngModelChange)="suivi.set($event)" /></label>
            <button type="button" class="btn" (click)="enregistrerDiscipline(i)">Enregistrer le suivi</button>
          </div>
        }
      </kb-modale>
    }

    @if (declaration()) {
      <kb-modale titre="Déclarer un incident" (fermer)="declaration.set(false)">
        <label class="ch">Élève
          <input class="inp" type="search" placeholder="Nom, prénom ou matricule" [ngModel]="recherche()" (ngModelChange)="recherche.set($event); choisi.set(null)" />
        </label>
        @if (choisi(); as c) { <p class="k">Élève choisi : <strong>{{ c.prenom }} {{ c.nom }}</strong> · {{ c.classeNom }}</p> }
        @else if (suggestions().length) {
          <div class="res">@for (e of suggestions(); track e.id) { <button type="button" (click)="choisi.set(e)">{{ e.prenom }} {{ e.nom }} · {{ e.classeNom }}</button> }</div>
        }
        <label class="ch" style="margin-top:12px">Type<select class="inp" [ngModel]="type()" (ngModelChange)="type.set($event)"><option value="">— Choisir —</option>@for (t of types; track t) { <option [value]="t">{{ t }}</option> }</select></label>
        <label class="ch">Lieu<input class="inp" [ngModel]="lieu()" (ngModelChange)="lieu.set($event)" /></label>
        <label class="ch">Description<textarea class="inp" [ngModel]="description()" (ngModelChange)="description.set($event)"></textarea></label>
        <label class="ch">Soins donnés<input class="inp" [ngModel]="soins()" (ngModelChange)="soins.set($event)" /></label>
        <label><input type="checkbox" [ngModel]="signature()" (ngModelChange)="signature.set($event)" /> Demander la signature de la famille</label>
        @if (erreurModale()) { <kb-bandeau ton="danger">{{ erreurModale() }}</kb-bandeau> }
        <div kbPied><button type="button" class="btn" (click)="declaration.set(false)">Annuler</button><button type="button" class="btn p" (click)="declarer()">Enregistrer</button></div>
      </kb-modale>
    }
  `,
})
export class ListeIncidents {
  private readonly api = inject(IncidentsApi);
  private readonly elevesApi = inject(ElevesApi);
  private readonly toasts = inject(Toasts);
  private readonly utilisateur = inject(Utilisateur);
  private readonly route = inject(ActivatedRoute);
  readonly espace = toSignal(this.route.paramMap.pipe(map((p) => (estEspace(p.get('espace')) ? (p.get('espace') as EspaceCode) : 'global'))), { initialValue: 'global' as EspaceCode });
  readonly liste = signal<IncidentDto[]>([]);
  readonly detail = signal<IncidentDto | null>(null);
  readonly erreurDetail = signal<string | null>(null);
  readonly erreurModale = signal<string | null>(null);
  readonly faits = signal('');
  readonly mesure = signal('aucune');
  readonly suivi = signal('');
  readonly declaration = signal(false);
  readonly eleves = signal<EleveListeDto[]>([]);
  readonly recherche = signal('');
  readonly choisi = signal<EleveListeDto | null>(null);
  readonly type = signal('');
  readonly lieu = signal('');
  readonly description = signal('');
  readonly soins = signal('');
  readonly signature = signal(false);
  readonly types = TYPES_INCIDENT;
  readonly mesures = MESURES;
  readonly jour = formaterDate;
  readonly cyc = (c: string) => libelleCycle(c);
  readonly st = (i: IncidentDto) => (i.statut === 'famille_prevenue' && i.signatureDemandee ? { libelle: 'Signature demandée', ton: 'alerte' as const } : STATUTS_INCIDENT[i.statut]);
  readonly peutDeclarer = computed(() => this.utilisateur.peut('incidents', 'gerer'));
  readonly aPrevenir = computed(() => this.liste().filter((i) => i.statut === 'declare').length);
  readonly nbSignature = computed(() => this.liste().filter((i) => i.signatureDemandee && i.statut !== 'clos' && i.statut !== 'lu').length);
  readonly nbDiscipline = computed(() => this.liste().filter((i) => i.discipline && i.discipline.mesure !== 'aucune').length);
  readonly suggestions = computed(() => {
    const q = this.recherche().trim().toLowerCase();
    if (q.length < 2) return [];
    return this.eleves().filter((e) => `${e.prenom} ${e.nom} ${e.matricule}`.toLowerCase().includes(q)).slice(0, 8);
  });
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
  private maj(i: IncidentDto): void {
    this.liste.update((l) => l.map((x) => (x.id === i.id ? i : x)));
    this.detail.set(i);
  }
  ouvrir(i: IncidentDto): void {
    this.erreurDetail.set(null);
    this.faits.set(i.discipline?.faits ?? '');
    this.mesure.set(i.discipline?.mesure ?? 'aucune');
    this.suivi.set(i.discipline?.suivi ?? '');
    this.detail.set(i);
  }
  private action(obs: ReturnType<IncidentsApi['prevenir']>, message: string): void {
    this.erreurDetail.set(null);
    obs.subscribe({
      next: (i) => {
        this.maj(i);
        this.toasts.succes(message);
      },
      error: (e) => this.erreurDetail.set(messageErreur(e)),
    });
  }
  prevenir(i: IncidentDto): void {
    this.action(this.api.prevenir(i.id), 'Famille prévenue par message');
  }
  lu(i: IncidentDto): void {
    this.action(this.api.marquerLu(i.id), 'Lecture enregistrée');
  }
  clore(i: IncidentDto): void {
    this.action(this.api.clore(i.id), 'Incident clos');
  }
  enregistrerDiscipline(i: IncidentDto): void {
    this.action(this.api.discipline(i.id, { faits: this.faits(), mesure: this.mesure(), suivi: this.suivi() }), 'Suivi enregistré');
  }
  ouvrirDeclaration(): void {
    this.recherche.set('');
    this.choisi.set(null);
    this.type.set('');
    this.lieu.set('');
    this.description.set('');
    this.soins.set('');
    this.signature.set(false);
    this.erreurModale.set(null);
    if (!this.eleves().length) this.elevesApi.liste(this.espace()).subscribe((l) => this.eleves.set(l));
    this.declaration.set(true);
  }
  declarer(): void {
    this.api.declarer({ eleveId: this.choisi()?.id ?? '', type: this.type(), lieu: this.lieu(), description: this.description(), soins: this.soins(), signatureDemandee: this.signature() }).subscribe({
      next: (i) => {
        this.declaration.set(false);
        this.liste.update((l) => [i, ...l]);
        this.toasts.succes('Incident enregistré : pensez à prévenir la famille');
        this.ouvrir(i);
      },
      error: (e) => this.erreurModale.set(messageErreur(e)),
    });
  }
}
