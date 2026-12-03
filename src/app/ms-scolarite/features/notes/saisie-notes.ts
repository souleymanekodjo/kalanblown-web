import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Bandeau, Kpi, PageHeader, Progress, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterNombre } from '@shared/utils/format';
import { NotesApi } from '../../data-access/api/bulletins-api';
import { GrilleNotesDto } from '../../util-modeles/dto';

type Saisie = Record<string, { valeur: string; absent: boolean }>;
const STATUTS = { brouillon: { libelle: 'Brouillon', ton: 'alerte' }, validee: { libelle: 'Validée', ton: 'succes' }, verrouillee: { libelle: 'Verrouillée', ton: 'primaire' } } as const;

/** Grille de saisie des notes d'une classe pour une matière : devoirs, interrogations, composition (SFD § 5.8). */
@Component({
  selector: 'kb-saisie-notes',
  imports: [PageHeader, Statut, Bandeau, Kpi, Progress, RouterLink, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .zone { overflow-x: auto; }
    .tbl input { width: 64px; text-align: right; padding: 5px 7px; border: 1px solid var(--kb-bord-fort); border-radius: 8px; background: var(--kb-surface); color: var(--kb-texte); font: inherit; }
    .tbl input.err { border-color: var(--kb-danger); background: var(--kb-danger-doux); }
    .tbl input:disabled { background: var(--kb-surface-2); border-color: transparent; }
    .tbl input.app { width: 100%; min-width: 160px; text-align: left; }
    .tbl td.abs { text-align: center; }
    .sel { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .sel select.inp { width: auto; min-width: 190px; }
    .mf { font-weight: 700; font-variant-numeric: tabular-nums; }
    .bloque { color: var(--kb-danger); }
  `,
  template: `
    @if (g(); as g) {
      <kb-page-header [titre]="'Saisie des notes · ' + g.classeNom" [sousTitre]="g.matiereNom + ' · coefficient ' + g.coefficient + ' · ' + g.periode.libelle">
        <kb-statut [libelle]="statut().libelle" [ton]="statut().ton" />
        <a class="btn" [routerLink]="['/', g.cycle, 'notes']">Autres matières</a>
      </kb-page-header>
      <div class="page">
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        @if (!g.modifiable) { <kb-bandeau>{{ g.statut === 'verrouillee' ? 'Les notes sont verrouillées (bulletins validés). Seule la direction peut les corriger.' : 'Vous ne pouvez pas modifier ces notes.' }}</kb-bandeau> }
        <div class="grid-4">
          <kb-kpi titre="Moyenne de la classe" [valeur]="g.moyenneClasse === null ? '—' : nb(g.moyenneClasse)" />
          <kb-kpi titre="Moyennes ≥ 10" [valeur]="g.nbSup10 + ' / ' + g.lignes.length" />
          <kb-kpi titre="Plus forte · plus faible" [valeur]="(g.plusForte === null ? '—' : nb(g.plusForte)) + ' · ' + (g.plusFaible === null ? '—' : nb(g.plusFaible))" />
          <kb-kpi titre="Compositions saisies" [valeur]="g.compositionsSaisies + ' / ' + g.lignes.length" [ton]="g.compositionsSaisies < g.lignes.length ? 'alerte' : 'succes'" />
        </div>
        <div class="grid-main">
          <section class="card">
            <div class="sel" style="margin-bottom:12px">
              <label for="mat" class="k">Matière</label>
              <select id="mat" class="inp" [ngModel]="g.matiereId" (ngModelChange)="changerMatiere($event)">
                @for (m of g.matieres; track m.id) { <option [value]="m.id">{{ m.nom }}</option> }
              </select>
              <span class="k">Formule : {{ g.formule }}</span>
            </div>
            <div class="zone">
              <table class="tbl" aria-label="Grille de notes">
                <thead>
                  <tr>
                    <th>N°</th><th>Élève</th>
                    @for (e of g.evaluations; track e.id) { <th class="num">{{ e.libelle }}<span class="k" style="display:block;font-weight:400">/ {{ e.bareme }}</span></th> }
                    <th class="num">Moy. classe</th><th class="num">Moyenne</th><th>Appréciation</th>
                  </tr>
                </thead>
                <tbody>
                  @for (l of g.lignes; track l.eleveId) {
                    <tr>
                      <td class="k">{{ l.numero }}</td><td><strong>{{ l.nom }}</strong></td>
                      @for (e of g.evaluations; track e.id) {
                        <td class="num">
                          <input type="text" inputmode="decimal" [attr.aria-label]="e.libelle + ' ' + l.nom" [disabled]="!g.modifiable" [class.err]="invalide(e.id, l.eleveId, e.bareme)"
                            [value]="saisie()[cle(e.id, l.eleveId)].absent ? 'ABS' : saisie()[cle(e.id, l.eleveId)].valeur"
                            (input)="modifier(e.id, l.eleveId, $any($event.target).value)" />
                        </td>
                      }
                      <td class="num">{{ l.moyenneClasse === null ? '—' : nb(l.moyenneClasse) }}</td>
                      <td class="num mf" [class.bloque]="l.etat === 'bloque'">{{ l.moyenne === null ? (l.etat === 'bloque' ? 'Bloquée' : '—') : nb(l.moyenne) }}</td>
                      <td><input class="app" type="text" [attr.aria-label]="'Appréciation ' + l.nom" [disabled]="!g.modifiable" [value]="appreciations()[l.eleveId] ?? ''" (input)="appreciation(l.eleveId, $any($event.target).value)" /></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <p class="k">Saisir « abs » pour un élève absent à l'évaluation. Une note doit être comprise entre 0 et le barème. La moyenne d'une matière = (moyenne de classe + 2 × composition) ÷ 3.</p>
            @if (g.modifiable) {
              <div class="cluster">
                <button type="button" class="btn" [disabled]="enCours() || !modifiee()" (click)="enregistrer(false)">Enregistrer le brouillon</button>
                <button type="button" class="btn p" [disabled]="enCours()" (click)="enregistrer(true)">Valider la saisie</button>
              </div>
            }
          </section>
          <div class="pile">
            <section class="card">
              <h2 class="h">Avancement de la saisie</h2>
              <kb-progress [pourcent]="avancement()" />
              <p class="k" style="margin:8px 0 0">{{ remplies() }} notes sur {{ attendues() }} saisies</p>
            </section>
            <section class="card">
              <h2 class="h">Rappel</h2>
              <p class="k" style="margin:0">Une fois la saisie validée, la titulaire vérifie les notes puis la direction valide les bulletins. À l'étape « Validé », les notes sont verrouillées.</p>
              <p style="margin:12px 0 0"><a class="btn sm" [routerLink]="['/', g.cycle, 'bulletins', g.classeId]" [queryParams]="{ periode: g.periode.id }">Circuit des bulletins</a></p>
            </section>
          </div>
        </div>
      </div>
    } @else if (erreur()) { <div class="page"><kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau></div> }
  `,
})
export class SaisieNotes {
  readonly classeId = input.required<string>();
  readonly matiereId = input.required<string>();
  readonly periode = input<string>();
  private readonly api = inject(NotesApi);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);

  readonly g = signal<GrilleNotesDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly enCours = signal(false);
  readonly saisie = signal<Saisie>({});
  readonly appreciations = signal<Record<string, string>>({});
  readonly modifiee = signal(false);
  readonly nb = (v: number) => formaterNombre(v, 2);
  readonly statut = computed(() => STATUTS[this.g()?.statut ?? 'brouillon']);
  readonly attendues = computed(() => (this.g()?.lignes.length ?? 0) * (this.g()?.evaluations.length ?? 0));
  readonly remplies = computed(() => Object.values(this.saisie()).filter((s) => s.absent || s.valeur !== '').length);
  readonly avancement = computed(() => (this.attendues() ? Math.round((this.remplies() / this.attendues()) * 100) : 0));

  constructor() {
    effect(() => {
      const c = this.classeId();
      const m = this.matiereId();
      const p = this.periode();
      untracked(() =>
        this.api.grille(c, m, p).subscribe({
          next: (g) => this.afficher(g),
          error: (e) => this.erreur.set(messageErreur(e)),
        }),
      );
    });
  }

  cle(evalId: string, eleveId: string): string {
    return `${evalId}|${eleveId}`;
  }
  private afficher(g: GrilleNotesDto): void {
    const s: Saisie = {};
    const a: Record<string, string> = {};
    for (const l of g.lignes) {
      a[l.eleveId] = l.appreciation;
      for (const e of g.evaluations) {
        const n = l.notes[e.id];
        s[this.cle(e.id, l.eleveId)] = { valeur: n?.valeur === null || n?.valeur === undefined ? '' : String(n.valeur).replace('.', ','), absent: !!n?.absent };
      }
    }
    this.g.set(g);
    this.saisie.set(s);
    this.appreciations.set(a);
    this.modifiee.set(false);
  }
  modifier(evalId: string, eleveId: string, brut: string): void {
    const t = brut.trim();
    const absent = /^abs/i.test(t);
    this.saisie.update((s) => ({ ...s, [this.cle(evalId, eleveId)]: { valeur: absent ? '' : t, absent } }));
    this.modifiee.set(true);
  }
  appreciation(eleveId: string, v: string): void {
    this.appreciations.update((a) => ({ ...a, [eleveId]: v }));
    this.modifiee.set(true);
  }
  private nombre(v: string): number | null {
    if (v === '') return null;
    const n = Number(v.replace(',', '.'));
    return Number.isFinite(n) ? n : NaN;
  }
  invalide(evalId: string, eleveId: string, bareme: number): boolean {
    const s = this.saisie()[this.cle(evalId, eleveId)];
    if (!s || s.absent || s.valeur === '') return false;
    const n = this.nombre(s.valeur);
    return n === null || Number.isNaN(n) || n < 0 || n > bareme;
  }
  changerMatiere(id: string): void {
    const g = this.g()!;
    void this.router.navigate(['/', g.cycle, 'notes', g.classeId, id], { queryParams: { periode: g.periode.id } });
  }
  enregistrer(valider: boolean): void {
    const g = this.g()!;
    for (const l of g.lignes) for (const e of g.evaluations) if (this.invalide(e.id, l.eleveId, e.bareme)) return void this.erreur.set(`Note invalide pour ${l.nom} (${e.libelle}) : valeur entre 0 et ${e.bareme} attendue.`);
    this.erreur.set(null);
    const notes = g.lignes.flatMap((l) =>
      g.evaluations.map((e) => {
        const s = this.saisie()[this.cle(e.id, l.eleveId)];
        return { evaluationId: e.id, eleveId: l.eleveId, valeur: s.absent ? null : this.nombre(s.valeur), absent: s.absent };
      }),
    );
    this.enCours.set(true);
    this.api.enregistrer({ classeId: g.classeId, matiereId: g.matiereId, periodeId: g.periode.id, notes, appreciations: this.appreciations(), valider }).subscribe({
      next: (r) => {
        this.enCours.set(false);
        this.afficher(r);
        this.toasts.succes(valider ? 'Saisie validée' : 'Brouillon enregistré');
      },
      error: (e) => {
        this.enCours.set(false);
        this.erreur.set(messageErreur(e));
      },
    });
  }
}
