import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Bandeau, PageHeader } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { retourArriere } from '@shared/utils/retour';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate, formaterMontant } from '@shared/utils/format';
import { ElevesApi } from '../../data-access/api/eleves-api';
import { FinancesApi } from '../../data-access/api/finances-api';
import { FinancesEtat, espaceDeRoute } from '../../data-access/stores/finances-etat';
import { EcheancierEleveDto, EleveListeDto, PaiementLigneDto } from '../../util-modeles/dto';
import { MODES_PAIEMENT } from '../../util-modeles/libelles';
import { ModePaiement } from '../../util-modeles/modeles';

/**
 * Enregistrement d'un paiement (SFD § 5.13) : choix des échéances, montant (partiel possible), mode.
 * Mobile Money : le paiement reste « en cours » jusqu'à la confirmation de l'opérateur (simulée ici).
 * Partagé entre l'écran Finances et l'onglet Finances de la fiche élève.
 */
@Component({
  selector: 'kb-nouveau-paiement',
  imports: [PageHeader, FormsModule, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .ligne {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 0;
      border-bottom: 1px solid var(--kb-separateur);
    }
    .ligne:last-child {
      border-bottom: 0;
    }
    .ligne .lib {
      flex: 1;
    }
    .ligne .m {
      font-variant-numeric: tabular-nums;
      font-weight: 600;
    }
    .modes {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 12px;
    }
    .modes label {
      border: 1px solid var(--kb-bord);
      border-radius: 10px;
      padding: 8px 12px;
      cursor: pointer;
      font-size: 13px;
    }
    .modes label.on {
      border-color: var(--kb-primaire);
      background: var(--kb-primaire-doux);
      font-weight: 600;
    }
    .attente {
      text-align: center;
      padding: 8px 0;
    }
    .attente h3 {
      margin: 8px 0 4px;
    }
    .total {
      display: flex;
      justify-content: space-between;
      font-weight: 700;
      padding: 10px 0 0;
    }
  `,
  template: `
    <kb-page-header
      [titre]="
        etape() === 'attente'
          ? 'Paiement Mobile Money en cours'
          : etape() === 'fait'
            ? 'Paiement enregistré'
            : 'Enregistrer un paiement'
      "
    >
      <button type="button" class="btn" (click)="retour()">Retour</button>
    </kb-page-header>
    <div class="page etroite">
      <section class="card">
        @switch (etape()) {
          @case ('saisie') {
            @if (!ech()) {
              <label class="ch"
                >Élève
                <input
                  class="inp"
                  type="search"
                  placeholder="Nom, prénom ou matricule"
                  [ngModel]="recherche()"
                  (ngModelChange)="recherche.set($event)"
                />
              </label>
              @if (suggestions().length) {
                <div class="res">
                  @for (e of suggestions(); track e.id) {
                    <button type="button" (click)="choisir(e.id)">
                      {{ e.prenom }} {{ e.nom }} · {{ e.classeNom }}
                    </button>
                  }
                </div>
              }
            } @else {
              <p style="margin:0 0 10px">
                <strong>{{ ech()!.eleveNom }}</strong> · {{ ech()!.classeNom }}
                <span class="k">· reste dû {{ montant(ech()!.reste) }}</span>
              </p>
              @if (dues().length) {
                <div role="group" aria-label="Échéances à payer">
                  @for (l of dues(); track l.id) {
                    <label class="ligne">
                      <input
                        type="checkbox"
                        [checked]="coche().has(l.id)"
                        (change)="basculer(l.id)"
                      />
                      <span class="lib"
                        >{{ l.libelle
                        }}<span class="k" style="display:block"
                          >échéance {{ date(l.echeance)
                          }}{{ l.statut === 'en_retard' ? ' · en retard' : '' }}</span
                        ></span
                      >
                      <span class="m">{{ montant(l.reste) }}</span>
                    </label>
                  }
                </div>
                <div class="total">
                  <span>Sélection</span><span>{{ montant(selection()) }}</span>
                </div>
                <label class="ch" style="margin-top:12px"
                  >Montant encaissé (F CFA)
                  <input
                    class="inp"
                    type="number"
                    min="1"
                    step="500"
                    name="montant"
                    [ngModel]="saisie()"
                    (ngModelChange)="saisie.set($event)"
                  />
                  <span class="k" style="font-weight:400"
                    >Un paiement partiel est possible : il est réparti dans l'ordre des
                    échéances.</span
                  >
                </label>
                <div class="modes" role="radiogroup" aria-label="Mode de paiement">
                  @for (m of modes; track m.code) {
                    <label [class.on]="mode() === m.code"
                      ><input
                        type="radio"
                        name="mode"
                        [value]="m.code"
                        [checked]="mode() === m.code"
                        (change)="mode.set(m.code)"
                      />
                      {{ m.libelle }}</label
                    >
                  }
                </div>
                @if (mobile()) {
                  <label class="ch"
                    >Numéro Mobile Money du payeur<input
                      class="inp"
                      name="tel"
                      placeholder="+223 70 00 00 00"
                      [ngModel]="telephone()"
                      (ngModelChange)="telephone.set($event)"
                  /></label>
                }
              } @else {
                <kb-bandeau ton="succes"
                  >Aucune échéance à payer : cet élève est à jour.</kb-bandeau
                >
              }
            }
            @if (erreur()) {
              <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau>
            }
          }
          @case ('attente') {
            <div class="attente">
              <p>
                Une demande de paiement de <strong>{{ montant(resultat()!.montant) }}</strong> a été
                envoyée au <strong>{{ telephone() }}</strong>.
              </p>
              <h3>En attente de la validation du payeur</h3>
              <p class="k">
                Référence {{ resultat()!.reference }} · la demande expire automatiquement au bout du
                délai prévu (SFD § 5.13).
              </p>
              <p class="k">Simulation : choisir l'issue renvoyée par l'opérateur.</p>
              @if (erreur()) {
                <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau>
              }
            </div>
          }
          @case ('fait') {
            <kb-bandeau [ton]="resultat()?.statut === 'annule' ? 'danger' : 'succes'">
              @if (resultat()?.statut === 'annule') {
                Le paiement {{ resultat()!.reference }} a échoué : aucune somme n'a été débitée.
              } @else {
                Paiement {{ resultat()!.reference }} de
                {{ montant(resultat()!.montant) }} enregistré. La famille reçoit un SMS de
                confirmation.
              }
            </kb-bandeau>
          }
        }
      </section>
      <div class="actions-form">
        @switch (etape()) {
          @case ('saisie') {
            <button type="button" class="btn" (click)="retour()">Annuler</button>
            <button
              type="button"
              class="btn p"
              [disabled]="!peutValider() || enCours()"
              (click)="valider()"
            >
              {{ mobile() ? 'Envoyer la demande' : 'Encaisser' }}
            </button>
          }
          @case ('attente') {
            <button type="button" class="btn" [disabled]="enCours()" (click)="issue('echec')">
              Refusé / échec
            </button>
            <button type="button" class="btn p" [disabled]="enCours()" (click)="issue('succes')">
              Paiement validé
            </button>
          }
          @case ('fait') {
            @if (resultat()?.statut === 'valide') {
              <button type="button" class="btn" (click)="voirRecu()">Voir le reçu</button>
            }
            <button type="button" class="btn p" (click)="retour()">Terminer</button>
          }
        }
      </div>
    </div>
  `,
})
export class NouveauPaiement {
  private readonly api = inject(FinancesApi);
  private readonly elevesApi = inject(ElevesApi);
  private readonly toasts = inject(Toasts);

  /** Élève déjà connu (paramètre ?eleveId=) ; sinon recherche dans la page. */
  readonly eleveId = input<string>();
  private readonly router = inject(Router);
  private readonly etat = inject(FinancesEtat);
  private readonly espace = espaceDeRoute();
  private readonly revenir = retourArriere();
  readonly retour = () => this.revenir(['/', this.espace(), 'finances']);

  readonly ech = signal<EcheancierEleveDto | null>(null);
  readonly eleves = signal<EleveListeDto[]>([]);
  readonly recherche = signal('');
  readonly coche = signal<Set<string>>(new Set());
  readonly saisie = signal<number | null>(null);
  readonly mode = signal<ModePaiement>('especes');
  readonly telephone = signal('+223 ');
  readonly erreur = signal<string | null>(null);
  readonly enCours = signal(false);
  readonly etape = signal<'saisie' | 'attente' | 'fait'>('saisie');
  readonly resultat = signal<PaiementLigneDto | null>(null);
  readonly modes = (Object.keys(MODES_PAIEMENT) as ModePaiement[])
    .filter((m) => m !== 'cheque')
    .map((code) => ({ code, libelle: MODES_PAIEMENT[code] }));
  readonly montant = formaterMontant;
  readonly date = formaterDate;

  readonly mobile = computed(() => this.mode() === 'orange_money' || this.mode() === 'moov_money');
  readonly dues = computed(() => this.ech()?.lignes.filter((l) => l.reste > 0) ?? []);
  readonly selection = computed(() =>
    this.dues()
      .filter((l) => this.coche().has(l.id))
      .reduce((s, l) => s + l.reste, 0),
  );
  readonly suggestions = computed(() => {
    const q = this.recherche().trim().toLowerCase();
    if (q.length < 2) return [];
    return this.eleves()
      .filter((e) => `${e.prenom} ${e.nom} ${e.matricule}`.toLowerCase().includes(q))
      .slice(0, 8);
  });
  readonly peutValider = computed(
    () => !!this.ech() && this.coche().size > 0 && (this.saisie() ?? 0) > 0,
  );

  constructor() {
    queueMicrotask(() => {
      const id = this.eleveId();
      if (id) this.choisir(id);
      else this.elevesApi.liste('global').subscribe((l) => this.eleves.set(l));
    });
  }

  choisir(id: string): void {
    this.api.eleve(id).subscribe({
      next: (e) => {
        this.ech.set(e);
        this.coche.set(
          new Set(e.lignes.filter((l) => l.reste > 0 && l.statut !== 'a_venir').map((l) => l.id)),
        );
        if (!this.coche().size)
          this.coche.set(
            new Set(
              e.lignes
                .filter((l) => l.reste > 0)
                .slice(0, 1)
                .map((l) => l.id),
            ),
          );
        this.saisie.set(this.selection());
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  basculer(id: string): void {
    this.coche.update((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
    this.saisie.set(this.selection());
  }

  valider(): void {
    const e = this.ech();
    if (!e) return;
    this.erreur.set(null);
    this.enCours.set(true);
    this.api
      .payer({
        eleveId: e.eleveId,
        montant: Number(this.saisie()),
        mode: this.mode(),
        ligneIds: [...this.coche()],
        telephone: this.mobile() ? this.telephone() : undefined,
      })
      .subscribe({
        next: (p) => {
          this.enCours.set(false);
          this.resultat.set(p);
          if (p.statut === 'en_cours') this.etape.set('attente');
          else this.fin(p);
        },
        error: (err) => {
          this.enCours.set(false);
          this.erreur.set(messageErreur(err));
        },
      });
  }

  issue(i: 'succes' | 'echec'): void {
    this.enCours.set(true);
    this.api.confirmer(this.resultat()!.id, i).subscribe({
      next: (p) => {
        this.enCours.set(false);
        this.resultat.set(p);
        this.fin(p);
      },
      error: (err) => {
        this.enCours.set(false);
        this.erreur.set(messageErreur(err));
      },
    });
  }

  voirRecu(): void {
    void this.router.navigate(['/', this.espace(), 'finances', 'recus', this.resultat()!.id], {
      replaceUrl: true,
    });
  }

  private fin(p: PaiementLigneDto): void {
    this.etape.set('fait');
    if (p.statut === 'valide') this.toasts.succes('Paiement enregistré');
    this.etat.modifie();
  }
}
