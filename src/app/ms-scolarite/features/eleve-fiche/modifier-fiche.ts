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
import { Bandeau, PageHeader } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { retourArriere } from '@shared/utils/retour';
import { ElevesApi } from '../../data-access/api/eleves-api';
import { FicheEleve } from '../../data-access/stores/fiche-eleve';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';

/** Modification de l'identité, de la santé et du contact d'urgence d'un élève. */
@Component({
  selector: 'kb-modifier-fiche',
  imports: [FormsModule, Bandeau, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (pret()) {
      <kb-page-header [titre]="'Modifier la fiche'" [sousTitre]="nomEleve()">
        <button type="button" class="btn" (click)="retour()">Retour</button>
      </kb-page-header>
      <div class="page etroite">
        <section class="card">
          <div class="deux">
            <label class="ch"
              >Prénom<input
                class="inp"
                [ngModel]="form().prenom"
                (ngModelChange)="maj('prenom', $event)"
            /></label>
            <label class="ch"
              >Nom<input class="inp" [ngModel]="form().nom" (ngModelChange)="maj('nom', $event)"
            /></label>
            <label class="ch"
              >Date de naissance<input
                class="inp"
                type="date"
                [ngModel]="form().dateNaissance"
                (ngModelChange)="maj('dateNaissance', $event)"
            /></label>
            <label class="ch"
              >Lieu de naissance<input
                class="inp"
                [ngModel]="form().lieuNaissance"
                (ngModelChange)="maj('lieuNaissance', $event)"
            /></label>
          </div>
          <label class="ch"
            >Adresse<input
              class="inp"
              [ngModel]="form().adresse"
              (ngModelChange)="maj('adresse', $event)"
          /></label>
          <label class="ch"
            >Allergies<input
              class="inp"
              [ngModel]="form().allergies"
              (ngModelChange)="maj('allergies', $event)"
              placeholder="Aucune connue"
          /></label>
          <label class="ch"
            >Traitements en cours<input
              class="inp"
              [ngModel]="form().traitements"
              (ngModelChange)="maj('traitements', $event)"
          /></label>
          <div class="deux">
            <label class="ch"
              >Personne à prévenir en urgence<input
                class="inp"
                [ngModel]="form().urgenceNom"
                (ngModelChange)="maj('urgenceNom', $event)"
            /></label>
            <label class="ch"
              >Téléphone d'urgence<input
                class="inp"
                [ngModel]="form().urgenceTelephone"
                (ngModelChange)="maj('urgenceTelephone', $event)"
                placeholder="+223 …"
            /></label>
          </div>
          @if (erreur()) {
            <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau>
          }
        </section>
        <div class="actions-form">
          <button type="button" class="btn" (click)="retour()">Annuler</button>
          <button type="button" class="btn p" [disabled]="enCours()" (click)="enregistrer()">
            Enregistrer
          </button>
        </div>
      </div>
    } @else if (store.erreur()) {
      <div class="page">
        <kb-bandeau ton="danger">{{ store.erreur() }}</kb-bandeau>
      </div>
    }
  `,
})
export class ModifierFiche {
  readonly id = input.required<string>();
  protected readonly store = inject(FicheEleve);
  private readonly api = inject(ElevesApi);
  private readonly toasts = inject(Toasts);
  private readonly espace = espaceDeRoute();
  private readonly revenir = retourArriere();
  readonly retour = () => this.revenir(['/', this.espace(), 'eleves', this.id()]);
  readonly form = signal<Record<string, string>>({});
  readonly pret = signal(false);
  readonly nomEleve = signal('');
  readonly erreur = signal<string | null>(null);
  readonly enCours = signal(false);

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.store.charger(id));
    });
    effect(() => {
      const e = this.store.eleve();
      if (!e || e.id !== this.id() || untracked(this.pret)) return;
      this.nomEleve.set(`${e.prenom} ${e.nom}`);
      this.form.set({
        prenom: e.prenom,
        nom: e.nom,
        dateNaissance: e.dateNaissance,
        lieuNaissance: e.lieuNaissance,
        adresse: e.adresse,
        allergies: e.sante.allergies,
        traitements: e.sante.traitements,
        urgenceNom: e.sante.urgenceNom,
        urgenceTelephone: e.sante.urgenceTelephone,
      });
      this.pret.set(true);
    });
  }

  maj(cle: string, v: string): void {
    this.form.update((f) => ({ ...f, [cle]: v }));
  }
  enregistrer(): void {
    const f = this.form();
    const e = this.store.eleve()!;
    this.enCours.set(true);
    this.api
      .modifier(e.id, {
        prenom: f['prenom'],
        nom: f['nom'],
        dateNaissance: f['dateNaissance'],
        lieuNaissance: f['lieuNaissance'],
        adresse: f['adresse'],
        sante: {
          ...e.sante,
          allergies: f['allergies'],
          traitements: f['traitements'],
          urgenceNom: f['urgenceNom'],
          urgenceTelephone: f['urgenceTelephone'],
        },
      })
      .subscribe({
        next: (fiche) => {
          this.store.remplacer(fiche);
          this.enCours.set(false);
          this.toasts.succes('Fiche enregistrée');
          this.retour();
        },
        error: (err) => {
          this.enCours.set(false);
          this.erreur.set(messageErreur(err));
        },
      });
  }
}
