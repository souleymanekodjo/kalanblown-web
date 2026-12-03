import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Modale } from '@shared/ui/modale';
import { Bandeau, PageHeader, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate, formaterDateHeure, formaterNombre } from '@shared/utils/format';
import { BulletinsApi } from '../../data-access/api/bulletins-api';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { DetailBulletinsClasseDto, EleveCircuitDto } from '../../util-modeles/dto';
import { ETAPES_BULLETIN } from '../../util-modeles/libelles';

const ETAPES = [1, 2, 3, 4, 5] as const;
const SAISIE = { brouillon: { libelle: 'En cours', ton: 'alerte' }, validee: { libelle: 'Validée', ton: 'succes' }, verrouillee: { libelle: 'Verrouillée', ton: 'primaire' } } as const;

/** Circuit d'une classe : matières saisies, élèves, avancement de l'étape, exceptions de composition (SFD § 5.9). */
@Component({
  selector: 'kb-circuit-classe',
  imports: [PageHeader, Statut, Bandeau, RouterLink, Modale, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .frise { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 4px; }
    .frise span { padding: 8px 14px; border-radius: 999px; border: 1px solid var(--kb-bord-fort); font-size: 13px; color: var(--kb-texte-3); }
    .frise .fait { background: var(--kb-succes-doux); color: var(--kb-succes); border-color: transparent; }
    .frise .cur { background: var(--kb-primaire); color: var(--kb-blanc); border-color: transparent; font-weight: 600; }
    .ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; }
    .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; text-align: center; } .stats b { display: block; font-size: 20px; } .stats span { font-size: 12px; color: var(--kb-texte-3); }
  `,
  template: `
    @if (d(); as d) {
      <kb-page-header [titre]="'Bulletins · ' + d.classeNom" [sousTitre]="d.periode.libelle + ' · ' + d.titulaireNom">
        <kb-statut [libelle]="etape().libelle" [ton]="etape().ton" />
        <a class="btn" [routerLink]="['/', d.cycle, 'bulletins']">Toutes les classes</a>
      </kb-page-header>
      <div class="page">
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        @if (d.blocage) { <kb-bandeau>{{ d.blocage }}</kb-bandeau> }
        <section class="card">
          <div class="frise" role="list" aria-label="Circuit du bulletin">
            @for (e of etapes; track e) {
              <span role="listitem" [class.fait]="e < d.etape" [class.cur]="e === d.etape">{{ e }} · {{ libelle(e) }}</span>
            }
          </div>
          <p class="k" style="margin:8px 0 0">{{ acteur() }} · conseil de classe {{ d.dateConseil ? 'le ' + date(d.dateConseil) : 'à planifier' }}</p>
          <div class="cluster" style="margin-top:12px">
            @if (d.peutReculer) { <button type="button" class="btn" (click)="ouvrir('reculer')">Revenir à l'étape précédente</button> }
            @if (d.peutAvancer && d.etape < 5) { <button type="button" class="btn p" [disabled]="enCours()" (click)="ouvrir('avancer')">{{ actionAvancer() }}</button> }
          </div>
        </section>

        <div class="grid-main">
          <section class="card">
            <h2 class="h">Élèves</h2>
            <table class="tbl">
              <thead><tr><th>N°</th><th>Élève</th><th class="num">Moyenne</th><th>Rang</th><th>Mention proposée</th><th></th></tr></thead>
              <tbody>
                @for (e of d.eleves; track e.eleveId) {
                  <tr>
                    <td class="k">{{ e.numero }}</td>
                    <td><strong>{{ e.nom }}</strong>@if (e.bloque) { <span class="txt-danger" style="display:block;font-size:12px">{{ e.bloques[0].matiere }} : {{ e.bloques[0].raison }}</span> }</td>
                    <td class="num">{{ e.moyenne === null ? '—' : nombre(e.moyenne) }}</td>
                    <td>{{ e.rang }}</td>
                    <td>{{ e.mention || '—' }}</td>
                    <td class="num">
                      @if (e.bloque && peutException() && d.etape === 3) { <button type="button" class="btn sm" (click)="exception.set(e)">Exception</button> }
                      <a class="btn sm" [routerLink]="['/', d.cycle, 'bulletins', d.classeId, e.eleveId]" [queryParams]="{ periode: d.periode.id }">Aperçu</a>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </section>
          <div class="pile">
            <section class="card">
              <h2 class="h">Classe</h2>
              <div class="stats">
                <div><b>{{ d.moyenneClasse === null ? '—' : nombre(d.moyenneClasse) }}</b><span>Moyenne</span></div>
                <div><b>{{ d.tauxReussite === null ? '—' : nombre(d.tauxReussite) + ' %' }}</b><span>≥ seuil</span></div>
                <div><b>{{ d.plusForte === null ? '—' : nombre(d.plusForte) }}</b><span>Plus forte</span></div>
                <div><b>{{ d.plusFaible === null ? '—' : nombre(d.plusFaible) }}</b><span>Plus faible</span></div>
              </div>
            </section>
            <section class="card">
              <h2 class="h">Matières</h2>
              <table class="tbl">
                <tbody>
                  @for (m of d.matieres; track m.matiereId) {
                    <tr>
                      <td><a class="strong" [routerLink]="['/', d.cycle, 'notes', d.classeId, m.matiereId]" [queryParams]="{ periode: d.periode.id }">{{ m.nom }}</a><span style="display:block;font-size:12px;color:var(--kb-texte-3)">coef. {{ m.coefficient }} · {{ m.enseignant }}</span></td>
                      <td class="num"><kb-statut [libelle]="saisie[m.statut].libelle" [ton]="saisie[m.statut].ton" /></td>
                    </tr>
                  }
                </tbody>
              </table>
            </section>
            <section class="card">
              <h2 class="h">Historique du circuit</h2>
              @for (h of d.historique; track $index) {
                <p style="margin:0 0 10px;font-size:13.5px"><strong>{{ libelle(h.etape) }}</strong> · {{ h.auteur }}@if (h.commentaire) { <span class="k" style="display:block">« {{ h.commentaire }} »</span> }<span class="k" style="display:block">{{ dateHeure(h.date) }}</span></p>
              } @empty { <p class="k">Aucun mouvement enregistré.</p> }
            </section>
          </div>
        </div>
      </div>

      @if (modale(); as m) {
        <kb-modale [titre]="m === 'avancer' ? actionAvancer() : 'Revenir à l\\'étape précédente'" (fermer)="modale.set(null)">
          @if (m === 'avancer' && d.etape === 3) {
            <label class="ch">Date du conseil de classe<input class="inp" type="date" [ngModel]="dateConseil()" (ngModelChange)="dateConseil.set($event)" /></label>
            <p class="k">Les notes seront verrouillées pour les enseignants.</p>
          }
          @if (m === 'avancer' && d.etape === 4) { <p>Les bulletins seront publiés : les familles sont prévenues par notification.</p> }
          @if (m === 'reculer') {
            <label class="ch">Motif (obligatoire)<textarea class="inp" style="min-height:80px" [ngModel]="commentaire()" (ngModelChange)="commentaire.set($event)"></textarea></label>
          } @else if (d.etape < 3) {
            <label class="ch">Commentaire (facultatif)<input class="inp" [ngModel]="commentaire()" (ngModelChange)="commentaire.set($event)" /></label>
          }
          @if (erreurModale()) { <kb-bandeau ton="danger">{{ erreurModale() }}</kb-bandeau> }
          <div kbPied>
            <button type="button" class="btn" (click)="modale.set(null)">Annuler</button>
            <button type="button" class="btn p" [disabled]="enCours()" (click)="confirmer(m)">Confirmer</button>
          </div>
        </kb-modale>
      }
      @if (exception(); as e) {
        <kb-modale [titre]="'Exception · ' + e.nom" (fermer)="exception.set(null)">
          <p>La moyenne de la matière sera égale à la moyenne de classe de l'élève (SFD § 8.1). Cette décision est tracée.</p>
          <ul>@for (b of e.bloques; track b.matiereId) { <li>{{ b.matiere }} : {{ b.raison }}</li> }</ul>
          <label class="ch">Motif (obligatoire)<input class="inp" [ngModel]="commentaire()" (ngModelChange)="commentaire.set($event)" /></label>
          @if (erreurModale()) { <kb-bandeau ton="danger">{{ erreurModale() }}</kb-bandeau> }
          <div kbPied>
            <button type="button" class="btn" (click)="exception.set(null)">Annuler</button>
            <button type="button" class="btn p" (click)="accorder(e)">Accorder l'exception</button>
          </div>
        </kb-modale>
      }
    }
  `,
})
export class CircuitClasse {
  readonly classeId = input.required<string>();
  readonly periode = input<string>();
  private readonly api = inject(BulletinsApi);
  private readonly utilisateur = inject(Utilisateur);
  private readonly toasts = inject(Toasts);

  readonly d = signal<DetailBulletinsClasseDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly erreurModale = signal<string | null>(null);
  readonly enCours = signal(false);
  readonly modale = signal<'avancer' | 'reculer' | null>(null);
  readonly exception = signal<EleveCircuitDto | null>(null);
  readonly commentaire = signal('');
  readonly dateConseil = signal('');
  readonly etapes = ETAPES;
  readonly saisie = SAISIE;
  readonly date = formaterDate;
  readonly dateHeure = formaterDateHeure;
  readonly nombre = (v: number) => formaterNombre(v, 2);
  readonly libelle = (e: 1 | 2 | 3 | 4 | 5) => ETAPES_BULLETIN[e].libelle;
  readonly etape = computed(() => ETAPES_BULLETIN[this.d()?.etape ?? 1]);
  readonly acteur = computed(() => ETAPES_BULLETIN[this.d()?.etape ?? 1].acteur);
  readonly peutException = computed(() => this.utilisateur.permission('bulletins.valider'));
  readonly actionAvancer = computed(() => ({ 1: 'Passer à la vérification', 2: 'Marquer comme vérifié', 3: 'Valider et verrouiller les notes', 4: 'Publier aux familles', 5: '' })[this.d()?.etape ?? 1]);

  constructor() {
    effect(() => {
      const id = this.classeId();
      const p = this.periode();
      untracked(() => this.charger(id, p));
    });
  }
  private charger(id: string, p?: string): void {
    this.api.classe(id, p).subscribe({
      next: (d) => {
        this.d.set(d);
        this.dateConseil.set(d.dateConseil ?? d.periode.conseil);
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  ouvrir(sens: 'avancer' | 'reculer'): void {
    this.commentaire.set('');
    this.erreurModale.set(null);
    this.erreur.set(null);
    const d = this.d()!;
    if (sens === 'avancer' && d.etape < 3) return this.appliquer('avancer');
    this.modale.set(sens);
  }
  confirmer(sens: 'avancer' | 'reculer'): void {
    this.appliquer(sens);
  }
  private appliquer(sens: 'avancer' | 'reculer'): void {
    const d = this.d()!;
    this.enCours.set(true);
    this.api.changerEtape(d.classeId, { periodeId: d.periode.id, sens, commentaire: this.commentaire() || undefined, dateConseil: d.etape === 3 ? this.dateConseil() : undefined }).subscribe({
      next: (r) => {
        this.enCours.set(false);
        this.modale.set(null);
        this.d.set(r);
        this.toasts.succes(sens === 'avancer' ? 'Étape suivante : ' + ETAPES_BULLETIN[r.etape].libelle : 'Retour à : ' + ETAPES_BULLETIN[r.etape].libelle);
      },
      error: (e) => {
        this.enCours.set(false);
        if (this.modale()) this.erreurModale.set(messageErreur(e));
        else this.erreur.set(messageErreur(e));
      },
    });
  }
  accorder(e: EleveCircuitDto): void {
    const d = this.d()!;
    if (!this.commentaire().trim()) return void this.erreurModale.set("Le motif de l'exception est obligatoire.");
    let restant = e.bloques.length;
    for (const b of e.bloques) {
      this.api.exception(d.classeId, { periodeId: d.periode.id, eleveId: e.eleveId, matiereId: b.matiereId, motif: this.commentaire() }).subscribe({
        next: (r) => {
          if (--restant === 0) {
            this.d.set(r);
            this.exception.set(null);
            this.toasts.succes('Exception accordée');
          }
        },
        error: (err) => this.erreurModale.set(messageErreur(err)),
      });
    }
  }
}
