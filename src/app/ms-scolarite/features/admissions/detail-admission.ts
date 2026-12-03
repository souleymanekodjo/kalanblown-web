import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Modale } from '@shared/ui/modale';
import { Bandeau, PageHeader, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate, formaterDateHeure, formaterMontant, formaterTelephone } from '@shared/utils/format';
import { AdmissionsApi } from '../../data-access/api/admissions-api';
import { Referentiel } from '../../data-access/stores/referentiel';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { AdmissionDetailDto } from '../../util-modeles/dto';
import { STATUTS_ADMISSION, TYPES_DOCUMENT } from '../../util-modeles/libelles';
import { StatutAdmission } from '../../util-modeles/modeles';

const ACTIONS: Record<StatutAdmission, { libelle: string; primaire?: boolean; motif?: boolean }> = {
  nouveau: { libelle: 'Rouvrir' },
  a_completer: { libelle: 'Demander des compléments' },
  en_verification: { libelle: 'Passer en vérification', primaire: true },
  accepte: { libelle: 'Accepter la demande', primaire: true },
  inscrit: { libelle: 'Inscrire définitivement', primaire: true },
  refuse: { libelle: 'Refuser', motif: true },
  abandonne: { libelle: 'Marquer abandonné', motif: true },
};

/** Dossier d'admission : pièces, historique, transitions autorisées (SFD § 5.3). */
@Component({
  selector: 'kb-detail-admission',
  imports: [FormsModule, RouterLink, PageHeader, Statut, Bandeau, Modale],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .grille { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 20px; align-items: start; }
    .grille > * { min-width: 0; }
    @media (max-width: 1000px) { .grille { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 600px) { dl.fiche { grid-template-columns: minmax(0, 1fr) !important; gap: 2px !important; } dl.fiche dd { margin-bottom: 8px !important; } .piece { flex-wrap: wrap; } }
    dl.fiche { display: grid; grid-template-columns: 150px 1fr; gap: 8px 12px; margin: 0; font-size: 14px; } dl.fiche dt { color: var(--kb-texte-3); } dl.fiche dd { margin: 0; }
    .piece { display: flex; gap: 10px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--kb-separateur); }
    .histo { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; font-size: 13.5px; }
    .histo small { display: block; color: var(--kb-texte-3); }
    .actions { display: flex; flex-direction: column; gap: 8px; }
    textarea.inp { width: 100%; box-sizing: border-box; min-height: 90px; }
  `,
  template: `
    @if (d(); as d) {
      <kb-page-header [titre]="d.demande.enfant.prenom + ' ' + d.demande.enfant.nom" [sousTitre]="d.demande.numero + ' · ' + d.niveauNom">
        <kb-statut [libelle]="st().libelle" [ton]="st().ton" />
        <a class="btn" [routerLink]="['/', espace(), 'admissions']">Retour à la liste</a>
      </kb-page-header>
      <div class="page">
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        @if (d.demande.statut === 'accepte' && d.piecesManquantes.length) {
          <kb-bandeau>Pièces obligatoires manquantes : {{ d.piecesManquantes.join(', ') }}.</kb-bandeau>
        }
        @if (d.demande.motif && (d.demande.statut === 'refuse' || d.demande.statut === 'abandonne')) {
          <kb-bandeau ton="info">Motif : {{ d.demande.motif }}</kb-bandeau>
        }
        <div class="grille">
          <div class="pile">
            <section class="card">
              <h2 class="h">Candidat</h2>
              <dl class="fiche">
                <dt>Né(e) le</dt><dd>{{ date(d.demande.enfant.dateNaissance) }} · {{ d.ageAu31Decembre }} ans au 31/12 @if (d.ageMinimal && d.ageAu31Decembre < d.ageMinimal) { <span class="txt-danger">(minimum {{ d.ageMinimal }})</span> } @if (d.demande.derogationAge) { · dérogation accordée }</dd>
                <dt>Sexe</dt><dd>{{ d.demande.enfant.sexe === 'F' ? 'Fille' : 'Garçon' }}</dd>
                <dt>Lieu de naissance</dt><dd>{{ d.demande.enfant.lieuNaissance || '—' }}</dd>
                <dt>Quartier</dt><dd>{{ d.demande.enfant.adresse || '—' }}</dd>
                <dt>Scolarité antérieure</dt><dd>{{ d.demande.scolariteAnterieure.etablissement || '—' }} {{ d.demande.scolariteAnterieure.derniereClasse }}</dd>
              </dl>
            </section>
            <section class="card">
              <h2 class="h">Responsables</h2>
              @for (r of d.demande.responsables; track $index) {
                <p style="margin:0 0 8px"><strong>{{ r.prenom }} {{ r.nom }}</strong> · {{ r.lien }}{{ r.principal ? ' (principal)' : '' }}<br /><span class="k">{{ tel(r.telephone) }}</span></p>
              }
              @if ((d.fratrie).length) {
                <kb-bandeau ton="info">Fratrie déjà inscrite : {{ d.fratrie[0].nom }} ({{ d.fratrie[0].classe }}). Remise fratrie appliquée.</kb-bandeau>
              }
            </section>
            <section class="card">
              <h2 class="h">Pièces du dossier</h2>
              @for (p of d.demande.pieces; track p.type) {
                <label class="piece">
                  <input type="checkbox" [checked]="p.recue" [disabled]="!peutGerer() || fige()" (change)="piece(p.type, $any($event.target).checked)" />
                  <span style="flex:1">{{ types[p.type] }}</span>
                  <span class="k">{{ p.obligatoire ? 'Obligatoire' : 'Facultative' }}</span>
                </label>
              }
            </section>
            <section class="card">
              <h2 class="h">Frais prévisionnels</h2>
              <table class="tbl">
                <thead><tr><th>Frais</th><th>Échéance</th><th class="num">Montant</th><th class="num">Remise</th></tr></thead>
                <tbody>
                  @for (l of d.frais; track $index) {
                    <tr><td>{{ l.libelle }}</td><td>{{ date(l.echeance) }}</td><td class="num">{{ montant(l.montant) }}</td><td class="num">{{ l.remise ? '− ' + montant(l.remise) : '—' }}</td></tr>
                  }
                </tbody>
              </table>
            </section>
          </div>
          <aside class="pile">
            <section class="card">
              <h2 class="h">Actions</h2>
              @if (d.transitions.length && peutGerer()) {
                <div class="actions">
                  @for (t of d.transitions; track t) {
                    <button type="button" class="btn" [class.p]="actions[t].primaire" [disabled]="enCours()" (click)="agir(t)">{{ actions[t].libelle }}</button>
                  }
                </div>
              } @else if (d.demande.statut === 'inscrit' && d.demande.eleveId) {
                <a class="btn p" [routerLink]="['/', d.cycle, 'eleves', d.demande.eleveId]">Ouvrir la fiche de l'élève</a>
              } @else {
                <p class="k">Aucune action possible pour ce statut.</p>
              }
              @if (!peutDecider() && peutGerer() && d.transitions.includes('accepte')) {
                <p class="k" style="margin-top:10px">L'acceptation est réservée à la direction.</p>
              }
            </section>
            <section class="card">
              <h2 class="h">Historique</h2>
              <ul class="histo">
                @for (h of historique(); track $index) {
                  <li><strong>{{ lib(h.statut) }}</strong>@if (h.commentaire) { · {{ h.commentaire }} }<small>{{ dateHeure(h.date) }}{{ nomAuteur(h.auteurId) }}</small></li>
                }
              </ul>
            </section>
          </aside>
        </div>
      </div>

      @if (modale(); as m) {
        <kb-modale [titre]="actions[m.statut].libelle" (fermer)="modale.set(null)">
          @if (m.statut === 'inscrit') {
            <p>Choisissez la classe d'affectation. Le matricule, les responsables, les documents et l'échéancier seront créés automatiquement.</p>
            @for (c of d.classesProposees; track c.id) {
              <label class="piece">
                <input type="radio" name="cl" [value]="c.id" [checked]="classe() === c.id" [disabled]="c.effectif >= c.capacite" (change)="classe.set(c.id)" />
                <span style="flex:1">{{ c.nom }}</span><span class="k">{{ c.effectif }}/{{ c.capacite }}{{ c.effectif >= c.capacite ? ' · complète' : '' }}</span>
              </label>
            } @empty { <kb-bandeau>Aucune classe disponible pour ce niveau.</kb-bandeau> }
          } @else {
            <label for="motif" style="font-weight:600;font-size:13px">Motif {{ actions[m.statut].motif ? '(obligatoire)' : '(facultatif)' }}</label>
            <textarea id="motif" class="inp" [ngModel]="motif()" (ngModelChange)="motif.set($event)"></textarea>
          }
          @if (erreurModale()) { <kb-bandeau ton="danger">{{ erreurModale() }}</kb-bandeau> }
          <div kbPied>
            <button type="button" class="btn" (click)="modale.set(null)">Annuler</button>
            <button type="button" class="btn p" [disabled]="enCours()" (click)="confirmer(m.statut)">Confirmer</button>
          </div>
        </kb-modale>
      }
    } @else if (erreur()) {
      <div class="page"><kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau></div>
    }
  `,
})
export class DetailAdmission {
  readonly espace = input.required<string>();
  readonly id = input.required<string>();
  private readonly api = inject(AdmissionsApi);
  private readonly ref = inject(Referentiel);
  private readonly utilisateur = inject(Utilisateur);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);

  readonly d = signal<AdmissionDetailDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly erreurModale = signal<string | null>(null);
  readonly enCours = signal(false);
  readonly modale = signal<{ statut: StatutAdmission } | null>(null);
  readonly motif = signal('');
  readonly classe = signal('');
  readonly actions = ACTIONS;
  readonly types = TYPES_DOCUMENT;
  readonly date = formaterDate;
  readonly dateHeure = formaterDateHeure;
  readonly montant = formaterMontant;
  readonly tel = formaterTelephone;
  readonly st = computed(() => STATUTS_ADMISSION[this.d()!.demande.statut]);
  readonly lib = (s: StatutAdmission) => STATUTS_ADMISSION[s].libelle;
  readonly historique = computed(() => [...(this.d()?.demande.historique ?? [])].reverse());
  readonly fige = computed(() => ['inscrit', 'refuse', 'abandonne'].includes(this.d()?.demande.statut ?? ''));
  readonly peutGerer = computed(() => this.utilisateur.peut('admissions', 'gerer', this.d()?.cycle ?? 'global'));
  readonly peutDecider = computed(() => this.utilisateur.permission('admissions.decider'));

  constructor() {
    queueMicrotask(() => this.charger());
  }

  private charger(): void {
    this.api.detail(this.id()).subscribe({
      next: (d) => {
        this.d.set(d);
        this.classe.set(d.demande.classeId ?? '');
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  nomAuteur(id?: string): string {
    const m = this.ref.membres().find((x) => x.id === id);
    return m ? ' · ' + m.prenom + ' ' + m.nom : '';
  }

  piece(type: string, recue: boolean): void {
    this.api.piece(this.id(), type, recue).subscribe({ next: (d) => this.d.set(d), error: (e) => this.erreur.set(messageErreur(e)) });
  }

  agir(statut: StatutAdmission): void {
    this.erreur.set(null);
    this.erreurModale.set(null);
    this.motif.set('');
    if (statut === 'inscrit' || ACTIONS[statut].motif || statut === 'a_completer') return void this.modale.set({ statut });
    this.appliquer(statut);
  }

  confirmer(statut: StatutAdmission): void {
    if (statut === 'inscrit' && !this.classe()) return void this.erreurModale.set("Choisissez une classe d'affectation.");
    this.appliquer(statut, this.motif(), statut === 'inscrit' ? this.classe() : undefined);
  }

  private appliquer(statut: StatutAdmission, motif?: string, classeId?: string): void {
    this.enCours.set(true);
    this.api.transition(this.id(), statut, motif, classeId).subscribe({
      next: (r) => {
        this.enCours.set(false);
        this.modale.set(null);
        this.d.set(r);
        this.toasts.succes(statut === 'inscrit' ? 'Élève inscrit' : 'Statut mis à jour');
        if (statut === 'inscrit' && r.eleveId) void this.router.navigate(['/', r.cycle, 'eleves', r.eleveId]);
      },
      error: (e) => {
        this.enCours.set(false);
        if (this.modale()) this.erreurModale.set(messageErreur(e));
        else this.erreur.set(messageErreur(e));
      },
    });
  }
}
