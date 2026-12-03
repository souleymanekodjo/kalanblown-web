import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Modale } from '@shared/ui/modale';
import { Bandeau } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { ParametresApi } from '../../data-access/api/parametres-api';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { LigneMatiereParamDto, MatieresParamDto } from '../../util-modeles/dto';

/** Matières et coefficients par niveau : base des moyennes, des rangs et des bulletins (SFD § 5.15, § 8). */
@Component({
  selector: 'kb-param-matieres',
  imports: [FormsModule, Modale, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .niv { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 14px; }
    .niv button { padding: 6px 12px; border-radius: 999px; border: 1px solid var(--kb-bord-fort); background: var(--kb-surface); color: var(--kb-texte-2); font: inherit; font-size: 13px; cursor: pointer; }
    .niv button[aria-pressed='true'] { background: var(--kb-primaire); border-color: var(--kb-primaire); color: var(--kb-blanc); }
    .coef { display: inline-flex; align-items: center; gap: 8px; } .coef button { width: 26px; height: 26px; border-radius: 8px; border: 1px solid var(--kb-bord-fort); background: var(--kb-surface); color: var(--kb-texte); cursor: pointer; }
    .coef button:disabled { opacity: .4; cursor: not-allowed; }
    .ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; }
    .heures { width: 64px; text-align: right; }
  `,
  template: `
    @if (d(); as d) {
      <section class="card">
        <div class="cluster" style="justify-content:space-between;margin-bottom:8px">
          <h2 class="h" style="margin:0">Matières et coefficients</h2>
          @if (peutModifier()) { <button type="button" class="btn p" (click)="ouvrirAjout()">Ajouter une matière</button> }
        </div>
        <div class="niv" role="group" aria-label="Niveau">
          @for (n of d.niveaux; track n.id) { <button type="button" [attr.aria-pressed]="n.id === d.niveauId" (click)="choisir(n.id)">{{ n.libelle }}</button> }
        </div>
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        <p class="k">Total des coefficients : <strong>{{ d.totalCoefficients }}</strong></p>
        <table class="tbl">
          <thead><tr><th>Matière</th><th>Coefficient</th><th class="num">Heures / semaine</th><th>Enseignant</th><th class="num">Note sur</th><th>Composition trimestrielle</th><th></th></tr></thead>
          <tbody>
            @for (l of d.lignes; track l.id) {
              <tr>
                <td><strong>{{ l.nom }}</strong></td>
                <td><span class="coef"><button type="button" [disabled]="!peutModifier() || l.coefficient <= 1" [attr.aria-label]="'Diminuer le coefficient de ' + l.nom" (click)="coef(l, -1)">−</button><strong>{{ l.coefficient }}</strong><button type="button" [disabled]="!peutModifier() || l.coefficient >= 10" [attr.aria-label]="'Augmenter le coefficient de ' + l.nom" (click)="coef(l, 1)">+</button></span></td>
                <td class="num"><input class="inp heures" type="number" min="0" max="20" step="0.5" [attr.aria-label]="'Heures de ' + l.nom" [disabled]="!peutModifier()" [value]="l.heures" (change)="heures(l, $any($event.target).value)" /></td>
                <td>{{ l.enseignant }}</td>
                <td class="num">{{ l.noteSur }}</td>
                <td><label><input type="checkbox" [checked]="l.compteComposition" [disabled]="!peutModifier()" (change)="composition(l, $any($event.target).checked)" /> {{ l.compteComposition ? 'Oui' : 'Non' }}</label></td>
                <td class="num">@if (peutModifier()) { <button type="button" class="btn sm" (click)="retirer(l)">Retirer</button> }</td>
              </tr>
            }
          </tbody>
        </table>
        <p class="k">Coefficients de l'établissement, modifiables. Alignez-les sur les programmes officiels du ministère de l'Éducation nationale avant la clôture du 1er trimestre. Une modification s'applique aux prochains calculs de moyenne.</p>
      </section>
      @if (ajout()) {
        <kb-modale titre="Ajouter une matière" (fermer)="ajout.set(false)">
          <label class="ch">Matière existante
            <select class="inp" [ngModel]="choix()" (ngModelChange)="choix.set($event)">
              <option value="">— Nouvelle matière —</option>
              @for (m of disponibles(); track m.id) { <option [value]="m.id">{{ m.nom }}</option> }
            </select>
          </label>
          @if (!choix()) { <label class="ch">Nom de la nouvelle matière<input class="inp" [ngModel]="nom()" (ngModelChange)="nom.set($event)" /></label> }
          <label class="ch">Coefficient<input class="inp" type="number" min="1" max="10" [ngModel]="coefAjout()" (ngModelChange)="coefAjout.set(+$event)" /></label>
          @if (erreurModale()) { <kb-bandeau ton="danger">{{ erreurModale() }}</kb-bandeau> }
          <div kbPied><button type="button" class="btn" (click)="ajout.set(false)">Annuler</button><button type="button" class="btn p" (click)="ajouter()">Ajouter</button></div>
        </kb-modale>
      }
    }
  `,
})
export class ParamMatieres {
  private readonly api = inject(ParametresApi);
  private readonly toasts = inject(Toasts);
  private readonly utilisateur = inject(Utilisateur);
  readonly d = signal<MatieresParamDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly erreurModale = signal<string | null>(null);
  readonly ajout = signal(false);
  readonly choix = signal('');
  readonly nom = signal('');
  readonly coefAjout = signal(1);
  readonly peutModifier = computed(() => this.utilisateur.peut('parametres', 'gerer'));
  readonly disponibles = computed(() => {
    const d = this.d();
    return d ? d.catalogue.filter((m) => !d.lignes.some((l) => l.matiereId === m.id)) : [];
  });

  constructor() {
    this.api.matieres().subscribe((d) => this.d.set(d));
  }
  choisir(id: string): void {
    this.erreur.set(null);
    this.api.matieres(id).subscribe((d) => this.d.set(d));
  }
  private appliquer(obs: ReturnType<ParametresApi['majMatiere']>, message?: string): void {
    this.erreur.set(null);
    obs.subscribe({
      next: (d) => {
        this.d.set(d);
        if (message) this.toasts.succes(message);
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
  coef(l: LigneMatiereParamDto, delta: number): void {
    this.appliquer(this.api.majMatiere(l.id, { coefficient: l.coefficient + delta }));
  }
  heures(l: LigneMatiereParamDto, v: string): void {
    this.appliquer(this.api.majMatiere(l.id, { heures: Number(v) }));
  }
  composition(l: LigneMatiereParamDto, v: boolean): void {
    this.appliquer(this.api.majMatiere(l.id, { compteComposition: v }));
  }
  retirer(l: LigneMatiereParamDto): void {
    this.appliquer(this.api.retirerMatiere(l.id), `${l.nom} retirée du niveau`);
  }
  ouvrirAjout(): void {
    this.choix.set('');
    this.nom.set('');
    this.coefAjout.set(1);
    this.erreurModale.set(null);
    this.ajout.set(true);
  }
  ajouter(): void {
    const d = this.d()!;
    this.api.ajouterMatiere({ niveauId: d.niveauId, matiereId: this.choix() || undefined, nom: this.nom(), coefficient: this.coefAjout() }).subscribe({
      next: (r) => {
        this.d.set(r);
        this.ajout.set(false);
        this.toasts.succes('Matière ajoutée');
      },
      error: (e) => this.erreurModale.set(messageErreur(e)),
    });
  }
}
