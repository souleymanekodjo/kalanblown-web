import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Bandeau, PageHeader } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { formaterDate, formaterMontant } from '@shared/utils/format';
import { messageErreur } from '@shared/utils/erreurs';
import { AdmissionsApi } from '../../data-access/api/admissions-api';
import { Referentiel } from '../../data-access/stores/referentiel';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { AdmissionDetailDto } from '../../util-modeles/dto';
import { TYPES_DOCUMENT } from '../../util-modeles/libelles';
import { DemandeAdmission, LienParente, ResponsableDemande } from '../../util-modeles/modeles';
import { libelleCycle } from '../../util-modeles/cycles';

const ETAPES = ['Enfant', 'Responsables', 'Scolarité antérieure', 'Pièces', 'Classe', 'Frais', 'Validation'];

interface Formulaire {
  nom: string;
  prenom: string;
  sexe: 'F' | 'M';
  dateNaissance: string;
  lieuNaissance: string;
  adresse: string;
  niveauId: string;
  derogation: boolean;
  r1Nom: string;
  r1Prenom: string;
  r1Lien: LienParente;
  r1Tel: string;
  r1Whatsapp: 'meme' | 'autre' | 'non';
  r1WhatsappNum: string;
  r1Profession: string;
  r2Nom: string;
  r2Prenom: string;
  r2Tel: string;
  etablissement: string;
  derniereClasse: string;
  annee: string;
  classeId: string;
  remiseType: '' | 'bourse' | 'personnel' | 'exceptionnelle';
  remiseTaux: number;
  remiseMotif: string;
}

const VIDE: Formulaire = {
  nom: '', prenom: '', sexe: 'F', dateNaissance: '', lieuNaissance: 'Bamako', adresse: '', niveauId: '', derogation: false,
  r1Nom: '', r1Prenom: '', r1Lien: 'Mère', r1Tel: '', r1Whatsapp: 'meme', r1WhatsappNum: '', r1Profession: '',
  r2Nom: '', r2Prenom: '', r2Tel: '', etablissement: '', derniereClasse: '', annee: '', classeId: '', remiseType: '', remiseTaux: 0, remiseMotif: '',
};

