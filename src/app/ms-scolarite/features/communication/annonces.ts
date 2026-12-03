import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Bandeau, EtatVide, Progress, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate, formaterNombre } from '@shared/utils/format';
import { CommunicationApi } from '../../data-access/api/communication-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { AnnonceDto } from '../../util-modeles/dto';

const STATUTS = {
  envoyee: { libelle: 'Envoyée', ton: 'succes' as const },
  programmee: { libelle: 'Programmée', ton: 'info' as const },
  brouillon: { libelle: 'Brouillon', ton: 'neutre' as const },
};

/** Annonces aux familles : établissement, cycle, niveau ou classe ; envoi immédiat, programmé ou brouillon (SFD § 5.14). */
@Component({
  selector: 'kb-communication-annonces',
  imports: [RouterLink, Bandeau, EtatVide, Statut, Progress],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .ann { padding: 16px 0; border-bottom: 1px solid var(--kb-separateur); } .ann:last-child { border-bottom: 0; }
    .tete { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; flex-wrap: wrap; }
    .tete h3 { margin: 0 0 4px; font-size: 15px; } .corps { margin: 6px 0; color: var(--kb-texte-2); }
    .lus { display: flex; align-items: center; gap: 10px; max-width: 360px; font-size: 13px; }
  `,
  template: `
    <section class="card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h2 class="h" style="margin:0">Annonces</h2>
        @if (peutEcrire()) { <a class="btn p" routerLink="nouvelle">Nouvelle annonce</a> }
      </div>
      @if (message()) { <kb-bandeau ton="succes">{{ message() }}</kb-bandeau> }
      @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
      @for (a of liste(); track a.id) {
        <article class="ann">
          <div class="tete">
            <div>
              <h3>{{ a.titre }}</h3>
              <span class="k">{{ a.cibleLibelle }} · {{ a.auteur }} · {{ quand(a) }}</span>
            </div>
            <kb-statut [libelle]="st[a.statut].libelle" [ton]="st[a.statut].ton" />
          </div>
          <p class="corps">{{ a.contenu }}</p>
          @if (a.action; as x) { <p class="k" style="margin:0 0 6px">Réponse demandée : {{ x.libelle }}{{ x.echeance ? ' avant le ' + date(x.echeance) : '' }} · {{ x.oui }} oui · {{ x.non }} non · {{ x.sansReponse }} sans réponse</p> }
          @if (a.statut === 'envoyee') { <div class="lus"><span>{{ a.lus }} / {{ a.destinataires }} lus</span><kb-progress [pourcent]="pourcent(a)" /></div> }
          @else { <span class="k">{{ a.destinataires }} destinataires</span> }
          @if (a.peutGerer && a.statut !== 'envoyee') {
            <div class="cluster" style="margin-top:8px">
              <button type="button" class="btn sm p" (click)="envoyer(a)">Envoyer maintenant</button>
              <button type="button" class="btn sm" (click)="supprimer(a)">Supprimer</button>
            </div>
          }
        </article>
      } @empty { <kb-etat-vide icone="communication" titre="Aucune annonce" texte="Les annonces envoyées aux familles apparaîtront ici." /> }
    </section>
  `,
})
export class CommunicationAnnonces {
  private readonly api = inject(CommunicationApi);
  private readonly toasts = inject(Toasts);
  private readonly utilisateur = inject(Utilisateur);
  readonly espace = espaceDeRoute();
  readonly liste = signal<AnnonceDto[]>([]);
  readonly message = signal<string | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly st = STATUTS;
  readonly date = formaterDate;
  readonly nombre = formaterNombre;
  readonly peutEcrire = computed(() => this.utilisateur.peut('communication', 'gerer'));

  constructor() {
    effect(() => {
      this.espace();
      untracked(() => {
        this.recharger();
      });
    });
  }

  private recharger(): void {
    this.api.annonces(this.espace()).subscribe((l) => this.liste.set(l));
  }

  quand(a: AnnonceDto): string {
    if (a.statut === 'envoyee') return `envoyée le ${formaterDate(a.envoyeeLe)} à ${a.envoyeeLe?.slice(11, 16)}`;
    if (a.statut === 'programmee') return `envoi prévu le ${formaterDate(a.programmeeLe)} à ${a.programmeeLe?.slice(11, 16)}`;
    return `créée le ${formaterDate(a.creeLe)}`;
  }
  pourcent(a: AnnonceDto): number {
    return a.destinataires ? Math.round((a.lus / a.destinataires) * 100) : 0;
  }

  envoyer(a: AnnonceDto): void {
    this.erreur.set(null);
    this.api.envoyerAnnonce(a.id).subscribe({
      next: (x) => {
        this.liste.update((l) => l.map((y) => (y.id === x.id ? x : y)));
        this.toasts.succes(`Annonce envoyée à ${x.destinataires} familles`);
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  supprimer(a: AnnonceDto): void {
    this.erreur.set(null);
    this.api.supprimerAnnonce(a.id).subscribe({
      next: () => {
        this.liste.update((l) => l.filter((y) => y.id !== a.id));
        this.toasts.succes('Annonce supprimée');
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
}
