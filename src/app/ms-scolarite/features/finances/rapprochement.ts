import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Bandeau, EtatVide } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate, formaterMontant } from '@shared/utils/format';
import { ElevesApi } from '../../data-access/api/eleves-api';
import { FinancesApi } from '../../data-access/api/finances-api';
import { FinancesEtat, espaceDeRoute } from '../../data-access/stores/finances-etat';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { EleveListeDto, VirementDto } from '../../util-modeles/dto';

/** Virements bancaires à associer à un élève (SFD § 5.13) : suggestions par nom du libellé et montant. */
@Component({
  selector: 'kb-finance-rapprochement',
  imports: [EtatVide, Bandeau, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .vir { display: grid; grid-template-columns: 1.2fr 1.6fr; gap: 20px; padding: 14px 0; border-bottom: 1px solid var(--kb-separateur); } .vir:last-child { border-bottom: 0; }
    .vir .m { font-size: 18px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .sug { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 6px 10px; border: 1px solid var(--kb-bord); border-radius: 10px; margin-bottom: 6px; }
    .res { max-height: 130px; overflow: auto; border: 1px solid var(--kb-bord); border-radius: 10px; margin-top: 6px; }
    .res button { display: block; width: 100%; text-align: left; padding: 6px 10px; border: 0; background: transparent; font: inherit; color: var(--kb-texte); cursor: pointer; } .res button:hover { background: var(--kb-primaire-doux); }
    code { font-size: 12px; }
    @media (max-width: 800px) { .vir { grid-template-columns: 1fr; } }
  `,
  template: `
    @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
    <section class="card">
      @for (v of liste(); track v.id) {
        <div class="vir">
          <div>
            <div class="m">{{ montant(v.montant) }}</div>
            <div><code>{{ v.reference }}</code> · {{ date(v.dateHeure) }}</div>
            <div class="k">Libellé bancaire : {{ v.libelleBancaire }}</div>
            <div class="k">Payeur : {{ v.payeur }}</div>
          </div>
          <div>
            @if (v.suggestions.length) {
              <strong style="font-size:13px">Élèves suggérés</strong>
              @for (s of v.suggestions; track s.eleveId) {
                <div class="sug">
                  <span>{{ s.nom }} · {{ s.classeNom }}<span class="k"> · reste dû {{ montant(s.reste) }}</span></span>
                  @if (peutGerer()) { <button type="button" class="btn sm p" (click)="associer(v, s.eleveId)">Associer</button> }
                </div>
              }
            } @else { <span class="k">Aucune suggestion automatique.</span> }
            @if (peutGerer()) {
              <input class="inp" style="width:100%;box-sizing:border-box;margin-top:6px" type="search" placeholder="Chercher un autre élève…" [ngModel]="recherches()[v.id] ?? ''" (ngModelChange)="chercher(v.id, $event)" />
              @if (propositions(v.id).length) { <div class="res">@for (e of propositions(v.id); track e.id) { <button type="button" (click)="associer(v, e.id)">{{ e.prenom }} {{ e.nom }} · {{ e.classeNom }}</button> }</div> }
            }
          </div>
        </div>
      } @empty { <kb-etat-vide icone="finances" titre="Tout est rapproché" texte="Aucun virement en attente d'association." /> }
    </section>
  `,
})
export class FinanceRapprochement {
  private readonly api = inject(FinancesApi);
  private readonly elevesApi = inject(ElevesApi);
  private readonly toasts = inject(Toasts);
  private readonly etat = inject(FinancesEtat);
  private readonly utilisateur = inject(Utilisateur);
  readonly espace = espaceDeRoute();
  readonly liste = signal<VirementDto[]>([]);
  readonly eleves = signal<EleveListeDto[]>([]);
  readonly recherches = signal<Record<string, string>>({});
  readonly erreur = signal<string | null>(null);
  readonly montant = formaterMontant;
  readonly date = formaterDate;
  readonly peutGerer = computed(() => this.utilisateur.peut('finances', 'gerer'));

  constructor() {
    effect(() => {
      const e = this.espace();
      this.etat.version();
      untracked(() => {
        this.api.virements(e).subscribe((l) => this.liste.set(l));
        if (!this.eleves().length) this.elevesApi.liste(e).subscribe((l) => this.eleves.set(l));
      });
    });
  }

  chercher(id: string, q: string): void {
    this.recherches.update((r) => ({ ...r, [id]: q }));
  }
  propositions(id: string): EleveListeDto[] {
    const q = (this.recherches()[id] ?? '').trim().toLowerCase();
    if (q.length < 2) return [];
    return this.eleves().filter((e) => `${e.prenom} ${e.nom} ${e.matricule}`.toLowerCase().includes(q)).slice(0, 6);
  }
  associer(v: VirementDto, eleveId: string): void {
    this.erreur.set(null);
    this.api.rapprocher(v.id, eleveId).subscribe({
      next: () => {
        this.etat.modifie();
        this.toasts.succes('Virement rapproché, reçu émis');
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
}
