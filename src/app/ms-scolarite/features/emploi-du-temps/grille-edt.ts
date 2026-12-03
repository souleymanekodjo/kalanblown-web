import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { imprimer } from '@shared/export/export';
import { Modale } from '@shared/ui/modale';
import { Bandeau, PageHeader } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDateLongue } from '@shared/utils/format';
import { EdtApi } from '../../data-access/api/edt-api';
import { CaseEdtDto, EdtDto } from '../../util-modeles/dto';

type Vue = EdtDto['vue'];
const VUES: { code: Vue; libelle: string }[] = [
  { code: 'classe', libelle: 'Par classe' },
  { code: 'enseignant', libelle: 'Par enseignant' },
  { code: 'salle', libelle: 'Par salle' },
];
const NOMS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

/** Emploi du temps hebdomadaire par classe, enseignant ou salle, avec contrôle des conflits (SFD § 5.10). */
@Component({
  selector: 'kb-grille-edt',
  imports: [PageHeader, Bandeau, FormsModule, Modale, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .zone { overflow-x: auto; }
    .edt { width: 100%; border-collapse: separate; border-spacing: 6px; table-layout: fixed; min-width: 760px; }
    .edt th { font-size: 13px; color: var(--kb-texte-2); font-weight: 600; text-align: left; padding: 4px 6px; }
    .edt th.h { width: 70px; color: var(--kb-texte-3); }
    .edt td { vertical-align: top; height: 76px; padding: 0; background: var(--kb-surface-2); border-radius: 10px; }
    .edt td.vide { cursor: pointer; } .edt td.vide:hover { background: var(--kb-primaire-doux); }
    .edt td.sur { outline: 2px dashed var(--kb-primaire); }
    .c { display: block; width: 100%; height: 100%; box-sizing: border-box; padding: 8px 10px; border-radius: 10px; background: var(--kb-primaire-doux); border: 1px solid transparent; text-align: left; font: inherit; font-size: 12.5px; color: var(--kb-texte); cursor: pointer; line-height: 1.35; }
    .c strong { display: block; font-size: 13px; } .c span { color: var(--kb-texte-2); }
    .c.conflit { background: var(--kb-danger-doux); border-color: var(--kb-danger); } .c.conflit em { color: var(--kb-danger); font-style: normal; font-weight: 600; display: block; }
    .c.remp { background: var(--kb-alerte-doux); }
    .barre { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-bottom: 14px; } .barre select.inp { width: auto; min-width: 200px; }
    .ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; }
    .deux { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  `,
  template: `
    @if (d(); as d) {
      <kb-page-header titre="Emploi du temps" [sousTitre]="'Semaine du ' + jour(d.semaine.debut) + ' au ' + jour(d.semaine.fin)">
        <a class="btn" [routerLink]="['/', espace(), 'emploi-du-temps', 'remplacements']">Remplacements</a>
        <button type="button" class="btn" (click)="imprimer()">Exporter en PDF</button>
        <button type="button" class="btn p" (click)="imprimer()">Imprimer</button>
      </kb-page-header>
      <div class="page">
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        @if (d.conflits.length) { <kb-bandeau ton="danger">{{ d.conflits.length }} conflit(s) à résoudre : {{ d.conflits[0] }}@if (d.conflits.length > 1) { (et {{ d.conflits.length - 1 }} autre(s)) }</kb-bandeau> }
        <section class="card zone-impression">
          <div class="barre">
            <label for="vue" class="k">Vue</label>
            <select id="vue" class="inp" [ngModel]="d.vue" (ngModelChange)="changerVue($event)">
              @for (v of vues; track v.code) { <option [value]="v.code">{{ v.libelle }}</option> }
            </select>
            <select class="inp" aria-label="Cible" [ngModel]="d.cibleId" (ngModelChange)="cible.set($event)">
              @for (o of liste(); track o.id) { <option [value]="o.id">{{ o.nom }}</option> }
            </select>
            <span class="k">{{ d.cibleNom }}@if (d.modifiable) { · Faites glisser un cours pour le déplacer ; la vérification est automatique. }</span>
          </div>
          <div class="zone">
            <table class="edt" aria-label="Emploi du temps de la semaine">
              <thead><tr><th class="h"></th>@for (j of jours(); track j) { <th>{{ noms[j - 1] }}</th> }</tr></thead>
              <tbody>
                @for (p of d.plages; track p.debut) {
                  <tr>
                    <th class="h" scope="row">{{ p.debut }}</th>
                    @for (j of jours(); track j) {
                      <td [class.vide]="!cases(j, p.debut).length && d.modifiable && d.vue === 'classe'" [class.sur]="survol() === j + '|' + p.debut" (dragover)="survoler($event, j, p.debut)" (dragleave)="survol.set('')" (drop)="deposer($event, j, p)" (click)="!cases(j, p.debut).length && ajouter(j, p)">
                        @for (c of cases(j, p.debut); track c.id) {
                          <button type="button" class="c" [class.conflit]="c.conflit" [class.remp]="c.remplacant" [attr.draggable]="d.modifiable" (dragstart)="glisser($event, c)" (click)="$event.stopPropagation(); ouvrir(c)">
                            <strong>{{ c.matiere }}</strong>
                            <span>{{ d.vue === 'classe' ? c.salle + ' · ' + (c.remplacant ?? c.enseignant) : d.vue === 'enseignant' ? c.classe + ' · ' + c.salle : c.classe + ' · ' + c.enseignant }}</span>
                            @if (c.conflit) { <em>{{ c.conflit }}</em> }
                          </button>
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      </div>

      @if (edition(); as e) {
        <kb-modale [titre]="e.id ? 'Modifier le cours' : 'Ajouter un cours'" (fermer)="edition.set(null)">
          <label class="ch">Matière
            <select class="inp" [ngModel]="e.matiereId" (ngModelChange)="maj('matiereId', $event)" [disabled]="!!e.id">
              <option value="">— Choisir —</option>
              @for (m of d.options.matieres; track m.id) { <option [value]="m.id">{{ m.nom }}</option> }
            </select>
          </label>
          <div class="deux">
            <label class="ch">Jour<select class="inp" [ngModel]="e.jour" (ngModelChange)="maj('jour', +$event)">@for (j of [1,2,3,4,5,6]; track j) { <option [value]="j">{{ noms[j - 1] }}</option> }</select></label>
            <label class="ch">Salle<select class="inp" [ngModel]="e.salleId" (ngModelChange)="maj('salleId', $event)"><option value="">—</option>@for (s of d.options.salles; track s.id) { <option [value]="s.id">{{ s.nom }}</option> }</select></label>
            <label class="ch">Début<input class="inp" type="time" [ngModel]="e.debut" (ngModelChange)="maj('debut', $event)" /></label>
            <label class="ch">Fin<input class="inp" type="time" [ngModel]="e.fin" (ngModelChange)="maj('fin', $event)" /></label>
          </div>
          <label class="ch">Enseignant<select class="inp" [ngModel]="e.enseignantId" (ngModelChange)="maj('enseignantId', $event)"><option value="">—</option>@for (m of d.options.enseignants; track m.id) { <option [value]="m.id">{{ m.nom }}</option> }</select></label>
          @if (erreurModale()) { <kb-bandeau ton="danger">{{ erreurModale() }}</kb-bandeau> }
          <div kbPied>
            @if (e.id && d.modifiable) { <button type="button" class="btn" style="margin-right:auto" (click)="supprimer(e.id)">Supprimer</button> }
            <button type="button" class="btn" (click)="edition.set(null)">Annuler</button>
            @if (d.modifiable) { <button type="button" class="btn p" (click)="valider()">Enregistrer</button> }
          </div>
        </kb-modale>
      }
    } @else if (erreur()) { <div class="page"><kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau></div> }
  `,
})
export class GrilleEdt {
  private readonly api = inject(EdtApi);
  private readonly toasts = inject(Toasts);
  private readonly route = inject(ActivatedRoute);
  readonly espace = toSignal(this.route.paramMap.pipe(map((p) => p.get('espace') ?? 'global')), { initialValue: 'global' });
  readonly vue = signal<Vue>('classe');
  readonly cible = signal<string | undefined>(undefined);
  readonly d = signal<EdtDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly erreurModale = signal<string | null>(null);
  readonly survol = signal('');
  readonly edition = signal<{ id?: string; classeId: string; matiereId: string; jour: number; debut: string; fin: string; salleId: string; enseignantId: string } | null>(null);
  readonly vues = VUES;
  readonly noms = NOMS;
  readonly jour = (iso: string) => formaterDateLongue(iso);
  readonly imprimer = () => imprimer(true);
  readonly jours = computed(() => (this.d()?.cases.some((c) => c.jour === 6) ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5]));
  readonly liste = computed(() => {
    const d = this.d();
    return !d ? [] : d.vue === 'classe' ? d.options.classes : d.vue === 'enseignant' ? d.options.enseignants : d.options.salles;
  });

  constructor() {
    effect(() => {
      const e = this.espace();
      const v = this.vue();
      const c = this.cible();
      untracked(() => this.charger(e, v, c));
    });
  }
  private charger(e: string, v: Vue, c?: string): void {
    this.api.semaine(e, v, c).subscribe({
      next: (d) => {
        this.d.set(d);
        this.erreur.set(null);
      },
      error: (err) => this.erreur.set(messageErreur(err)),
    });
  }
  private recharger(): void {
    this.charger(this.espace(), this.vue(), this.d()?.cibleId);
  }
  changerVue(v: Vue): void {
    this.cible.set(undefined);
    this.vue.set(v);
  }
  cases(jour: number, debut: string): CaseEdtDto[] {
    return this.d()?.cases.filter((c) => c.jour === jour && c.debut === debut) ?? [];
  }

  // Glisser-déposer : le cours prend le jour et la plage de la case cible.
  glisser(ev: DragEvent, c: CaseEdtDto): void {
    ev.dataTransfer?.setData('text/plain', c.id);
  }
  survoler(ev: DragEvent, j: number, debut: string): void {
    if (!this.d()?.modifiable) return;
    ev.preventDefault();
    this.survol.set(`${j}|${debut}`);
  }
  deposer(ev: DragEvent, jour: number, p: { debut: string; fin: string }): void {
    ev.preventDefault();
    this.survol.set('');
    const id = ev.dataTransfer?.getData('text/plain');
    if (!id || !this.d()?.modifiable) return;
    this.api.deplacer(id, { jour, debut: p.debut, fin: p.fin }).subscribe({
      next: (c) => {
        if (c.conflit) this.toasts.erreur(`Conflit : ${c.conflit}`);
        else this.toasts.succes('Cours déplacé');
        this.recharger();
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  ouvrir(c: CaseEdtDto): void {
    this.erreurModale.set(null);
    this.edition.set({ id: c.id, classeId: c.classeId, matiereId: this.d()!.options.matieres.find((m) => m.nom === c.matiere)?.id ?? '', jour: c.jour, debut: c.debut, fin: c.fin, salleId: c.salleId ?? '', enseignantId: c.enseignantId ?? '' });
  }
  ajouter(jour: number, p: { debut: string; fin: string }): void {
    const d = this.d()!;
    if (!d.modifiable || d.vue !== 'classe') return;
    this.erreurModale.set(null);
    this.edition.set({ classeId: d.cibleId, matiereId: '', jour, debut: p.debut, fin: p.fin, salleId: '', enseignantId: '' });
  }
  maj(cle: string, v: string | number): void {
    this.edition.update((e) => (e ? { ...e, [cle]: v } : e));
  }
  valider(): void {
    const e = this.edition()!;
    const corps = { jour: e.jour, debut: e.debut, fin: e.fin, salleId: e.salleId || undefined, enseignantId: e.enseignantId || undefined };
    const obs = e.id ? this.api.deplacer(e.id, corps) : this.api.ajouter({ ...corps, classeId: e.classeId, matiereId: e.matiereId });
    obs.subscribe({
      next: (c) => {
        this.edition.set(null);
        if (c.conflit) this.toasts.erreur(`Enregistré avec un conflit : ${c.conflit}`);
        else this.toasts.succes('Cours enregistré');
        this.recharger();
      },
      error: (err) => this.erreurModale.set(messageErreur(err)),
    });
  }
  supprimer(id: string): void {
    this.api.supprimer(id).subscribe({
      next: () => {
        this.edition.set(null);
        this.toasts.succes('Cours supprimé');
        this.recharger();
      },
      error: (err) => this.erreurModale.set(messageErreur(err)),
    });
  }
}
