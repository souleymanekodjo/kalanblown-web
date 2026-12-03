import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Icone } from '@shared/ui/icone';
import { Modale } from '@shared/ui/modale';
import { Avatar, Bandeau, CyclePastille, EtatVide, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { formaterDate, initiales } from '@shared/utils/format';
import { messageErreur } from '@shared/utils/erreurs';
import { ElevesApi } from '../../data-access/api/eleves-api';
import { FicheEleve } from '../../data-access/stores/fiche-eleve';
import { Referentiel } from '../../data-access/stores/referentiel';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { libelleCycle } from '../../util-modeles/cycles';
import { STATUTS_DOSSIER } from '../../util-modeles/libelles';

/** Cadre du dossier élève : en-tête, onglets, actions (modifier, changer de classe, sortie). */
@Component({
  selector: 'kb-fiche-eleve',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icone, Avatar, Statut, CyclePastille, EtatVide, Modale, FormsModule, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .entete { padding: 22px var(--kb-gouttiere) 0; display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
    .entete h1 { font-size: 24px; margin: 0; }
    .meta { color: var(--kb-texte-3); font-size: 13px; margin-top: 2px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .actions { margin-left: auto; display: flex; gap: 8px; flex-wrap: wrap; }
    @media (max-width: 860px) { .actions { margin-left: 0; width: 100%; } .actions .btn { flex: 1 1 auto; } }



  `,
  template: `
    @if (store.fiche(); as f) {
      <div class="entete">
        <kb-avatar [initiales]="ini()" [taille]="52" />
        <div>
          <h1>{{ f.eleve.prenom }} {{ f.eleve.nom }}</h1>
          <div class="meta">
            <span>{{ f.eleve.matricule }}</span>·
            <span>{{ f.classe?.nom ?? 'Sans classe' }}</span>
            @if (f.classe) {
              <span>·</span><kb-cycle [code]="f.classe.cycle" [libelle]="libelleCycle(f.classe.cycle)" />
            }
            <kb-statut [libelle]="statut().libelle" [ton]="statut().ton" />
          </div>
        </div>
        <div class="actions">
          @if (peutGerer()) {
            <a class="btn" [routerLink]="base() + '/modifier'"><kb-icone nom="modifier" [taille]="16" /> Modifier</a>
            <button type="button" class="btn" (click)="modale.set('classe')"><kb-icone nom="classes" [taille]="16" /> Changer de classe</button>
            @if (peutSortir()) {
              <button type="button" class="btn" (click)="modale.set('sortie')"><kb-icone nom="archive" [taille]="16" /> Sortie</button>
            }
          }
          <a class="btn p" [routerLink]="base() + '/communication'"><kb-icone nom="communication" [taille]="16" /> Contacter la famille</a>
        </div>
      </div>
      @if (f.eleve.etat !== 'actif') {
        <div style="padding:12px var(--kb-gouttiere) 0"><kb-bandeau ton="info">Cet élève est {{ f.eleve.etat === 'sorti' ? 'sorti de l\\'établissement' : 'archivé' }}{{ f.eleve.sortie ? ' le ' + date(f.eleve.sortie.date) + ' · ' + f.eleve.sortie.motif : '' }}.</kb-bandeau></div>
      }
      <nav class="tabs" aria-label="Dossier de l'élève">
        @for (o of onglets(); track o.chemin) {
          <a [routerLink]="base() + '/' + o.chemin" routerLinkActive="actif" [routerLinkActiveOptions]="{ exact: o.chemin === '' }" ariaCurrentWhenActive="page">{{ o.libelle }}</a>
        }
      </nav>
      <router-outlet />
    } @else if (store.erreur()) {
      <div style="padding:48px var(--kb-gouttiere)"><kb-etat-vide icone="eleves" titre="Dossier inaccessible" [texte]="store.erreur()!" /></div>
    } @else {
      <div style="padding:48px var(--kb-gouttiere);color:var(--kb-texte-3)" role="status">Chargement du dossier…</div>
    }


    @if (modale() === 'classe' && store.fiche(); as f) {
      <kb-modale titre="Changer de classe" (fermer)="modale.set(null)">
        <p style="margin-top:0">Le changement se fait au sein du même niveau ({{ f.classe?.nom }}). Il est enregistré dans l'historique de l'élève.</p>
        <label class="ch">Nouvelle classe
          <select class="inp" [ngModel]="classeCible()" (ngModelChange)="classeCible.set($event)">
            <option value="">Choisir…</option>
            @for (c of classesPossibles(); track c.id) {
              <option [value]="c.id">{{ c.nom }}</option>
            }
          </select>
        </label>
        <label class="ch">Motif (obligatoire)<input class="inp" [ngModel]="motif()" (ngModelChange)="motif.set($event)" placeholder="Ex. équilibrage des effectifs" /></label>
        @if (erreurForm()) {
          <kb-bandeau ton="danger">{{ erreurForm() }}</kb-bandeau>
        }
        <div kbPied>
          <button type="button" class="btn" (click)="modale.set(null)">Annuler</button>
          <button type="button" class="btn p" [disabled]="enCours() || !classeCible() || !motif().trim()" (click)="changerClasse()">Changer de classe</button>
        </div>
      </kb-modale>
    }

    @if (modale() === 'sortie') {
      <kb-modale titre="Sortie de l'établissement" (fermer)="modale.set(null)">
        <label class="ch">Type de sortie
          <select class="inp" [ngModel]="typeSortie()" (ngModelChange)="typeSortie.set($event)">
            <option value="transfert">Transfert vers un autre établissement</option>
            <option value="abandon">Abandon</option>
            <option value="exclusion">Exclusion</option>
          </select>
        </label>
        <label class="ch">Motif (obligatoire)<input class="inp" [ngModel]="motif()" (ngModelChange)="motif.set($event)" /></label>
        @if (typeSortie() === 'transfert') {
          <label class="ch">Établissement d'accueil<input class="inp" [ngModel]="accueil()" (ngModelChange)="accueil.set($event)" /></label>
        }
        <kb-bandeau ton="alerte">L'élève ne figurera plus dans sa classe. Son dossier reste consultable et l'action est journalisée.</kb-bandeau>
        @if (erreurForm()) {
          <kb-bandeau ton="danger">{{ erreurForm() }}</kb-bandeau>
        }
        <div kbPied>
          <button type="button" class="btn" (click)="modale.set(null)">Annuler</button>
          <button type="button" class="btn d" [disabled]="enCours() || !motif().trim()" (click)="sortir()">Confirmer la sortie</button>
        </div>
      </kb-modale>
    }
  `,
})
export class FicheEleveCadre {
  readonly id = input.required<string>();
  protected readonly store = inject(FicheEleve);
  private readonly api = inject(ElevesApi);
  private readonly referentiel = inject(Referentiel);
  private readonly utilisateur = inject(Utilisateur);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);

  readonly libelleCycle = libelleCycle;
  readonly date = formaterDate;
  readonly modale = signal<null | 'classe' | 'sortie'>(null);
  readonly erreurForm = signal<string | null>(null);
  readonly enCours = signal(false);
  readonly classeCible = signal('');
  readonly motif = signal('');
  readonly typeSortie = signal<'transfert' | 'abandon' | 'exclusion'>('transfert');
  readonly accueil = signal('');

  readonly ini = computed(() => {
    const e = this.store.eleve();
    return e ? initiales(`${e.prenom} ${e.nom}`) : '';
  });
  readonly statut = computed(() => STATUTS_DOSSIER[this.store.fiche()?.statut ?? 'ok']);
  readonly base = computed(() => {
    const c = this.store.classe();
    return `/${c?.cycle ?? 'global'}/eleves/${this.id()}`;
  });
  readonly peutGerer = computed(() => this.utilisateur.peut('eleves', 'gerer', this.store.classe()?.cycle ?? 'global') && this.store.eleve()?.etat === 'actif');
  readonly peutSortir = computed(() => this.utilisateur.permission('eleves.archiver'));
  readonly classesPossibles = computed(() => {
    const c = this.store.classe();
    return c ? this.referentiel.classes().filter((x) => x.niveauId === c.niveauId && x.id !== c.id) : [];
  });
  readonly onglets = computed(() => {
    const cycle = this.store.classe()?.cycle;
    const racines = [
      { chemin: '', libelle: "Vue d'ensemble" },
      { chemin: 'presence', libelle: 'Présence' },
    ];
    const peda = cycle === 'creche' ? 'Développement' : cycle === 'maternelle' ? 'Carnet' : 'Scolarité';
    const res = [...racines, { chemin: 'scolarite', libelle: peda }];
    if (this.utilisateur.peut('finances', 'consulter', cycle ?? 'global')) res.push({ chemin: 'finances', libelle: 'Finances' });
    res.push({ chemin: 'documents', libelle: 'Documents' }, { chemin: 'communication', libelle: 'Communication' }, { chemin: 'historique', libelle: 'Historique' });
    return res;
  });

  constructor() {
    effect(() => this.store.charger(this.id()));
  }

  changerClasse(): void {
    this.enCours.set(true);
    this.api.changerClasse(this.id(), this.classeCible(), this.motif()).subscribe({
      next: (fiche) => {
        this.store.remplacer(fiche);
        this.enCours.set(false);
        this.modale.set(null);
        this.classeCible.set('');
        this.motif.set('');
        this.toasts.succes(`Élève transféré en ${fiche.classe?.nom}`);
      },
      error: (err) => {
        this.enCours.set(false);
        this.erreurForm.set(messageErreur(err));
      },
    });
  }
  sortir(): void {
    this.enCours.set(true);
    this.api.sortie(this.id(), { type: this.typeSortie(), motif: this.motif(), etablissementAccueil: this.accueil() || undefined }).subscribe({
      next: (fiche) => {
        this.store.remplacer(fiche);
        this.enCours.set(false);
        this.modale.set(null);
        this.toasts.succes('Sortie enregistrée');
        void this.router.navigate(['/', 'global', 'eleves']);
      },
      error: (err) => {
        this.enCours.set(false);
        this.erreurForm.set(messageErreur(err));
      },
    });
  }
}
