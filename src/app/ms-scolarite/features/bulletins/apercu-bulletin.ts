import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { imprimer } from '@shared/export/export';
import { Bandeau, PageHeader, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate, formaterDateLongue, formaterNombre } from '@shared/utils/format';
import { BulletinsApi } from '../../data-access/api/bulletins-api';
import { BulletinDto } from '../../util-modeles/dto';
import { ETAPES_BULLETIN, MENTIONS } from '../../util-modeles/libelles';
import { Mention } from '../../util-modeles/modeles';

const MENTIONS_CHOIX: Mention[] = ['tableau_honneur', 'encouragements', 'felicitations', 'avertissement', 'blame'];

/** Aperçu du bulletin au format A4, imprimable, avec appréciation et décision du conseil (SFD § 5.9.4). */
@Component({
  selector: 'kb-apercu-bulletin',
  imports: [PageHeader, Statut, Bandeau, RouterLink, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .grille { display: grid; grid-template-columns: minmax(0, 820px) 320px; gap: 24px; align-items: start; justify-content: center; }
    @media (max-width: 1250px) { .grille { grid-template-columns: 1fr; } }
    .a4 { background: var(--kb-blanc); color: var(--kb-texte); border: 1px solid var(--kb-bord); box-shadow: var(--kb-ombre); padding: 36px 40px; font-size: 12.5px; line-height: 1.45; }
    .a4 h2 { text-align: center; font-size: 15px; letter-spacing: .04em; margin: 14px 0; }
    .entete { display: grid; grid-template-columns: 1fr auto 1fr; gap: 16px; font-size: 11px; text-align: center; }
    .logo { width: 56px; height: 56px; border: 1px solid var(--kb-bord-fort); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700; color: var(--kb-primaire); margin: 0 auto 4px; }
    .a4 table { width: 100%; border-collapse: collapse; margin: 10px 0; }
    .a4 th, .a4 td { border: 1px solid var(--kb-bord-fort); padding: 5px 7px; text-align: left; }
    .a4 th { background: var(--kb-surface-2); font-size: 11.5px; }
    .a4 td.n, .a4 th.n { text-align: right; font-variant-numeric: tabular-nums; }
    .bloc { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 10px 0; } .bloc div { border: 1px solid var(--kb-bord-fort); padding: 8px; text-align: center; } .bloc b { display: block; font-size: 15px; }
    .sign { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; text-align: center; margin-top: 18px; min-height: 80px; }
    .mentions { display: flex; gap: 14px; flex-wrap: wrap; margin: 6px 0; } .case { display: inline-block; width: 12px; height: 12px; border: 1px solid var(--kb-texte); margin-right: 5px; vertical-align: -1px; } .case.x { background: var(--kb-texte); }
    .ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; } textarea.inp { min-height: 90px; }
    .cir { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; font-size: 13.5px; }
    @media print { .a4 { border: 0; box-shadow: none; padding: 0; } }
  `,
  template: `
    @if (b(); as b) {
      <kb-page-header [titre]="'Bulletin d\\'' + b.eleve.prenom + ' ' + b.eleve.nom" [sousTitre]="b.classe.nom + ' · ' + b.periode.libelle">
        <kb-statut [libelle]="etape().libelle" [ton]="etape().ton" />
        <a class="btn" [routerLink]="['/', b.classe.cycle, 'bulletins', b.classe.id]" [queryParams]="{ periode: b.periode.id }">Retour à la classe</a>
        <button type="button" class="btn p" (click)="imprimer()">Imprimer / PDF</button>
      </kb-page-header>
      <div class="page">
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        @if (b.matieresBloquees.length) { <kb-bandeau>Moyenne non calculée : composition manquante en {{ b.matieresBloquees.join(', ') }}.</kb-bandeau> }
        <div class="grille">
          <article class="a4 zone-impression" [attr.aria-label]="'Bulletin de notes de ' + b.eleve.prenom + ' ' + b.eleve.nom">
            <div class="entete">
              <div><strong>MINISTÈRE DE L'ÉDUCATION NATIONALE</strong><br />{{ b.etablissement.ae }}<br />{{ b.etablissement.cap }}<br /><strong>{{ b.etablissement.nom }}</strong><br />{{ b.etablissement.quartier }} · {{ b.etablissement.commune }}</div>
              <div class="logo" aria-hidden="true">K</div>
              <div><strong>RÉPUBLIQUE DU MALI</strong><br />Un Peuple – Un But – Une Foi</div>
            </div>
            <h2>BULLETIN DE NOTES · {{ b.periode.libelle.toUpperCase() }}<br /><span style="font-weight:400;font-size:12px">Année scolaire {{ b.anneeLibelle }}</span></h2>
            <table>
              <tbody>
                <tr><td>Nom et prénom : <strong>{{ b.eleve.nom.toUpperCase() }} {{ b.eleve.prenom }}</strong></td><td>Matricule : <strong>{{ b.eleve.matricule }}</strong></td></tr>
                <tr><td>Né(e) le : <strong>{{ date(b.eleve.dateNaissance) }}</strong> à <strong>{{ b.eleve.lieuNaissance }}</strong></td><td>Classe : <strong>{{ b.classe.nom }}</strong> · Effectif : <strong>{{ b.classe.effectif }}</strong></td></tr>
                <tr><td>Titulaire : <strong>{{ b.classe.titulaire }}</strong></td><td>Redoublant(e) : <strong>{{ b.eleve.redoublant ? 'Oui' : 'Non' }}</strong></td></tr>
              </tbody>
            </table>
            <table>
              <thead><tr><th>Matières</th><th class="n">Coef.</th><th class="n">Moy. de classe</th><th class="n">Compo­sition</th><th class="n">Moy. / 20</th><th class="n">Moy. × coef.</th><th>Appréciations</th></tr></thead>
              <tbody>
                @for (l of b.lignes; track l.matiere) {
                  <tr>
                    <td>{{ l.matiere }}</td><td class="n">{{ l.coefficient }}</td><td class="n">{{ nb(l.moyenneClasseEleve) }}</td><td class="n">{{ nb(l.composition) }}</td>
                    <td class="n"><strong>{{ nb(l.moyenne) }}</strong></td><td class="n">{{ nb(l.points) }}</td><td>{{ l.appreciation }}</td>
                  </tr>
                }
                <tr><th>TOTAL</th><th class="n">{{ b.totalCoefficients }}</th><th colspan="3"></th><th class="n">{{ nb(b.totalPoints) }}</th><th></th></tr>
              </tbody>
            </table>
            <div class="bloc">
              <div><b>{{ b.moyenne === null ? '—' : nb(b.moyenne) }} / 20</b>Moyenne trimestrielle</div>
              <div><b>{{ b.rang }} / {{ b.classe.effectif }}</b>Rang</div>
              <div><b>{{ nb(b.moyenneClasse) }}</b>Moyenne de la classe</div>
              <div><b>{{ nb(b.plusForte) }} · {{ nb(b.plusFaible) }}</b>Plus forte · plus faible</div>
            </div>
            <p><strong>Assiduité</strong><br />Absences justifiées : {{ b.assiduite.justifiees }} jour(s) · non justifiées : {{ b.assiduite.nonJustifiees }}<br />Retards : {{ b.assiduite.retards }}</p>
            <p><strong>Décision du conseil de classe</strong> @if (b.dateConseil) { ({{ date(b.dateConseil) }}) }</p>
            <div class="mentions">
              @for (m of mentions; track m) { <span><i class="case" [class.x]="b.mentionConseil === m"></i>{{ libelleMention(m) }}</span> }
            </div>
            <p><strong>Appréciation du maître :</strong> {{ b.appreciationGenerale }}@if (b.appreciationConseil) { <br /><strong>Conseil :</strong> {{ b.appreciationConseil }} }</p>
            <div class="sign"><div>Le maître<br /><strong>{{ b.classe.titulaire }}</strong></div><div>Le Directeur<br />(cachet et signature)<br /><strong>{{ b.directeur }}</strong></div><div>Le parent d'élève</div></div>
            <p style="text-align:right;margin:10px 0 0">Bamako, le {{ dateLongue(b.dateRemise) }}</p>
            <p style="font-size:11px;margin:6px 0 0">Moyenne d'une matière = (moyenne de classe + 2 × composition) ÷ 3</p>
          </article>

          <aside class="pile">
            <section class="card">
              <h2 class="h">Circuit du bulletin</h2>
              <ul class="cir">
                <li>Étape actuelle : <strong>{{ etape().libelle }}</strong></li>
                <li>Décision du conseil : <strong>{{ b.dateConseil ? date(b.dateConseil) : 'à planifier' }}</strong></li>
                <li>Publication aux familles : <strong>{{ date(b.dateRemise) }}</strong></li>
              </ul>
            </section>
            @if (b.peutModifier) {
              <section class="card">
                <h2 class="h">Appréciation et décision</h2>
                <label class="ch">Appréciation du maître<textarea class="inp" [ngModel]="appreciation()" (ngModelChange)="appreciation.set($event)"></textarea></label>
                <label class="ch">Décision du conseil
                  <select class="inp" [ngModel]="mention()" (ngModelChange)="mention.set($event)">
                    <option value="aucune">Aucune</option>
                    @for (m of mentions; track m) { <option [value]="m">{{ libelleMention(m) }}{{ m === b.mentionProposee ? ' (proposée)' : '' }}</option> }
                  </select>
                </label>
                <label class="ch">Appréciation du conseil (facultatif)<input class="inp" [ngModel]="conseil()" (ngModelChange)="conseil.set($event)" /></label>
                <button type="button" class="btn p" (click)="enregistrer()">Enregistrer</button>
              </section>
            }
          </aside>
        </div>
      </div>
    } @else if (erreur()) { <div class="page"><kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau></div> }
  `,
})
export class ApercuBulletin {
  readonly eleveId = input.required<string>();
  readonly periode = input<string>();
  private readonly api = inject(BulletinsApi);
  private readonly toasts = inject(Toasts);

  readonly b = signal<BulletinDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly appreciation = signal('');
  readonly mention = signal<string>('aucune');
  readonly conseil = signal('');
  readonly mentions = MENTIONS_CHOIX;
  readonly date = formaterDate;
  readonly dateLongue = formaterDateLongue;
  readonly nb = (v: number | null) => (v === null ? '—' : formaterNombre(v, 2));
  readonly libelleMention = (m: string) => MENTIONS[m as Mention].libelle;
  readonly etape = computed(() => ETAPES_BULLETIN[this.b()?.etape ?? 1]);
  readonly imprimer = () => imprimer(true);

  constructor() {
    effect(() => {
      const id = this.eleveId();
      const p = this.periode();
      untracked(() => this.api.eleve(id, p).subscribe({ next: (b) => this.afficher(b), error: (e) => this.erreur.set(messageErreur(e)) }));
    });
  }
  private afficher(b: BulletinDto): void {
    this.b.set(b);
    this.appreciation.set(b.appreciationGenerale);
    this.mention.set(b.mentionConseil);
    this.conseil.set(b.appreciationConseil);
  }
  enregistrer(): void {
    const b = this.b()!;
    this.api.majEleve(b.eleve.id, { periodeId: b.periode.id, appreciationGenerale: this.appreciation(), mentionConseil: this.mention() as Mention, appreciationConseil: this.conseil() }).subscribe({
      next: (r) => {
        this.afficher(r);
        this.toasts.succes('Bulletin mis à jour');
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
}
