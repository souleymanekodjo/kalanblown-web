import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CelluleDef, ColonneTable, DataTable, PastilleFiltre } from '@shared/ui/data-table';
import { Modale } from '@shared/ui/modale';
import { PageHeader, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate } from '@shared/utils/format';
import { TachesApi } from '../../data-access/api/taches-api';
import { Referentiel } from '../../data-access/stores/referentiel';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { EspaceCode, estEspace } from '../../util-modeles/cycles';
import { PRIORITES } from '../../util-modeles/libelles';
import { PrioriteTache, Tache } from '../../util-modeles/modeles';
import { CompteursDto } from '../../util-modeles/dto';

const ACTIONS: Record<string, string> = {
  appel_non_fait: "Faire l'appel",
  justificatifs: 'Examiner',
  absences_non_justifiees: 'Relancer les familles',
  admissions: 'Ouvrir les admissions',
  bulletin_a_valider: 'Voir les bulletins',
  virements: 'Rapprocher',
  incident: 'Ouvrir',
  remplacement: 'Organiser',
  manuelle: 'Ouvrir',
};

/** Centre « À traiter » : tâches automatiques et manuelles, par priorité et responsable (SFD § 5.5). */
@Component({
  selector: 'kb-centre-taches',
  imports: [DataTable, CelluleDef, PageHeader, Statut, RouterLink, Modale, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; }`,
  template: `
    <kb-page-header titre="À traiter" [sousTitre]="ouvertes().length + ' tâche' + (ouvertes().length > 1 ? 's' : '') + ' ouverte' + (ouvertes().length > 1 ? 's' : '') + ' · ' + urgentes() + ' urgente' + (urgentes() > 1 ? 's' : '') + ' · cochez une tâche une fois faite'">
      <button type="button" class="btn" [attr.aria-pressed]="historique()" (click)="historique.set(!historique())">{{ historique() ? 'Tâches ouvertes' : 'Historique' }}</button>
      <button type="button" class="btn p" (click)="creation.set(true)">Ajouter une tâche</button>
    </kb-page-header>
    <div class="page">
      <kb-data-table
        [lignes]="lignes()"
        [colonnes]="colonnes"
        [cle]="cle"
        legende="Tâches"
        placeholder="Rechercher une tâche"
        [texteRecherche]="texte"
        [pastilles]="pastilles()"
        exportNom="a-traiter"
        [etatCle]="'taches-' + espace()"
        videTitre="Rien à traiter"
        videTexte="Toutes les tâches de ce périmètre sont faites."
      >
        <ng-template kbCellule="fait" let-t>
          <input type="checkbox" [checked]="t.statut !== 'ouverte'" [disabled]="t.statut !== 'ouverte'" (change)="cocher(t)" [attr.aria-label]="'Marquer « ' + t.titre + ' » comme traitée'" />
        </ng-template>
        <ng-template kbCellule="titre" let-t>
          <strong [style.text-decoration]="t.statut === 'ouverte' ? null : 'line-through'">{{ t.titre }}</strong>
          <span style="display:block;font-size:12px;color:var(--kb-texte-3)">{{ t.detail }}</span>
        </ng-template>
        <ng-template kbCellule="priorite" let-t><kb-statut [libelle]="prio(t.priorite).libelle" [ton]="prio(t.priorite).ton" /></ng-template>
        <ng-template kbCellule="echeance" let-t>{{ echeance(t) }}</ng-template>
        <ng-template kbCellule="action" let-t>
          @if (t.statut === 'ouverte') { <a class="btn sm" [routerLink]="t.lien">{{ action(t) }}</a> }
          @else { <span class="k">{{ t.statut === 'faite' ? 'Faite' : 'Résolue automatiquement' }}</span> }
        </ng-template>
      </kb-data-table>
    </div>
    @if (creation()) {
      <kb-modale titre="Ajouter une tâche" (fermer)="creation.set(false)">
        @if (erreur()) { <p class="txt-danger" role="alert">{{ erreur() }}</p> }
        <label class="ch">Intitulé<input class="inp" [ngModel]="form().titre" (ngModelChange)="maj('titre', $event)" /></label>
        <label class="ch">Détail (facultatif)<input class="inp" [ngModel]="form().detail" (ngModelChange)="maj('detail', $event)" /></label>
        <label class="ch">Échéance<input class="inp" type="date" [ngModel]="form().echeance" (ngModelChange)="maj('echeance', $event)" /></label>
        <label class="ch">Priorité
          <select class="inp" [ngModel]="form().priorite" (ngModelChange)="maj('priorite', $event)"><option value="urgente">Urgente</option><option value="haute">Haute</option><option value="normale">Normale</option></select>
        </label>
        <div kbPied>
          <button type="button" class="btn" (click)="creation.set(false)">Annuler</button>
          <button type="button" class="btn p" [disabled]="!form().titre.trim()" (click)="creer()">Ajouter</button>
        </div>
      </kb-modale>
    }
  `,
})
export class CentreTaches {
  private readonly api = inject(TachesApi);
  private readonly ref = inject(Referentiel);
  private readonly utilisateur = inject(Utilisateur);
  private readonly toasts = inject(Toasts);
  private readonly route = inject(ActivatedRoute);

  readonly espace = toSignal(this.route.paramMap.pipe(map((p) => (estEspace(p.get('espace')) ? (p.get('espace') as EspaceCode) : 'global'))), { initialValue: 'global' as EspaceCode });
  readonly taches = signal<Tache[]>([]);
  readonly historique = signal(false);
  readonly creation = signal(false);
  readonly erreur = signal<string | null>(null);
  readonly form = signal({ titre: '', detail: '', echeance: '', priorite: 'normale' as PrioriteTache });

  /** Tâches du périmètre de l'espace : sans cycle (globales) ou du cycle de l'espace. */
  private readonly dansEspace = computed(() => this.taches().filter((t) => this.espace() === 'global' || !t.cycle || t.cycle === this.espace()));
  readonly ouvertes = computed(() => this.dansEspace().filter((t) => t.statut === 'ouverte'));
  readonly urgentes = computed(() => this.ouvertes().filter((t) => t.priorite === 'urgente').length);
  readonly lignes = computed(() => (this.historique() ? this.dansEspace().filter((t) => t.statut !== 'ouverte') : this.ouvertes()));
  private readonly moi = computed(() => this.utilisateur.membre());
  readonly estMienne = (t: Tache) => !!this.moi() && (t.responsableId === this.moi()!.id || t.responsableFonctionId === this.moi()!.fonctionId);

  readonly pastilles = computed<PastilleFiltre<Tache>[]>(() => [
    { cle: 'urgentes', libelle: `Urgentes · ${this.lignes().filter((t) => t.priorite === 'urgente').length}`, test: (t) => t.priorite === 'urgente' },
    { cle: 'miennes', libelle: `Mes tâches · ${this.lignes().filter(this.estMienne).length}`, test: this.estMienne },
  ]);

  constructor() {
    effect(() => this.charger());
  }
  private charger(): void {
    this.api.liste().subscribe((l) => this.taches.set(l));
  }

  cocher(t: Tache): void {
    this.api.faite(t.id).subscribe({
      next: () => {
        this.toasts.succes('Tâche marquée comme faite');
        this.charger();
      },
      error: (e) => this.toasts.erreur(messageErreur(e)),
    });
  }
  maj(cle: 'titre' | 'detail' | 'echeance' | 'priorite', v: string): void {
    this.form.update((f) => ({ ...f, [cle]: v }));
  }
  creer(): void {
    const f = this.form();
    this.api.creer({ titre: f.titre.trim(), detail: f.detail || undefined, echeance: f.echeance || undefined, priorite: f.priorite }).subscribe({
      next: () => {
        this.creation.set(false);
        this.form.set({ titre: '', detail: '', echeance: '', priorite: 'normale' });
        this.toasts.succes('Tâche ajoutée');
        this.charger();
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  readonly prio = (p: PrioriteTache) => PRIORITES[p];
  readonly action = (t: Tache) => ACTIONS[t.type] ?? 'Ouvrir';
  readonly echeance = (t: Tache) => {
    if (!t.echeance) return '—';
    return t.echeance.slice(0, 10) === this.ref.aujourdhui() ? "Aujourd'hui" : formaterDate(t.echeance);
  };
  readonly responsable = (t: Tache) => {
    if (t.responsableId) {
      const m = this.ref.membres().find((x) => x.id === t.responsableId);
      return m ? `${m.prenom} ${m.nom}` : '—';
    }
    return this.ref.fonctions().find((f) => f.id === t.responsableFonctionId)?.libelle ?? '—';
  };
  readonly cle = (t: Tache) => t.id;
  readonly texte = (t: Tache) => `${t.titre} ${t.detail} ${this.responsable(t)}`;
  readonly colonnes: ColonneTable<Tache>[] = [
    { cle: 'fait', titre: '', fixe: true, export: () => '', largeur: '44px' },
    { cle: 'titre', titre: 'Tâche', tri: (t) => t.titre, texte: (t) => `${t.titre} — ${t.detail}`, fixe: true },
    { cle: 'priorite', titre: 'Priorité', tri: (t) => ({ urgente: 0, haute: 1, normale: 2 })[t.priorite], texte: (t) => PRIORITES[t.priorite].libelle },
    { cle: 'responsable', titre: 'Responsable', tri: (t) => this.responsable(t), texte: (t) => this.responsable(t) },
    { cle: 'echeance', titre: 'Échéance', tri: (t) => t.echeance ?? '9999', texte: (t) => this.echeance(t) },
    { cle: 'action', titre: 'Action', fixe: true, export: () => '' },
  ];
}
