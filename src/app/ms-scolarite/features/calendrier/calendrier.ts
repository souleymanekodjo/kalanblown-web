import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Modale } from '@shared/ui/modale';
import { Bandeau, CyclePastille, EtatVide, PageHeader, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { ajouterJours, dateIso, formaterDate, formaterDateLongue, nomMois } from '@shared/utils/format';
import { CalendrierApi } from '../../data-access/api/calendrier-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { Referentiel } from '../../data-access/stores/referentiel';
import { CYCLES, CycleCode, libelleCycle } from '../../util-modeles/cycles';
import { CalendrierDto, EvenementDto } from '../../util-modeles/dto';
import { TYPES_EVENEMENT } from '../../util-modeles/libelles';
import { TypeEvenement } from '../../util-modeles/modeles';

type Vue = 'mois' | 'semaine' | 'liste';
const JOURS = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'];

/** Calendrier de l'année scolaire : vues mois, semaine et liste, filtre par cycle, événements visibles des familles (SFD § 5.15). */
@Component({
  selector: 'kb-calendrier',
  imports: [PageHeader, FormsModule, Modale, Bandeau, EtatVide, Statut, CyclePastille, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .barre { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .nav { display: flex; align-items: center; gap: 8px; } .nav h2 { margin: 0 8px; min-width: 170px; }
    .seg { display: inline-flex; border: 1px solid var(--kb-bord); border-radius: 10px; overflow: hidden; } .seg button { border: 0; background: var(--kb-surface); padding: 7px 14px; font: inherit; cursor: pointer; color: var(--kb-texte-2); } .seg button.on { background: var(--kb-primaire-doux); color: var(--kb-primaire); font-weight: 600; }
    .filtres { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
    .filtres button { border: 1px solid var(--kb-bord); background: var(--kb-surface); border-radius: 999px; padding: 4px 12px; font: inherit; font-size: 13px; cursor: pointer; color: var(--kb-texte-2); } .filtres button.on { background: var(--kb-primaire-doux); border-color: var(--kb-primaire); color: var(--kb-primaire); font-weight: 600; }
    .grille { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border: 1px solid var(--kb-bord); border-radius: 12px; overflow: hidden; }
    .grille .e { padding: 8px; font-size: 12px; font-weight: 600; color: var(--kb-texte-3); background: var(--kb-neutre-doux); border-bottom: 1px solid var(--kb-bord); }
    .jour { min-height: 104px; padding: 6px; border-right: 1px solid var(--kb-separateur); border-bottom: 1px solid var(--kb-separateur); display: flex; flex-direction: column; gap: 3px; cursor: default; background: var(--kb-surface); }
    .jour:nth-child(7n) { border-right: 0; } .jour.hors { background: var(--kb-neutre-doux); color: var(--kb-texte-3); } .jour.we { background: var(--kb-neutre-doux); }
    .jour .n { font-size: 12px; font-weight: 600; } .jour.auj .n { background: var(--kb-primaire); color: var(--kb-surface); border-radius: 999px; padding: 1px 7px; align-self: flex-start; }
    .ev { border: 0; text-align: left; font: inherit; font-size: 11.5px; line-height: 1.25; padding: 2px 6px; border-radius: 6px; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .plus { font-size: 11.5px; color: var(--kb-texte-3); }
    .sem { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; } .sem .jour { border: 1px solid var(--kb-bord); border-radius: 12px; min-height: 200px; }
    .liste h3 { margin: 16px 0 6px; font-size: 14px; } .li { display: flex; gap: 12px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--kb-separateur); cursor: pointer; } .li .d { width: 130px; color: var(--kb-texte-3); font-size: 13px; }
    .cote { display: flex; flex-direction: column; gap: 16px; } .venir { display: flex; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--kb-separateur); font-size: 13px; cursor: pointer; background: none; border-left: 0; border-right: 0; border-top: 0; width: 100%; text-align: left; font-family: inherit; color: var(--kb-texte); } .venir b { width: 78px; flex-shrink: 0; font-weight: 600; }
    .ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; } select.inp { width: auto; }
    .cases { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-bottom: 12px; } .cases label { font-weight: 400; font-size: 13px; }
    dl { display: grid; grid-template-columns: 130px 1fr; gap: 6px 12px; margin: 0 0 12px; } dt { color: var(--kb-texte-3); font-size: 13px; } dd { margin: 0; }
    @media (max-width: 1000px) { .grid-main { grid-template-columns: 1fr; } .sem { grid-template-columns: 1fr; } }
  `,
  template: `
    <kb-page-header titre="Calendrier" [sousTitre]="sousTitre()">
      <span class="seg" role="group" aria-label="Affichage">
        @for (v of vues; track v.code) { <button type="button" [class.on]="vue() === v.code" (click)="vue.set(v.code)">{{ v.libelle }}</button> }
      </span>
      @if (d()?.cyclesGerables?.length) { <button type="button" class="btn p" (click)="ouvrirCreation()">Ajouter un événement</button> }
    </kb-page-header>
    <div class="page">
      @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
      <div class="grid-main">
        <section class="card">
          <div class="barre">
            <div class="nav">
              <button type="button" class="btn sm" (click)="decaler(-1)" [attr.aria-label]="vue() === 'semaine' ? 'Semaine précédente' : 'Mois précédent'">‹</button>
              <h2 class="h">{{ titrePeriode() }}</h2>
              <button type="button" class="btn sm" (click)="decaler(1)" [attr.aria-label]="vue() === 'semaine' ? 'Semaine suivante' : 'Mois suivant'">›</button>
              <button type="button" class="btn sm" (click)="aujourdhui()">Aujourd'hui</button>
            </div>
          </div>
          <div class="filtres" role="group" aria-label="Filtrer par cycle">
            @for (c of cycles; track c.code) { <button type="button" [class.on]="filtre().has(c.code)" (click)="basculerFiltre(c.code)">{{ c.libelle }}</button> }
          </div>

          @switch (vue()) {
            @case ('mois') {
              <div class="grille" role="grid" aria-label="Calendrier du mois">
                @for (j of jours; track j) { <div class="e" role="columnheader">{{ j }}</div> }
                @for (c of casesMois(); track c.date) { <ng-container *ngTemplateOutlet="caseJour; context: { $implicit: c, max: 3 }" /> }
              </div>
            }
            @case ('semaine') {
              <div class="sem">
                @for (c of casesSemaine(); track c.date) { <ng-container *ngTemplateOutlet="caseJour; context: { $implicit: c, max: 8 }" /> }
              </div>
            }
            @default {
              <div class="liste">
                @for (g of groupes(); track g.mois) {
                  <h3>{{ g.mois }}</h3>
                  @for (e of g.evenements; track e.id) {
                    <div class="li" tabindex="0" role="button" (click)="detail.set(e)" (keydown.enter)="detail.set(e)">
                      <span class="d">{{ plage(e) }}</span><strong style="flex:1">{{ e.titre }}</strong><kb-statut [libelle]="types[e.type].libelle" [ton]="types[e.type].ton" />
                    </div>
                  }
                } @empty { <kb-etat-vide icone="calendrier" titre="Aucun événement" texte="Aucun événement pour les cycles sélectionnés." /> }
              </div>
            }
          }
        </section>

        <aside class="cote">
          <section class="card">
            <h2 class="h">À venir</h2>
            @for (e of aVenir(); track e.id) {
              <button type="button" class="venir" (click)="detail.set(e)"><b>{{ jourCourt(e.debut) }}</b><span>{{ e.titre }}</span></button>
            } @empty { <span class="k">Rien de prévu prochainement.</span> }
          </section>
          <section class="card">
            <h2 class="h">Partager</h2>
            <p class="k" style="margin-top:0">Les familles voient les événements des cycles de leurs enfants dans l'application parents.</p>
            @if (message()) { <kb-bandeau ton="succes">{{ message() }}</kb-bandeau> }
            @if (prochainFamille(); as p) {
              <button type="button" class="btn" [disabled]="!p.peutGerer" (click)="rappel(p)">Envoyer un rappel aux familles</button>
              <p class="k">Prochain événement visible des familles : {{ p.titre }}, {{ jourCourt(p.debut) }}.</p>
            }
          </section>
        </aside>
      </div>
    </div>

    <ng-template #caseJour let-c let-max="max">
      <div class="jour" [class.hors]="c.hors" [class.we]="c.weekend" [class.auj]="c.date === auj()">
        <span class="n">{{ c.numero }}</span>
        @for (e of c.evenements.slice(0, max); track e.id) {
          <button type="button" class="ev t-{{ tonDe(e) }}" [attr.title]="e.titre" (click)="detail.set(e)">{{ e.titre }}</button>
        }
        @if (c.evenements.length > max) { <span class="plus">+{{ c.evenements.length - max }} autres</span> }
      </div>
    </ng-template>

    @if (detail(); as e) {
      <kb-modale [titre]="e.titre" (fermer)="detail.set(null)">
        <dl>
          <dt>Type</dt><dd><kb-statut [libelle]="types[e.type].libelle" [ton]="types[e.type].ton" /></dd>
          <dt>Date</dt><dd>{{ plage(e, true) }}</dd>
          <dt>Cycles</dt><dd>@for (c of e.cycles; track c) { <kb-cycle [code]="c" [libelle]="cyc(c)" /> }</dd>
          @if (e.classes.length) { <dt>Classes</dt><dd>{{ e.classes.join(', ') }}</dd> }
          <dt>Familles</dt><dd>{{ e.visibleFamilles ? 'Visible dans l\\'application parents' : 'Interne à l\\'établissement' }}</dd>
          <dt>Rappel</dt><dd>{{ rappels[e.rappel] }}</dd>
        </dl>
        @if (e.auto) { <kb-bandeau ton="info">Événement généré par les périodes de l'année : à modifier dans Paramètres › Périodes et notation.</kb-bandeau> }
        <div kbPied>
          @if (e.peutGerer) {
            <button type="button" class="btn" (click)="supprimer(e)">Supprimer</button>
            <button type="button" class="btn" (click)="ouvrirEdition(e)">Modifier</button>
          }
          <button type="button" class="btn p" (click)="detail.set(null)">Fermer</button>
        </div>
      </kb-modale>
    }

    @if (formulaire(); as f) {
      <kb-modale [titre]="f.id ? 'Modifier l\\'événement' : 'Ajouter un événement'" largeur="600px" (fermer)="formulaire.set(null)">
        <label class="ch">Titre<input class="inp" name="titre" [ngModel]="f.titre" (ngModelChange)="maj({ titre: $event })" /></label>
        <label class="ch">Type
          <select class="inp" name="type" [ngModel]="f.type" (ngModelChange)="maj({ type: $event })">@for (t of listeTypes; track t) { <option [value]="t">{{ types[t].libelle }}</option> }</select>
        </label>
        <label><input type="checkbox" name="journee" [ngModel]="f.journee" (ngModelChange)="changerJournee($event)" /> Toute la journée</label>
        <label class="ch" style="margin-top:10px">Début<input class="inp" [type]="f.journee ? 'date' : 'datetime-local'" name="debut" [ngModel]="f.debut" (ngModelChange)="maj({ debut: $event })" /></label>
        <label class="ch">Fin (facultatif)<input class="inp" [type]="f.journee ? 'date' : 'datetime-local'" name="fin" [ngModel]="f.fin ?? ''" (ngModelChange)="maj({ fin: $event || undefined })" /></label>
        <div class="ch">Cycles concernés
          <span class="cases">@for (c of cyclesFormulaire(); track c.code) { <label><input type="checkbox" [checked]="f.cycles.includes(c.code)" (change)="basculerCycle(c.code)" /> {{ c.libelle }}</label> }</span>
        </div>
        <label><input type="checkbox" name="familles" [ngModel]="f.visibleFamilles" (ngModelChange)="maj({ visibleFamilles: $event })" /> Visible des familles</label>
        <label class="ch" style="margin-top:10px">Rappel aux familles
          <select class="inp" name="rappel" [ngModel]="f.rappel" (ngModelChange)="maj({ rappel: $event })"><option value="aucun">Aucun</option><option value="j-1">La veille</option><option value="j-2">2 jours avant</option><option value="j-7">7 jours avant</option></select>
        </label>
        @if (erreurForm()) { <kb-bandeau ton="danger">{{ erreurForm() }}</kb-bandeau> }
        <div kbPied><button type="button" class="btn" (click)="formulaire.set(null)">Annuler</button><button type="button" class="btn p" (click)="enregistrer()">Enregistrer</button></div>
      </kb-modale>
    }
  `,
})
export class Calendrier {
  private readonly api = inject(CalendrierApi);
  private readonly ref = inject(Referentiel);
  private readonly toasts = inject(Toasts);
  readonly espace = espaceDeRoute();
  readonly d = signal<CalendrierDto | null>(null);
  readonly vue = signal<Vue>('mois');
  readonly pivot = signal('');
  readonly filtre = signal<Set<CycleCode>>(new Set());
  readonly detail = signal<EvenementDto | null>(null);
  readonly formulaire = signal<(Omit<EvenementDto, 'id' | 'classes' | 'auto' | 'peutGerer'> & { id?: string }) | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly erreurForm = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly auj = this.ref.aujourdhui;
  readonly jours = JOURS;
  readonly types = TYPES_EVENEMENT;
  readonly cycles = CYCLES;
  readonly cyc = libelleCycle;
  readonly listeTypes = Object.keys(TYPES_EVENEMENT) as TypeEvenement[];
  readonly rappels: Record<string, string> = { aucun: 'Aucun', 'j-1': 'La veille', 'j-2': '2 jours avant', 'j-7': '7 jours avant' };
  readonly vues: { code: Vue; libelle: string }[] = [{ code: 'mois', libelle: 'Mois' }, { code: 'semaine', libelle: 'Semaine' }, { code: 'liste', libelle: 'Liste' }];

  readonly evenements = computed(() => {
    const f = this.filtre();
    return (this.d()?.evenements ?? []).filter((e) => !f.size || e.cycles.some((c) => f.has(c)));
  });
  readonly sousTitre = computed(() => {
    const d = this.d();
    return d ? `Année scolaire ${d.anneeLibelle} · rentrée le ${formaterDate(d.rentree)}, fin des cours le ${formaterDate(d.fin)}` : '';
  });
  readonly titrePeriode = computed(() => {
    const p = this.pivot();
    if (!p) return '';
    if (this.vue() === 'semaine') {
      const s = this.debutSemaine(p);
      return `${formaterDate(s)} – ${formaterDate(ajouterJours(s, 6))}`;
    }
    return `${nomMois(Number(p.slice(5, 7)) - 1)} ${p.slice(0, 4)}`;
  });
  readonly casesMois = computed(() => {
    const p = this.pivot();
    if (!p) return [];
    const premier = `${p.slice(0, 7)}-01`;
    const debut = this.debutSemaine(premier);
    const fin = new Date(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0);
    const dernier = dateIso(fin);
    const n = Math.ceil((((new Date(`${dernier}T12:00`).getTime() - new Date(`${debut}T12:00`).getTime()) / 86_400_000) + 1) / 7) * 7;
    return Array.from({ length: n }, (_, i) => this.caseDe(ajouterJours(debut, i), p.slice(0, 7)));
  });
  readonly casesSemaine = computed(() => {
    const p = this.pivot();
    if (!p) return [];
    const s = this.debutSemaine(p);
    return Array.from({ length: 7 }, (_, i) => this.caseDe(ajouterJours(s, i), null));
  });
  readonly groupes = computed(() => {
    const m = new Map<string, EvenementDto[]>();
    for (const e of this.evenements()) {
      const k = `${nomMois(Number(e.debut.slice(5, 7)) - 1)} ${e.debut.slice(0, 4)}`;
      (m.get(k) ?? m.set(k, []).get(k)!).push(e);
    }
    return [...m].map(([mois, evenements]) => ({ mois, evenements }));
  });
  readonly aVenir = computed(() => this.evenements().filter((e) => (e.fin ?? e.debut).slice(0, 10) >= this.auj() && e.type !== 'vacances').slice(0, 6));
  readonly prochainFamille = computed(() => this.evenements().find((e) => e.visibleFamilles && e.debut.slice(0, 10) >= this.auj()) ?? null);
  readonly cyclesFormulaire = computed(() => this.cycles.filter((c) => this.d()?.cyclesGerables.includes(c.code)));

  constructor() {
    effect(() => {
      const e = this.espace();
      const auj = this.auj();
      untracked(() => {
        if (auj && !this.pivot()) this.pivot.set(auj);
        this.api.charger(e).subscribe({ next: (x) => this.d.set(x), error: (err) => this.erreur.set(messageErreur(err)) });
      });
    });
  }

  private debutSemaine(iso: string): string {
    const d = new Date(`${iso}T12:00`);
    return ajouterJours(iso, -((d.getDay() + 6) % 7));
  }
  private caseDe(date: string, mois: string | null) {
    const dow = (new Date(`${date}T12:00`).getDay() + 6) % 7;
    return {
      date,
      numero: Number(date.slice(8, 10)),
      hors: mois !== null && !date.startsWith(mois),
      weekend: dow >= 5,
      evenements: this.evenements().filter((e) => e.debut.slice(0, 10) <= date && (e.fin ?? e.debut).slice(0, 10) >= date),
    };
  }

  decaler(n: number): void {
    const p = this.pivot();
    if (this.vue() === 'semaine') this.pivot.set(ajouterJours(p, 7 * n));
    else {
      const d = new Date(Number(p.slice(0, 4)), Number(p.slice(5, 7)) - 1 + n, 1);
      this.pivot.set(dateIso(d));
    }
  }
  aujourdhui(): void {
    this.pivot.set(this.auj());
  }
  basculerFiltre(c: CycleCode): void {
    this.filtre.update((s) => {
      const n = new Set(s);
      if (!n.delete(c)) n.add(c);
      return n;
    });
  }
  tonDe(e: EvenementDto): string {
    return TYPES_EVENEMENT[e.type].ton;
  }
  jourCourt(iso: string): string {
    const d = new Date(`${iso.slice(0, 10)}T12:00`);
    return `${['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'][d.getDay()]} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  }
  plage(e: EvenementDto, longue = false): string {
    const f = longue ? formaterDateLongue : formaterDate;
    const h = e.journee ? '' : ` à ${e.debut.slice(11, 16)}`;
    const fin = e.fin && e.fin.slice(0, 10) !== e.debut.slice(0, 10) ? ` → ${f(e.fin.slice(0, 10))}` : '';
    return `${f(e.debut.slice(0, 10))}${h}${fin}`;
  }

  // ---- Édition
  ouvrirCreation(): void {
    this.erreurForm.set(null);
    const g = this.d()?.cyclesGerables ?? [];
    this.formulaire.set({ titre: '', type: 'reunion', debut: this.auj(), journee: true, cycles: g.length === 1 ? [...g] : [], visibleFamilles: true, rappel: 'j-1' });
  }
  ouvrirEdition(e: EvenementDto): void {
    this.erreurForm.set(null);
    this.detail.set(null);
    this.formulaire.set({ id: e.id, titre: e.titre, type: e.type, debut: e.journee ? e.debut.slice(0, 10) : e.debut, fin: e.fin, journee: e.journee, cycles: [...e.cycles], visibleFamilles: e.visibleFamilles, rappel: e.rappel });
  }
  maj(patch: Partial<NonNullable<ReturnType<typeof this.formulaire>>>): void {
    this.formulaire.update((f) => (f ? { ...f, ...patch } : f));
  }
  changerJournee(j: boolean): void {
    this.formulaire.update((f) => (f ? { ...f, journee: j, debut: j ? f.debut.slice(0, 10) : `${f.debut.slice(0, 10)}T08:00`, fin: undefined } : f));
  }
  basculerCycle(c: CycleCode): void {
    this.formulaire.update((f) => (f ? { ...f, cycles: f.cycles.includes(c) ? f.cycles.filter((x) => x !== c) : [...f.cycles, c] } : f));
  }
  enregistrer(): void {
    const f = this.formulaire();
    if (!f) return;
    const { id, ...corps } = f;
    const obs = id ? this.api.modifier(id, corps) : this.api.creer(corps);
    obs.subscribe({
      next: () => {
        this.formulaire.set(null);
        this.toasts.succes(id ? 'Événement modifié' : 'Événement ajouté');
        this.api.charger(this.espace()).subscribe((x) => this.d.set(x));
      },
      error: (e) => this.erreurForm.set(messageErreur(e)),
    });
  }
  supprimer(e: EvenementDto): void {
    this.api.supprimer(e.id).subscribe({
      next: () => {
        this.detail.set(null);
        this.d.update((d) => (d ? { ...d, evenements: d.evenements.filter((x) => x.id !== e.id) } : d));
        this.toasts.succes('Événement supprimé');
      },
      error: (err) => {
        this.detail.set(null);
        this.erreur.set(messageErreur(err));
      },
    });
  }
  rappel(e: EvenementDto): void {
    this.message.set(null);
    this.api.rappel(e.id).subscribe({
      next: (x) => {
        this.message.set(`Rappel envoyé à ${x.destinataires} familles.`);
        this.toasts.succes('Rappel envoyé');
      },
      error: (err) => this.erreur.set(messageErreur(err)),
    });
  }
}
