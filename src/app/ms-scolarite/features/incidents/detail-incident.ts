import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Bandeau, PageHeader, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate } from '@shared/utils/format';
import { retourArriere } from '@shared/utils/retour';
import { IncidentsApi } from '../../data-access/api/incidents-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { IncidentDto } from '../../util-modeles/dto';
import { STATUTS_INCIDENT } from '../../util-modeles/libelles';

const MESURES = [
  { code: 'aucune', libelle: 'Aucune mesure' },
  { code: 'convocation', libelle: 'Convocation des parents' },
  { code: 'avertissement', libelle: 'Avertissement' },
  { code: 'blame', libelle: 'Blâme' },
  { code: 'exclusion_temporaire', libelle: 'Exclusion temporaire (direction)' },
];

/** Détail d'un incident : information de la famille, lecture, clôture, suivi disciplinaire (SFD § 5.12). */
@Component({
  selector: 'kb-detail-incident',
  imports: [FormsModule, Bandeau, PageHeader, Statut],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .sep {
      border-top: 1px solid var(--kb-separateur);
      margin: 14px 0 0;
      padding-top: 14px;
    }
    textarea.inp {
      min-height: 90px;
    }
  `,
  template: `
    @if (incident(); as i) {
      <kb-page-header [titre]="i.type + ' · ' + i.eleveNom">
        <button type="button" class="btn" (click)="retour()">Retour</button>
      </kb-page-header>
      <div class="page etroite">
        <section class="card">
          <dl class="def">
            <dt>Date</dt>
            <dd>{{ jour(i.dateHeure) }} à {{ i.dateHeure.slice(11, 16) }}</dd>
            <dt>Classe</dt>
            <dd>{{ i.classeNom }}</dd>
            <dt>Lieu</dt>
            <dd>{{ i.lieu }}</dd>
            <dt>Déclaré par</dt>
            <dd>{{ i.declarant }}</dd>
            <dt>Description</dt>
            <dd>{{ i.description }}</dd>
            <dt>Soins</dt>
            <dd>{{ i.soins }}</dd>
            <dt>Famille</dt>
            <dd>
              <kb-statut [libelle]="st(i).libelle" [ton]="st(i).ton" />
              @if (i.famillePrevenueLe) {
                <span class="k">
                  · prévenue le {{ jour(i.famillePrevenueLe) }} à
                  {{ i.famillePrevenueLe.slice(11, 16) }}</span
                >
              }
              @if (i.signatureDemandee) {
                <span class="k"> · signature demandée</span>
              }
            </dd>
          </dl>
          @if (erreur()) {
            <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau>
          }
          @if (i.peutGerer) {
            <div class="cluster">
              @if (i.statut === 'declare') {
                <button type="button" class="btn p" (click)="prevenir(i)">
                  Prévenir la famille
                </button>
              }
              @if (i.statut === 'famille_prevenue') {
                <button type="button" class="btn" (click)="lu(i)">Marquer comme lu (démo)</button>
              }
              @if (i.statut !== 'declare' && i.statut !== 'clos') {
                <button type="button" class="btn" (click)="clore(i)">Clore l'incident</button>
              }
            </div>
            <div class="sep">
              <h3 class="h">Suivi disciplinaire</h3>
              <label class="ch"
                >Faits<textarea
                  class="inp"
                  [ngModel]="faits()"
                  (ngModelChange)="faits.set($event)"
                ></textarea>
              </label>
              <label class="ch"
                >Mesure<select
                  class="inp"
                  [ngModel]="mesure()"
                  (ngModelChange)="mesure.set($event)"
                >
                  @for (m of mesures; track m.code) {
                    <option [value]="m.code">{{ m.libelle }}</option>
                  }
                </select></label
              >
              <label class="ch"
                >Suivi<input class="inp" [ngModel]="suivi()" (ngModelChange)="suivi.set($event)"
              /></label>
              <button type="button" class="btn" (click)="enregistrerDiscipline(i)">
                Enregistrer le suivi
              </button>
            </div>
          }
        </section>
      </div>
    } @else if (erreur()) {
      <div class="page">
        <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau>
      </div>
    }
  `,
})
export class DetailIncident {
  readonly id = input.required<string>();
  private readonly api = inject(IncidentsApi);
  private readonly toasts = inject(Toasts);
  readonly espace = espaceDeRoute();
  private readonly revenir = retourArriere();
  readonly retour = () => this.revenir(['/', this.espace(), 'incidents']);
  readonly incident = signal<IncidentDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly faits = signal('');
  readonly mesure = signal('aucune');
  readonly suivi = signal('');
  readonly mesures = MESURES;
  readonly jour = formaterDate;
  readonly st = (i: IncidentDto) =>
    i.statut === 'famille_prevenue' && i.signatureDemandee
      ? { libelle: 'Signature demandée', ton: 'alerte' as const }
      : STATUTS_INCIDENT[i.statut];

  constructor() {
    effect(() => {
      const espace = this.espace();
      const id = this.id();
      untracked(() =>
        this.api.liste(espace).subscribe({
          next: (l) => {
            const i = l.find((x) => x.id === id);
            if (!i) {
              this.erreur.set('Incident introuvable.');
              return;
            }
            this.faits.set(i.discipline?.faits ?? '');
            this.mesure.set(i.discipline?.mesure ?? 'aucune');
            this.suivi.set(i.discipline?.suivi ?? '');
            this.incident.set(i);
          },
          error: (e) => this.erreur.set(messageErreur(e)),
        }),
      );
    });
  }

  private action(obs: ReturnType<IncidentsApi['prevenir']>, message: string): void {
    this.erreur.set(null);
    obs.subscribe({
      next: (i) => {
        this.incident.set(i);
        this.toasts.succes(message);
      },
      error: (e) => this.erreur.set(messageErreur(e)),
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
    this.action(
      this.api.discipline(i.id, {
        faits: this.faits(),
        mesure: this.mesure(),
        suivi: this.suivi(),
      }),
      'Suivi enregistré',
    );
  }
}
