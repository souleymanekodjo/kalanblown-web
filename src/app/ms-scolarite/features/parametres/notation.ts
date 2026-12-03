import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Bandeau, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate, formaterNombre } from '@shared/utils/format';
import { ParametresApi } from '../../data-access/api/parametres-api';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { NotationParamDto, PeriodeParamDto } from '../../util-modeles/dto';
import { FormuleMoyenne } from '../../util-modeles/modeles';

const FORMULES: { code: FormuleMoyenne; libelle: string }[] = [
  { code: 'A', libelle: '(Moyenne de classe + 2 × composition) ÷ 3' },
  { code: 'B', libelle: '(Moyenne de classe + composition) ÷ 2' },
  { code: 'C', libelle: 'Composition seule' },
];
const STATUTS = { en_cours: { libelle: 'En cours', ton: 'succes' }, a_venir: { libelle: 'À venir', ton: 'neutre' }, terminee: { libelle: 'Terminée', ton: 'primaire' } } as const;
const CHAMPS = ['debut', 'fin', 'clotureNotes', 'conseil', 'remiseBulletins'] as const;

/** Périodes et notation : trimestres, formule de moyenne, mentions du conseil de classe (SFD § 5.15, § 8). */
@Component({
  selector: 'kb-param-notation',
  imports: [FormsModule, Statut, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .f { display: flex; flex-direction: column; gap: 10px; } .f label { display: flex; gap: 10px; align-items: center; padding: 10px 12px; border: 1px solid var(--kb-bord-fort); border-radius: 12px; cursor: pointer; }
    .f label.on { border-color: var(--kb-primaire); background: var(--kb-primaire-doux); }
    .dt { width: 132px; padding: 6px 8px; font-size: 13px; } .seuil { width: 80px; text-align: right; }
  `,
  template: `
    @if (d(); as d) {
      <div class="pile">
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        <section class="card">
          <div class="cluster" style="justify-content:space-between"><div><h2 class="h" style="margin:0">Trimestres {{ d.anneeLibelle }}</h2><p class="k" style="margin:4px 0 0">Rentrée le {{ date(d.rentree) }} · fin des cours le {{ date(d.finCours) }}</p></div>
            @if (peutModifier()) { <button type="button" class="btn p" (click)="enregistrer()">Enregistrer</button> }</div>
          <div style="overflow-x:auto"><table class="tbl" style="margin-top:12px">
            <thead><tr><th>Période</th><th>Début</th><th>Fin</th><th>Clôture des notes</th><th>Conseils de classe</th><th>Remise des bulletins</th><th>Statut</th></tr></thead>
            <tbody>
              @for (p of periodes(); track p.id) {
                <tr>
                  <td><strong>{{ p.libelle }}</strong></td>
                  @for (c of champs; track c) {
                    <td><input class="inp dt" type="date" [attr.aria-label]="p.libelle + ' ' + c" [disabled]="!peutModifier()" [value]="p[c]" (change)="date2(p.id, c, $any($event.target).value)" /></td>
                  }
                  <td><kb-statut [libelle]="statuts[p.statut].libelle" [ton]="statuts[p.statut].ton" /></td>
                </tr>
              }
            </tbody>
          </table></div>
        </section>
        <section class="card">
          <h2 class="h">Moyenne d'une matière</h2>
          <div class="f" role="radiogroup" aria-label="Formule de moyenne">
            @for (f of formules; track f.code) {
              <label [class.on]="formule() === f.code"><input type="radio" name="formule" [value]="f.code" [checked]="formule() === f.code" [disabled]="!peutModifier()" (change)="formule.set(f.code)" /> <span><strong>Formule {{ f.code }}</strong> · {{ f.libelle }}</span></label>
            }
          </div>
          <p class="k" style="margin-bottom:0">Exemple : moyenne de classe 12,00 et composition 11,50 → <strong>{{ exemple() }} / 20</strong></p>
          <label style="display:block;margin-top:12px">Décimales <input class="inp seuil" type="number" min="0" max="3" [disabled]="!peutModifier()" [ngModel]="decimales()" (ngModelChange)="decimales.set(+$event)" /></label>
        </section>
        <section class="card">
          <h2 class="h">Distinctions et sanctions du conseil</h2>
          <table class="tbl">
            <thead><tr><th>Mention</th><th>Condition sur la moyenne trimestrielle</th></tr></thead>
            <tbody>
              <tr><td>Félicitations</td><td>{{ seuilTexte('felicitations', '≥') }}</td></tr>
              <tr><td>Tableau d'honneur</td><td>{{ seuilTexte('tableauHonneur', '≥') }}</td></tr>
              <tr><td>Encouragements</td><td>{{ seuilTexte('encouragements', '≥') }}</td></tr>
              <tr><td>Avertissement travail</td><td>{{ seuilTexte('avertissement', '<') }}</td></tr>
              <tr><td>Blâme</td><td>décision du conseil</td></tr>
            </tbody>
          </table>
          @if (peutModifier()) {
            <div class="cluster" style="margin-top:12px">
              @for (m of cles; track m.cle) { <label>{{ m.libelle }} <input class="inp seuil" type="number" step="0.5" min="0" max="20" [ngModel]="mentions()[m.cle]" (ngModelChange)="seuil(m.cle, +$event)" /></label> }
            </div>
          }
        </section>
      </div>
    }
  `,
})
export class ParamNotation {
  private readonly api = inject(ParametresApi);
  private readonly toasts = inject(Toasts);
  private readonly utilisateur = inject(Utilisateur);
  readonly d = signal<NotationParamDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly periodes = signal<PeriodeParamDto[]>([]);
  readonly formule = signal<FormuleMoyenne>('A');
  readonly decimales = signal(2);
  readonly mentions = signal<Record<string, number>>({});
  readonly formules = FORMULES;
  readonly statuts = STATUTS;
  readonly champs = CHAMPS;
  readonly cles = [
    { cle: 'felicitations', libelle: 'Félicitations' },
    { cle: 'tableauHonneur', libelle: "Tableau d'honneur" },
    { cle: 'encouragements', libelle: 'Encouragements' },
    { cle: 'avertissement', libelle: 'Avertissement' },
  ];
  readonly date = formaterDate;
  readonly peutModifier = computed(() => this.utilisateur.peut('parametres', 'gerer'));
  readonly exemple = computed(() => {
    const mc = 12;
    const cp = 11.5;
    const v = this.formule() === 'A' ? (mc + 2 * cp) / 3 : this.formule() === 'B' ? (mc + cp) / 2 : cp;
    return formaterNombre(v, this.decimales());
  });

  constructor() {
    this.api.notation().subscribe((d) => this.afficher(d));
  }
  private afficher(d: NotationParamDto): void {
    this.d.set(d);
    this.periodes.set(d.periodes.map((p) => ({ ...p })));
    this.formule.set(d.notation.formule);
    this.decimales.set(d.notation.decimales);
    this.mentions.set({ ...d.notation.mentions });
  }
  seuilTexte(cle: string, op: string): string {
    const v = this.mentions()[cle];
    return v === undefined ? '' : `${op === '<' ? 'moins de' : formaterNombre(v, 2) + ' ou plus'}${op === '<' ? ' ' + formaterNombre(v, 2) : ''}`;
  }
  seuil(cle: string, v: number): void {
    this.mentions.update((m) => ({ ...m, [cle]: v }));
  }
  date2(id: string, champ: (typeof CHAMPS)[number], v: string): void {
    this.periodes.update((l) => l.map((p) => (p.id === id ? { ...p, [champ]: v } : p)));
  }
  enregistrer(): void {
    this.erreur.set(null);
    const m = this.mentions();
    this.api
      .majNotation({
        notation: { formule: this.formule(), decimales: this.decimales(), mentions: { felicitations: m['felicitations'], tableauHonneur: m['tableauHonneur'], encouragements: m['encouragements'], avertissement: m['avertissement'] } },
        periodes: this.periodes().map((p) => ({ id: p.id, debut: p.debut, fin: p.fin, clotureNotes: p.clotureNotes, conseil: p.conseil, remiseBulletins: p.remiseBulletins })),
      })
      .subscribe({
        next: (d) => {
          this.afficher(d);
          this.toasts.succes('Paramètres enregistrés');
        },
        error: (e) => this.erreur.set(messageErreur(e)),
      });
  }
}
