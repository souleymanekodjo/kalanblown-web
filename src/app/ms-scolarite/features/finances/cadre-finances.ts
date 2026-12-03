import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Bandeau, Kpi, PageHeader } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterMontant, formaterNombre, nomMois, pluriel } from '@shared/utils/format';
import { FinancesApi } from '../../data-access/api/finances-api';
import { FinancesEtat, espaceDeRoute } from '../../data-access/stores/finances-etat';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { FinanceResumeDto } from '../../util-modeles/dto';
import { ModalePaiement } from '../../ui/modale-paiement';
import { ModaleRecu } from '../../ui/modale-recu';

/** Cadre de l'écran Finances : indicateurs du jour et du mois, onglets, actions globales (SFD § 5.13). */
@Component({
  selector: 'kb-cadre-finances',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PageHeader, Kpi, Bandeau, ModalePaiement, ModaleRecu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .onglets { display: flex; gap: 4px; border-bottom: 1px solid var(--kb-separateur); margin-bottom: 4px; }
    .onglets a { padding: 10px 14px; text-decoration: none; color: var(--kb-texte-2); border-bottom: 2px solid transparent; font-weight: 500; display: inline-flex; gap: 6px; align-items: center; }
    .onglets a.on { color: var(--kb-primaire); border-color: var(--kb-primaire); font-weight: 600; }
    .pill { background: var(--kb-alerte-doux); color: var(--kb-alerte); border-radius: 999px; padding: 0 7px; font-size: 12px; font-weight: 600; }
  `,
  template: `
    <kb-page-header titre="Finances" [sousTitre]="'Montants en francs CFA · ' + mois()">
      @if (peutGerer()) {
        <button type="button" class="btn" (click)="relancer()">Relancer les impayés</button>
        <button type="button" class="btn p" (click)="paiement.set(true)">Enregistrer un paiement</button>
      }
    </kb-page-header>
    <div class="page">
      @if (message()) { <kb-bandeau ton="succes">{{ message() }}</kb-bandeau> }
      @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
      @if (r(); as r) {
        <div class="grid-4">
          <kb-kpi titre="Encaissé aujourd'hui" [valeur]="montant(r.encaisseAujourdhui.montant)" [detail]="pluriel(r.encaisseAujourdhui.nombre, 'paiement')" ton="succes" />
          <kb-kpi [titre]="'Encaissé en ' + moisCourt()" [valeur]="montant(r.encaisseMois.montant)" [detail]="nombre(r.encaisseMois.pourcent, 1) + ' % de l\\'attendu'" />
          <kb-kpi titre="Impayés" [valeur]="montant(r.impayes.montant)" [detail]="pluriel(r.impayes.familles, 'famille') + ' · ' + r.impayes.enRetard + ' en retard'" [ton]="r.impayes.montant ? 'alerte' : 'succes'" />
          <kb-kpi titre="À rapprocher" [valeur]="pluriel(r.aRapprocher.nombre, 'virement')" [detail]="montant(r.aRapprocher.montant) + ' à associer'" [ton]="r.aRapprocher.nombre ? 'alerte' : 'neutre'" />
        </div>
      }
      <nav class="onglets" aria-label="Sections des finances">
        <a routerLink="." routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page">Paiements</a>
        <a routerLink="echeances" routerLinkActive="on" ariaCurrentWhenActive="page">Échéances et impayés @if (r()?.impayes?.familles) { <span class="pill">{{ r()!.impayes.familles }}</span> }</a>
        <a routerLink="rapprochement" routerLinkActive="on" ariaCurrentWhenActive="page">Rapprochement @if (r()?.aRapprocher?.nombre) { <span class="pill">{{ r()!.aRapprocher.nombre }}</span> }</a>
        <a routerLink="frais" routerLinkActive="on" ariaCurrentWhenActive="page">Grille des frais</a>
      </nav>
      <router-outlet />
    </div>
    @if (paiement()) { <kb-modale-paiement (fermer)="paiement.set(false)" (termine)="etat.modifie()" (recu)="recu.set($event.id); paiement.set(false)" /> }
    @if (recu(); as id) { <kb-modale-recu [paiementId]="id" (fermer)="recu.set(null)" /> }
  `,
})
export class CadreFinances {
  private readonly api = inject(FinancesApi);
  private readonly toasts = inject(Toasts);
  readonly etat = inject(FinancesEtat);
  private readonly utilisateur = inject(Utilisateur);
  readonly espace = espaceDeRoute();
  readonly r = signal<FinanceResumeDto | null>(null);
  readonly paiement = signal(false);
  readonly recu = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly montant = formaterMontant;
  readonly nombre = formaterNombre;
  readonly pluriel = pluriel;
  readonly peutGerer = () => this.utilisateur.peut('finances', 'gerer');

  constructor() {
    effect(() => {
      const e = this.espace();
      this.etat.version();
      untracked(() => this.api.resume(e).subscribe({ next: (x) => this.r.set(x), error: (err) => this.erreur.set(messageErreur(err)) }));
    });
  }

  mois(): string {
    const m = this.r()?.mois;
    return m ? `${nomMois(Number(m.slice(5, 7)) - 1)} ${m.slice(0, 4)}` : '';
  }
  moisCourt(): string {
    const m = this.r()?.mois;
    return m ? nomMois(Number(m.slice(5, 7)) - 1).toLowerCase() : '';
  }

  relancer(): void {
    this.message.set(null);
    this.erreur.set(null);
    this.api.relancer().subscribe({
      next: (x) => {
        this.etat.modifie();
        this.message.set(x.envoyees ? `${x.envoyees} relance${x.envoyees > 1 ? 's' : ''} envoyée${x.envoyees > 1 ? 's' : ''} par SMS aux familles en retard.` : 'Aucune famille à relancer (relancées il y a moins de 7 jours ou sous le seuil de retard).');
        this.toasts.succes('Relances traitées');
      },
      error: (err) => this.erreur.set(messageErreur(err)),
    });
  }
}
