import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Modale } from '@shared/ui/modale';
import { Bandeau, EtatVide, Kpi, PageHeader, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDateLongue } from '@shared/utils/format';
import { PrescolaireApi } from '../../data-access/api/prescolaire-api';
import { EnfantJournalDto, JournalDto } from '../../util-modeles/dto';
import { TypeEvenementCreche } from '../../util-modeles/modeles';

const REPAS = [
  { v: 'tout', l: 'Tout' },
  { v: '¾', l: '¾' },
  { v: '½', l: '½' },
  { v: '¼', l: 'Bouchées' },
  { v: 'rien', l: 'Refusé' },
];
const HUMEURS = [
  { v: 'Joyeux', l: 'Très bien' },
  { v: 'Calme', l: 'Calme' },
  { v: 'Fatigué', l: 'Fatigué(e)' },
  { v: 'Grincheux', l: 'Agité(e)' },
];
const LIBELLE_HUMEUR: Record<string, string> = { Joyeux: 'Très bien', Calme: 'Calme', Fatigué: 'Fatigué(e)', Grincheux: 'Agité(e)' };
const LIBELLE_REPAS: Record<string, string> = { tout: 'tout', '¾': '¾', '½': '½', '¼': 'bouchées', rien: 'refusé' };
const ICONES: Record<string, string> = { arrivee: 'Arrivée', depart: 'Départ', repas: 'Repas', biberon: 'Biberon', sieste_debut: 'Sieste', sieste_fin: 'Réveil', change: 'Change', humeur: 'Humeur', soin: 'Soin', observation: 'Observation' };

