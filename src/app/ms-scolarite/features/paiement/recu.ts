import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { imprimer } from '@shared/export/export';
import { Bandeau, PageHeader } from '@shared/ui/petits-composants';
import { retourArriere } from '@shared/utils/retour';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate, formaterMontant } from '@shared/utils/format';
import { FinancesApi } from '../../data-access/api/finances-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { RecuDto } from '../../util-modeles/dto';
import { MODES_PAIEMENT } from '../../util-modeles/libelles';

/** Reçu de paiement imprimable ; un paiement annulé porte la mention et son contre-reçu (SFD § 5.13). */
@Component({
  selector: 'kb-recu-paiement',
  imports: [PageHeader, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .recu {
      border: 1px dashed var(--kb-bord-fort, var(--kb-bord));
      border-radius: 10px;
      padding: 18px 20px;
      position: relative;
    }
    .recu h3 {
      margin: 0;
      font-size: 16px;
    }
    .recu .ent {
      text-align: center;
      border-bottom: 1px solid var(--kb-separateur);
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    dl {
      display: grid;
      grid-template-columns: 130px 1fr;
      gap: 6px 12px;
      margin: 0 0 12px;
    }
    dt {
      color: var(--kb-texte-3);
      font-size: 13px;
    }
    dd {
      margin: 0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    td {
      padding: 6px 0;
      border-bottom: 1px solid var(--kb-separateur);
    }
    td:last-child {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .tot {
      display: flex;
      justify-content: space-between;
      font-size: 17px;
      font-weight: 700;
      padding-top: 10px;
    }
    .annule {
      color: var(--kb-danger);
      font-weight: 700;
      text-align: center;
      letter-spacing: 0.08em;
      margin-bottom: 8px;
    }
  `,
  template: `
    <kb-page-header [titre]="'Reçu de paiement'">
      <button type="button" class="btn" (click)="retour()">Retour</button>
    </kb-page-header>
    <div class="page etroite">
      <section class="card">
        @if (erreur()) {
          <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau>
        }
        @if (r(); as r) {
          <div class="recu zone-impression">
            <div class="ent">
              <h3>{{ r.etablissement.nom }}</h3>
              <span class="k"
                >{{ r.etablissement.quartier }}, {{ r.etablissement.commune }} ·
                {{ r.etablissement.telephone }}</span
              >
            </div>
            @if (r.statut === 'annule') {
              <div class="annule">PAIEMENT ANNULÉ</div>
            }
            <dl>
              <dt>Référence</dt>
              <dd>
                <code>{{ r.reference }}</code>
              </dd>
              <dt>Date</dt>
              <dd>{{ date(r.dateHeure) }} à {{ r.dateHeure.slice(11, 16) }}</dd>
              <dt>Reçu de</dt>
              <dd>{{ r.payeur }}</dd>
              <dt>Pour</dt>
              <dd>{{ r.eleves.join(', ') }}</dd>
              <dt>Mode</dt>
              <dd>{{ modes[r.mode] ?? r.mode }}</dd>
              <dt>Encaissé par</dt>
              <dd>{{ r.encaissePar }}</dd>
            </dl>
            <table>
              <tbody>
                @for (l of r.lignes; track $index) {
                  <tr>
                    <td>{{ l.libelle }}</td>
                    <td>{{ montant(l.montant) }}</td>
                  </tr>
                }
              </tbody>
            </table>
            <div class="tot">
              <span>Total</span><span>{{ montant(r.montant) }}</span>
            </div>
            @if (r.annulation; as a) {
              <p class="k" style="margin:10px 0 0">
                Annulé le {{ date(a.date) }} · {{ a.motif }} · contre-reçu {{ a.contreRecu }}
              </p>
            }
          </div>
        }
      </section>
      <div class="actions-form">
        <button type="button" class="btn p" [disabled]="!r()" (click)="imprimer()">
          Imprimer / PDF
        </button>
      </div>
    </div>
  `,
})
export class RecuPaiement {
  private readonly api = inject(FinancesApi);
  readonly id = input.required<string>();
  private readonly espace = espaceDeRoute();
  private readonly revenir = retourArriere();
  readonly retour = () => this.revenir(['/', this.espace(), 'finances']);
  readonly r = signal<RecuDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly modes: Record<string, string> = MODES_PAIEMENT;
  readonly montant = formaterMontant;
  readonly date = formaterDate;
  readonly imprimer = () => imprimer(true);

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() =>
        this.api
          .recu(id)
          .subscribe({
            next: (x) => this.r.set(x),
            error: (e) => this.erreur.set(messageErreur(e)),
          }),
      );
    });
  }
}