/** Assistant d'inscription en 7 étapes, avec enregistrement automatique du brouillon (EF-ADM). */
@Component({
  selector: 'kb-nouvelle-demande',
  imports: [FormsModule, PageHeader, Bandeau, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .steps { display: flex; gap: 4px; padding: 14px 32px 0; flex-wrap: wrap; }
    .steps button { border: 0; background: none; padding: 8px 12px; border-radius: 999px; font: inherit; font-size: 13px; color: var(--kb-texte-3); cursor: default; display: inline-flex; gap: 8px; align-items: center; }
    .steps .num { width: 22px; height: 22px; border-radius: 50%; border: 1px solid var(--kb-bord-fort); display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 600; }
    .steps .cur { color: var(--kb-primaire); font-weight: 600; background: var(--kb-primaire-doux); }
    .steps .cur .num { background: var(--kb-primaire); border-color: var(--kb-primaire); color: var(--kb-blanc); }
    .steps .ok { color: var(--kb-texte-2); cursor: pointer; } .steps .ok .num { background: var(--kb-succes); border-color: var(--kb-succes); color: var(--kb-blanc); }
    .corps { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 20px; align-items: start; }
    @media (max-width: 1000px) { .corps { grid-template-columns: 1fr; } }
    label.ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 14px; }
    label.ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; }
    .deux { display: grid; grid-template-columns: 1fr 1fr; gap: 0 14px; }
    .recap dl { display: grid; grid-template-columns: 110px 1fr; gap: 6px 10px; margin: 0; font-size: 13.5px; } .recap dt { color: var(--kb-texte-3); } .recap dd { margin: 0; }
    .bas { display: flex; justify-content: space-between; gap: 10px; margin-top: 18px; flex-wrap: wrap; }
    .aide { color: var(--kb-texte-3); font-size: 13px; margin: -6px 0 14px; }
  `,
  template: `
    <kb-page-header titre="Inscrire un élève" [sousTitre]="'Étape ' + etape() + ' sur 7 · enregistrement automatique'" />
    <nav class="steps" aria-label="Étapes de l'inscription">
      @for (e of etapes; track e; let i = $index) {
        <button type="button" [class.cur]="etape() === i + 1" [class.ok]="i + 1 < etape()" [attr.aria-current]="etape() === i + 1 ? 'step' : null" [disabled]="i + 1 > etape()" (click)="etape.set(i + 1)">
          <span class="num">{{ i + 1 < etape() ? '✓' : i + 1 }}</span>{{ e }}
        </button>
      }
    </nav>
    <div class="page">
      <div class="corps">
        <form class="card" (ngSubmit)="continuer()" novalidate>
          @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }

          @switch (etape()) {
            @case (1) {
              <h2 class="h">L'enfant</h2>
              <div class="deux">
                <label class="ch">Prénom<input class="inp" name="prenom" [ngModel]="f().prenom" (ngModelChange)="maj('prenom', $event)" /></label>
                <label class="ch">Nom<input class="inp" name="nom" [ngModel]="f().nom" (ngModelChange)="maj('nom', $event)" /></label>
                <label class="ch">Sexe
                  <select class="inp" name="sexe" [ngModel]="f().sexe" (ngModelChange)="maj('sexe', $event)"><option value="F">Fille</option><option value="M">Garçon</option></select>
                </label>
                <label class="ch">Date de naissance<input class="inp" type="date" name="dn" [ngModel]="f().dateNaissance" (ngModelChange)="maj('dateNaissance', $event)" /></label>
                <label class="ch">Lieu de naissance<input class="inp" name="ln" [ngModel]="f().lieuNaissance" (ngModelChange)="maj('lieuNaissance', $event)" /></label>
                <label class="ch">Quartier de résidence<input class="inp" name="adr" [ngModel]="f().adresse" (ngModelChange)="maj('adresse', $event)" /></label>
              </div>
              <label class="ch">Niveau demandé
                <select class="inp" name="niv" [ngModel]="f().niveauId" (ngModelChange)="maj('niveauId', $event)">
                  <option value="">Choisir…</option>
                  @for (n of niveaux(); track n.id) { <option [value]="n.id">{{ n.libelle }} · {{ cyc(n.cycle) }}</option> }
                </select>
              </label>
              @if (ageInsuffisant()) {
                <kb-bandeau ton="alerte">
                  Âge insuffisant : {{ age() }} an(s) au 31/12, minimum {{ niveauChoisi()?.ageMin }} ans pour {{ niveauChoisi()?.libelle }}.
                  @if (peutDeroger()) {
                    <label style="display:flex;gap:8px;margin-top:6px"><input type="checkbox" [ngModel]="f().derogation" name="der" (ngModelChange)="maj('derogation', $event)" /> Accorder une dérogation (direction)</label>
                  } @else {
                    Une dérogation de la direction est nécessaire.
                  }
                </kb-bandeau>
              }
            }
            @case (2) {
              <h2 class="h">Responsables de l'élève</h2>
              <p class="aide">Un contact principal suffit pour commencer. Les messages de l'école partent sur ce numéro.</p>
              <div class="deux">
                <label class="ch">Prénom du responsable principal<input class="inp" name="r1p" [ngModel]="f().r1Prenom" (ngModelChange)="maj('r1Prenom', $event)" /></label>
                <label class="ch">Nom<input class="inp" name="r1n" [ngModel]="f().r1Nom" (ngModelChange)="maj('r1Nom', $event)" /></label>
                <label class="ch">Lien avec l'élève
                  <select class="inp" name="r1l" [ngModel]="f().r1Lien" (ngModelChange)="maj('r1Lien', $event)"><option>Père</option><option>Mère</option><option>Tuteur</option><option>Tutrice</option></select>
                </label>
                <label class="ch">Téléphone<input class="inp" type="tel" name="r1t" placeholder="+223 70 00 00 00" [ngModel]="f().r1Tel" (ngModelChange)="maj('r1Tel', $event)" /></label>
                <label class="ch">WhatsApp
                  <select class="inp" name="r1w" [ngModel]="f().r1Whatsapp" (ngModelChange)="maj('r1Whatsapp', $event)"><option value="meme">Même numéro</option><option value="autre">Autre numéro</option><option value="non">Pas de WhatsApp</option></select>
                </label>
                @if (f().r1Whatsapp === 'autre') {
                  <label class="ch">Numéro WhatsApp<input class="inp" type="tel" name="r1wn" [ngModel]="f().r1WhatsappNum" (ngModelChange)="maj('r1WhatsappNum', $event)" /></label>
                }
                <label class="ch">Profession (facultatif)<input class="inp" name="r1pr" [ngModel]="f().r1Profession" (ngModelChange)="maj('r1Profession', $event)" /></label>
              </div>
              <h3 style="font-size:14px;margin:6px 0 10px">Second responsable (facultatif)</h3>
              <div class="deux">
                <label class="ch">Prénom<input class="inp" name="r2p" [ngModel]="f().r2Prenom" (ngModelChange)="maj('r2Prenom', $event)" /></label>
                <label class="ch">Nom<input class="inp" name="r2n" [ngModel]="f().r2Nom" (ngModelChange)="maj('r2Nom', $event)" /></label>
                <label class="ch">Téléphone<input class="inp" type="tel" name="r2t" placeholder="+223" [ngModel]="f().r2Tel" (ngModelChange)="maj('r2Tel', $event)" /></label>
              </div>
            }
            @case (3) {
              <h2 class="h">Scolarité antérieure</h2>
              <p class="aide">Facultatif pour un premier accueil. À renseigner pour un élève venant d'un autre établissement.</p>
              <label class="ch">Établissement précédent<input class="inp" name="et" [ngModel]="f().etablissement" (ngModelChange)="maj('etablissement', $event)" /></label>
              <div class="deux">
                <label class="ch">Dernière classe suivie<input class="inp" name="dc" [ngModel]="f().derniereClasse" (ngModelChange)="maj('derniereClasse', $event)" /></label>
                <label class="ch">Année scolaire<input class="inp" name="an" placeholder="2025-2026" [ngModel]="f().annee" (ngModelChange)="maj('annee', $event)" /></label>
              </div>
            }
            @case (4) {
              <h2 class="h">Pièces du dossier</h2>
              <p class="aide">Cochez les pièces reçues. Les pièces obligatoires sont exigées pour accepter la demande.</p>
              @for (p of detail()?.demande?.pieces ?? []; track p.type) {
                <label style="display:flex;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid var(--kb-separateur)">
                  <input type="checkbox" [checked]="p.recue" (change)="basculerPiece(p.type, $any($event.target).checked)" />
                  <span style="flex:1">{{ types[p.type] }}</span>
                  <span class="k">{{ p.obligatoire ? 'Obligatoire' : 'Facultative' }}</span>
                </label>
              }
            }
            @case (5) {
              <h2 class="h">Classe d'affectation</h2>
              <p class="aide">Vous pouvez choisir la classe maintenant ou au moment de l'inscription définitive.</p>
              @for (c of detail()?.classesProposees ?? []; track c.id) {
                <label style="display:flex;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid var(--kb-separateur)">
                  <input type="radio" name="classe" [value]="c.id" [checked]="f().classeId === c.id" [disabled]="c.effectif >= c.capacite" (change)="maj('classeId', c.id)" />
                  <span style="flex:1">{{ c.nom }}</span>
                  <span class="k" [class.txt-danger]="c.effectif >= c.capacite">{{ c.effectif }}/{{ c.capacite }} élèves{{ c.effectif >= c.capacite ? ' · complète' : '' }}</span>
                </label>
              } @empty {
                <kb-bandeau ton="alerte">Aucune classe n'existe pour ce niveau. Créez-la dans « Classes ».</kb-bandeau>
              }
            }
            @case (6) {
              <h2 class="h">Frais et remises</h2>
              @if ((detail()?.fratrie ?? []).length) {
                <kb-bandeau ton="info">Frère ou sœur déjà inscrit(e) : {{ detail()!.fratrie[0].nom }} ({{ detail()!.fratrie[0].classe }}). La remise fratrie est appliquée automatiquement.</kb-bandeau>
              }
              <table class="tbl">
                <thead><tr><th>Frais</th><th>Échéance</th><th class="num">Montant</th><th class="num">Remise</th></tr></thead>
                <tbody>
                  @for (l of detail()?.frais ?? []; track $index) {
                    <tr><td>{{ l.libelle }}</td><td>{{ date(l.echeance) }}</td><td class="num">{{ montant(l.montant) }}</td><td class="num">{{ l.remise ? '− ' + montant(l.remise) : '—' }}</td></tr>
                  }
                </tbody>
                <tfoot><tr><th colspan="2">Total</th><th class="num">{{ montant(totalFrais()) }}</th><th class="num">{{ montant(totalRemises()) }}</th></tr></tfoot>
              </table>
              <h3 style="font-size:14px;margin:18px 0 10px">Remise supplémentaire (facultatif)</h3>
              <div class="deux">
                <label class="ch">Type
                  <select class="inp" name="rt" [ngModel]="f().remiseType" (ngModelChange)="maj('remiseType', $event)"><option value="">Aucune</option><option value="bourse">Bourse</option><option value="personnel">Enfant du personnel</option><option value="exceptionnelle">Exceptionnelle</option></select>
                </label>
                @if (f().remiseType) {
                  <label class="ch">Taux (%)<input class="inp" type="number" min="0" max="100" name="rx" [ngModel]="f().remiseTaux" (ngModelChange)="maj('remiseTaux', $event)" /></label>
                }
              </div>
            }
            @case (7) {
              <h2 class="h">Validation</h2>
              @if (detail(); as d) {
                <p>La demande <strong>{{ d.demande.numero }}</strong> est enregistrée pour <strong>{{ d.demande.enfant.prenom }} {{ d.demande.enfant.nom }}</strong> en <strong>{{ d.niveauNom }}</strong>.</p>
                @if (d.piecesManquantes.length) {
                  <kb-bandeau ton="alerte">Pièces obligatoires manquantes : {{ d.piecesManquantes.join(', ') }}. L'inscription définitive sera possible une fois le dossier complet.</kb-bandeau>
                }
                @if (!f().classeId) { <kb-bandeau ton="info">Aucune classe choisie : vous pourrez l'indiquer lors de l'inscription définitive.</kb-bandeau> }
              }
            }
          }

          <div class="bas">
            <div class="cluster">
              @if (etape() > 1) { <button type="button" class="btn" (click)="retour()">Retour</button> }
              @else { <a class="btn" routerLink="..">Annuler</a> }
            </div>
            <div class="cluster">
              @if (detail()) { <button type="button" class="btn" [disabled]="enCours()" (click)="brouillon()">Enregistrer le brouillon</button> }
              @if (etape() < 7) { <button type="submit" class="btn p" [disabled]="enCours()">Continuer</button> }
              @else {
                <button type="button" class="btn" (click)="terminer(false)">Enregistrer la demande</button>
                <button type="button" class="btn p" [disabled]="!peutInscrire()" (click)="terminer(true)">Inscrire maintenant</button>
              }
            </div>
          </div>
        </form>

        <aside class="card recap" aria-label="Récapitulatif">
          <h2 class="h">Récapitulatif</h2>
          <dl>
            <dt>Enfant</dt><dd><strong>{{ f().prenom || '—' }} {{ f().nom }}</strong></dd>
            @if (f().dateNaissance) { <dt>Né(e) le</dt><dd>{{ date(f().dateNaissance) }}{{ age() !== null ? ' · ' + age() + ' ans' : '' }}</dd> }
            <dt>Niveau</dt><dd>{{ niveauChoisi()?.libelle ?? '—' }}</dd>
            <dt>Responsable</dt><dd>{{ f().r1Prenom }} {{ f().r1Nom }}</dd>
            @if (detail()?.fratrie?.length) { <dt>Fratrie</dt><dd>{{ detail()!.fratrie.length }} dans l'établissement</dd> }
          </dl>
        </aside>
      </div>
    </div>
  `,
})
export class NouvelleDemande {
    readonly espace = input<string>('global');
  private readonly api = inject(AdmissionsApi);
  private readonly referentiel = inject(Referentiel);
  private readonly utilisateur = inject(Utilisateur);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);

  readonly etapes = ETAPES;
  readonly etape = signal(1);
  readonly f = signal<Formulaire>({ ...VIDE });
  readonly detail = signal<AdmissionDetailDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly enCours = signal(false);
  readonly types = TYPES_DOCUMENT;
  readonly cyc = libelleCycle;
  readonly date = formaterDate;
  readonly montant = formaterMontant;

  readonly niveaux = computed(() => this.referentiel.niveaux().filter((n) => (this.espace() === 'global' || n.cycle === this.espace()) && this.utilisateur.perimetre().includes(n.cycle) && this.utilisateur.peut('admissions', 'gerer', n.cycle)));
  readonly niveauChoisi = computed(() => this.referentiel.niveau(this.f().niveauId));
  readonly age = computed(() => {
    const dn = this.f().dateNaissance;
    const an = Number(this.referentiel.annee()?.debut.slice(0, 4));
    return dn ? an - Number(dn.slice(0, 4)) : null;
  });
  readonly ageInsuffisant = computed(() => {
    const n = this.niveauChoisi();
    const a = this.age();
    return !!n?.ageMin && a !== null && a < n.ageMin;
  });
  readonly peutDeroger = computed(() => this.utilisateur.permission('admissions.decider'));
  readonly totalFrais = computed(() => (this.detail()?.frais ?? []).reduce((s, l) => s + l.montant, 0));
  readonly totalRemises = computed(() => (this.detail()?.frais ?? []).reduce((s, l) => s + l.remise, 0));
  readonly peutInscrire = computed(() => this.utilisateur.permission('admissions.decider') && !!this.f().classeId && (this.detail()?.piecesManquantes.length ?? 1) === 0);

  maj<K extends keyof Formulaire>(cle: K, v: Formulaire[K] | string | number | boolean): void {
    this.f.update((x) => ({ ...x, [cle]: cle === 'remiseTaux' ? Number(v) : v }));
  }

  private corps(): Partial<DemandeAdmission> {
    const f = this.f();
    const tel = (t: string) => t.trim();
    const r1: ResponsableDemande = { nom: f.r1Nom.trim(), prenom: f.r1Prenom.trim(), lien: f.r1Lien, telephone: tel(f.r1Tel), whatsapp: f.r1Whatsapp === 'meme' ? tel(f.r1Tel) : f.r1Whatsapp === 'autre' ? tel(f.r1WhatsappNum) : undefined, profession: f.r1Profession || undefined, principal: true };
    const responsables = [r1];
    if (f.r2Nom.trim() || f.r2Prenom.trim()) responsables.push({ nom: f.r2Nom.trim(), prenom: f.r2Prenom.trim(), lien: 'Père', telephone: tel(f.r2Tel), principal: false });
    return {
      enfant: { nom: f.nom, prenom: f.prenom, sexe: f.sexe, dateNaissance: f.dateNaissance, lieuNaissance: f.lieuNaissance, adresse: f.adresse },
      niveauId: f.niveauId,
      responsables,
      scolariteAnterieure: { etablissement: f.etablissement, derniereClasse: f.derniereClasse, annee: f.annee },
      classeId: f.classeId || undefined,
      remises: f.remiseType && f.remiseTaux > 0 ? [{ type: f.remiseType, taux: f.remiseTaux, motif: f.remiseMotif || undefined }] : [],
      derogationAge: f.derogation || undefined,
      etapeBrouillon: this.etape(),
    };
  }

  private validerEtape(): string | null {
    const f = this.f();
    if (this.etape() === 1) {
      if (!f.prenom.trim() || !f.nom.trim()) return "Le prénom et le nom de l'enfant sont obligatoires.";
      if (!f.dateNaissance) return 'La date de naissance est obligatoire.';
      if (!f.niveauId) return 'Choisissez le niveau demandé.';
      if (this.ageInsuffisant() && !f.derogation) return `Âge insuffisant (${this.age()} ans au 31/12, minimum ${this.niveauChoisi()?.ageMin} ans). Une dérogation de la direction est nécessaire.`;
    }
    if (this.etape() === 2) {
      if (!f.r1Prenom.trim() || !f.r1Nom.trim()) return 'Le nom du responsable principal est obligatoire.';
      if (!/^\+223 ?\d{2} ?\d{2} ?\d{2} ?\d{2}$/.test(f.r1Tel.trim())) return 'Téléphone invalide : format +223 XX XX XX XX.';
    }
    return null;
  }

  continuer(): void {
    const e = this.validerEtape();
    if (e) return void this.erreur.set(e);
    this.erreur.set(null);
    this.sauver(() => this.etape.update((x) => Math.min(7, x + 1)));
  }
  retour(): void {
    this.erreur.set(null);
    this.etape.update((x) => Math.max(1, x - 1));
  }
  brouillon(): void {
    this.sauver(() => this.toasts.succes('Brouillon enregistré'));
  }

  private sauver(apres: () => void): void {
    if (this.etape() < 2 && !this.detail()) return apres(); // rien d'enregistrable avant le responsable principal
    this.enCours.set(true);
    const appel = this.detail() ? this.api.modifier(this.detail()!.demande.id, this.corps()) : this.api.creer(this.corps());
    appel.subscribe({
      next: (d) => {
        this.detail.set(d);
        this.enCours.set(false);
        apres();
      },
      error: (err) => {
        this.enCours.set(false);
        this.erreur.set(messageErreur(err));
      },
    });
  }

  basculerPiece(type: string, recue: boolean): void {
    const d = this.detail();
    if (d) this.api.piece(d.demande.id, type, recue).subscribe((x) => this.detail.set(x));
  }

  terminer(inscrire: boolean): void {
    const d = this.detail();
    if (!d) return;
    this.enCours.set(true);
    this.api.modifier(d.demande.id, { ...this.corps(), etapeBrouillon: 7 }).subscribe({
      next: () => {
        if (!inscrire) {
          this.toasts.succes('Demande enregistrée');
          return void this.router.navigate(['/', this.referentiel.niveau(this.f().niveauId)?.cycle ?? 'global', 'admissions', d.demande.id]);
        }
        this.api.transition(d.demande.id, 'inscrit', undefined, this.f().classeId).subscribe({
          next: (r) => {
            this.toasts.succes('Élève inscrit');
            void this.router.navigate(['/', this.referentiel.niveau(this.f().niveauId)?.cycle ?? 'global', 'eleves', r.eleveId]);
          },
          error: (err) => {
            this.enCours.set(false);
            this.erreur.set(messageErreur(err));
          },
        });
      },
      error: (err) => {
        this.enCours.set(false);
        this.erreur.set(messageErreur(err));
      },
    });
  }
}