/** Journal quotidien de la crèche : arrivées, repas, humeur, sieste, changes, départs (SFD § 5.10). */
@Component({
  selector: 'kb-journal-creche',
  imports: [PageHeader, Kpi, Statut, Bandeau, EtatVide, Modale, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .enf { border: 1px solid var(--kb-bord); border-radius: var(--kb-rayon-carte); background: var(--kb-surface); padding: 14px 16px; margin-bottom: 12px; }
    .tete { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .lg { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 10px; } .lg > span { font-size: 12px; color: var(--kb-texte-3); width: 64px; }
    .chip { padding: 5px 11px; border-radius: 999px; border: 1px solid var(--kb-bord-fort); background: var(--kb-surface); color: var(--kb-texte); font: inherit; font-size: 13px; cursor: pointer; }
    .chip:hover { border-color: var(--kb-primaire); } .chip.on { background: var(--kb-primaire); border-color: var(--kb-primaire); color: var(--kb-blanc); }
    .tl { margin: 10px 0 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12.5px; color: var(--kb-texte-2); }
    .ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; }
    .barre { display: flex; gap: 8px; align-items: center; } .barre select.inp { width: auto; min-width: 200px; }
    .li { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--kb-separateur); font-size: 13.5px; } .li:last-child { border-bottom: 0; }
  `,
  template: `
    @if (j(); as j) {
      <kb-page-header [titre]="'Journal · ' + j.classe.nom" [sousTitre]="date(j.date) + ' · ' + j.classe.niveau + ', ' + j.classe.effectif + ' enfants · éducatrice : ' + j.classe.educatrice">
        <div class="barre">
          @if (j.classes.length > 1) {
            <select class="inp" aria-label="Groupe" [ngModel]="j.classe.id" (ngModelChange)="charger($event)">@for (c of j.classes; track c.id) { <option [value]="c.id">{{ c.nom }}</option> }</select>
          }
          @if (j.peutSaisir) { <button type="button" class="btn" (click)="diffusion.set(true)">Message aux familles</button> }
        </div>
      </kb-page-header>
      <div class="page">
        <div class="grid-4">
          <kb-kpi titre="Enfants attendus" [valeur]="j.attendus" />
          <kb-kpi titre="Présents" [valeur]="j.presents" ton="succes" />
          <kb-kpi titre="Absents" [valeur]="j.absents" [ton]="j.absents ? 'alerte' : 'neutre'" />
          <kb-kpi titre="À récupérer" [valeur]="j.aRecuperer" detail="encore présents" />
        </div>
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        <div class="grid-main">
          <section>
            <h2 class="h">Mes enfants · {{ j.classe.nom }}</h2>
            @for (e of j.enfants; track e.eleveId) {
              <article class="enf" [attr.aria-label]="e.prenom + ' ' + e.nom">
                <div class="tete">
                  <strong>{{ e.prenom }} {{ e.nom }}</strong>
                  <span class="cluster">
                    @switch (e.statut) {
                      @case ('present') { <kb-statut [libelle]="'Présent(e) · arrivée ' + e.arrivee" ton="succes" /> }
                      @case ('parti') { <kb-statut [libelle]="'Parti(e) à ' + e.depart" ton="neutre" /> }
                      @case ('absent') { <kb-statut [libelle]="'Absent(e) · ' + e.motifAbsence" ton="alerte" /> }
                      @default { <kb-statut libelle="Attendu(e)" ton="info" /> }
                    }
                    @if (e.siesteDepuis) { <kb-statut [libelle]="'Sieste depuis ' + e.siesteDepuis" ton="primaire" /> }
                  </span>
                </div>
                @if (j.peutSaisir) {
                  @if (e.statut === 'attendu') {
                    <div class="lg"><button type="button" class="chip" (click)="envoyer(e, 'arrivee')">Enregistrer l'arrivée</button></div>
                  } @else if (e.statut === 'present') {
                    <div class="lg"><span>Repas</span>@for (r of repas; track r.v) { <button type="button" class="chip" [class.on]="e.repas === r.v" (click)="envoyer(e, 'repas', r.v)">{{ r.l }}</button> }</div>
                    <div class="lg"><span>Humeur</span>@for (h of humeurs; track h.v) { <button type="button" class="chip" [class.on]="e.humeur === h.v" (click)="envoyer(e, 'humeur', h.v)">{{ h.l }}</button> }</div>
                    <div class="lg">
                      <button type="button" class="chip" (click)="envoyer(e, 'change')">Change</button>
                      @if (e.siesteDepuis) { <button type="button" class="chip" (click)="envoyer(e, 'sieste_fin')">Fin de sieste</button> } @else { <button type="button" class="chip" (click)="envoyer(e, 'sieste_debut')">Sieste</button> }
                      <button type="button" class="chip" (click)="envoyer(e, 'biberon', '150 ml')">Biberon 150 ml</button>
                      <button type="button" class="chip" (click)="soin.set(e); texte.set('')">Santé</button>
                      <button type="button" class="chip" (click)="depart.set(e); personne.set(e.personnesAutorisees[0]?.nom ?? '')">Départ</button>
                    </div>
                  }
                }
                @if (e.evenements.length) {
                  <ul class="tl">@for (x of e.evenements; track x.id) { <li><strong>{{ x.heure }}</strong> {{ libelle(x.type) }}{{ detail(x.type, x.valeur) }}</li> }</ul>
                }
              </article>
            } @empty { <kb-etat-vide icone="eleves" titre="Aucun enfant" texte="Ce groupe n'a pas encore d'enfant inscrit." /> }
          </section>
          <div class="pile">
            <section class="card">
              <div class="cluster" style="justify-content:space-between"><h2 class="h" style="margin:0">Activités du jour</h2>@if (j.peutSaisir) { <button type="button" class="btn sm" (click)="nouvelleActivite()">Ajouter</button> }</div>
              @for (a of j.activites; track a.heure + a.libelle) { <div class="li"><span>{{ a.libelle }} · {{ a.heure }}</span><kb-statut [libelle]="a.fait ? 'Fait' : 'À venir'" [ton]="a.fait ? 'succes' : 'neutre'" /></div> } @empty { <p class="k">Aucune activité programmée.</p> }
            </section>
            <section class="card">
              <h2 class="h">Alertes</h2>
              @for (a of j.alertes; track $index) { <div class="li"><span><strong>{{ a.eleve }} · {{ a.titre }}</strong><span class="k" style="display:block">{{ a.detail }}</span></span></div> } @empty { <p class="k">Aucune alerte.</p> }
            </section>
            <section class="card">
              <h2 class="h">Départs prévus</h2>
              @for (d of j.departs; track d.eleve) { <div class="li"><span>{{ d.eleve }}</span><span class="k">{{ d.personne }}</span></div> } @empty { <p class="k">Aucun départ à venir.</p> }
              <p class="k" style="margin:10px 0 0">Vérifiez l'identité de la personne qui vient chercher l'enfant.</p>
            </section>
          </div>
        </div>
      </div>

      @if (soin(); as e) {
        <kb-modale [titre]="'Santé · ' + e.prenom" (fermer)="soin.set(null)">
          <label class="ch">Soin ou observation de santé<input class="inp" [ngModel]="texte()" (ngModelChange)="texte.set($event)" placeholder="Ex. température 37,9 °C, paracétamol donné" /></label>
          <div kbPied><button type="button" class="btn" (click)="soin.set(null)">Annuler</button><button type="button" class="btn p" (click)="envoyer(e, 'soin', texte()); soin.set(null)">Enregistrer</button></div>
        </kb-modale>
      }
      @if (depart(); as e) {
        <kb-modale [titre]="'Départ · ' + e.prenom" (fermer)="depart.set(null)">
          <label class="ch">Personne qui récupère l'enfant
            <select class="inp" [ngModel]="personne()" (ngModelChange)="personne.set($event)">@for (p of e.personnesAutorisees; track p.nom) { <option [value]="p.nom">{{ p.nom }} ({{ p.lien }})</option> }</select>
          </label>
          <p class="k">Seules les personnes autorisées par la famille peuvent récupérer l'enfant.</p>
          <div kbPied><button type="button" class="btn" (click)="depart.set(null)">Annuler</button><button type="button" class="btn p" (click)="envoyer(e, 'depart', undefined, personne()); depart.set(null)">Confirmer le départ</button></div>
        </kb-modale>
      }
      @if (activite()) {
        <kb-modale titre="Ajouter une activité" (fermer)="activite.set(false)">
          <label class="ch">Activité<input class="inp" [ngModel]="texte()" (ngModelChange)="texte.set($event)" /></label>
          <label class="ch">Heure<input class="inp" type="time" [ngModel]="heureActivite()" (ngModelChange)="heureActivite.set($event)" /></label>
          <div kbPied><button type="button" class="btn" (click)="activite.set(false)">Annuler</button><button type="button" class="btn p" (click)="ajouterActivite()">Ajouter</button></div>
        </kb-modale>
      }
      @if (diffusion()) {
        <kb-modale titre="Message aux familles" (fermer)="diffusion.set(false)">
          <p class="k">Envoyé aux responsables principaux des enfants non absents ({{ j.attendus - j.absents }} familles).</p>
          <label class="ch">Message<textarea class="inp" style="min-height:90px" [ngModel]="texte()" (ngModelChange)="texte.set($event)"></textarea></label>
          <div kbPied><button type="button" class="btn" (click)="diffusion.set(false)">Annuler</button><button type="button" class="btn p" (click)="diffuser()">Envoyer</button></div>
        </kb-modale>
      }
    }
  `,
})
export class JournalCreche {
  private readonly api = inject(PrescolaireApi);
  private readonly toasts = inject(Toasts);
  readonly j = signal<JournalDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly soin = signal<EnfantJournalDto | null>(null);
  readonly depart = signal<EnfantJournalDto | null>(null);
  readonly activite = signal(false);
  readonly diffusion = signal(false);
  readonly texte = signal('');
  readonly personne = signal('');
  readonly heureActivite = signal('09:30');
  readonly repas = REPAS;
  readonly humeurs = HUMEURS;
  readonly date = formaterDateLongue;
  readonly libelle = (t: string) => ICONES[t] ?? t;
  readonly detail = (t: string, v: string) => (t === 'repas' ? ` : ${LIBELLE_REPAS[v] ?? v}` : t === 'humeur' ? ` : ${LIBELLE_HUMEUR[v] ?? v}` : t === 'biberon' || t === 'soin' || t === 'observation' ? ` : ${v}` : '');
  readonly classeId = computed(() => this.j()?.classe.id);

  constructor() {
    this.charger();
  }
  charger(id?: string): void {
    this.api.journal(id).subscribe({ next: (j) => this.j.set(j), error: (e) => this.erreur.set(messageErreur(e)) });
  }
  envoyer(e: EnfantJournalDto, type: TypeEvenementCreche, valeur?: string, personne?: string): void {
    this.erreur.set(null);
    this.api.evenement({ eleveId: e.eleveId, type, valeur, personne }).subscribe({
      next: (j) => this.j.set(j),
      error: (err) => this.erreur.set(messageErreur(err)),
    });
  }
  nouvelleActivite(): void {
    this.texte.set('');
    this.activite.set(true);
  }
  ajouterActivite(): void {
    this.api.activite({ classeId: this.classeId()!, libelle: this.texte(), heure: this.heureActivite() }).subscribe({
      next: (j) => {
        this.j.set(j);
        this.activite.set(false);
      },
      error: (err) => this.erreur.set(messageErreur(err)),
    });
  }
  diffuser(): void {
    this.api.diffuser({ classeId: this.classeId()!, message: this.texte() }).subscribe({
      next: (r) => {
        this.diffusion.set(false);
        this.texte.set('');
        this.toasts.succes(`Message envoyé à ${r.envoyes} familles`);
      },
      error: (err) => this.erreur.set(messageErreur(err)),
    });
  }
}
