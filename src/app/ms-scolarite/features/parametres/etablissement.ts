import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Bandeau } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { ParametresApi } from '../../data-access/api/parametres-api';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { Etablissement } from '../../util-modeles/modeles';

const CHAMPS: { cle: keyof Etablissement; libelle: string; type?: string }[] = [
  { cle: 'nom', libelle: "Nom de l'établissement" },
  { cle: 'nomCourt', libelle: 'Nom court' },
  { cle: 'numeroAutorisation', libelle: "Numéro d'autorisation" },
  { cle: 'ae', libelle: "Académie d'enseignement" },
  { cle: 'cap', libelle: "Centre d'animation pédagogique" },
  { cle: 'commune', libelle: 'Commune' },
  { cle: 'quartier', libelle: 'Quartier' },
  { cle: 'telephone', libelle: 'Téléphone', type: 'tel' },
  { cle: 'email', libelle: 'E-mail', type: 'email' },
  { cle: 'devise', libelle: 'Devise' },
  { cle: 'expediteurSms', libelle: 'Nom d\'expéditeur SMS' },
  { cle: 'whatsapp', libelle: 'Numéro WhatsApp', type: 'tel' },
];

/** Identité de l'établissement, reprise sur les bulletins et les messages (SFD § 5.15). */
@Component({
  selector: 'kb-param-etablissement',
  imports: [FormsModule, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.g { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; } .ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; } .ch .inp { font-weight: 400; width: 100%; box-sizing: border-box; } @media (max-width: 800px) { .g { grid-template-columns: 1fr; } }`,
  template: `
    <section class="card">
      <h2 class="h">Établissement</h2>
      @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
      <div class="g">
        @for (c of champs; track c.cle) {
          <label class="ch">{{ c.libelle }}<input class="inp" [type]="c.type ?? 'text'" [disabled]="!peutModifier()" [ngModel]="valeur(c.cle)" (ngModelChange)="modifier(c.cle, $event)" /></label>
        }
      </div>
      @if (peutModifier()) { <p style="margin:16px 0 0"><button type="button" class="btn p" (click)="enregistrer()">Enregistrer</button></p> }
    </section>
  `,
})
export class ParamEtablissement {
  private readonly api = inject(ParametresApi);
  private readonly toasts = inject(Toasts);
  private readonly utilisateur = inject(Utilisateur);
  readonly champs = CHAMPS;
  readonly e = signal<Partial<Etablissement>>({});
  readonly erreur = signal<string | null>(null);
  readonly peutModifier = computed(() => this.utilisateur.peut('parametres', 'gerer'));
  constructor() {
    this.api.etablissement().subscribe((e) => this.e.set(e));
  }
  valeur(cle: keyof Etablissement): string {
    return String(this.e()[cle] ?? '');
  }
  modifier(cle: keyof Etablissement, v: string): void {
    this.e.update((e) => ({ ...e, [cle]: v }));
  }
  enregistrer(): void {
    this.erreur.set(null);
    this.api.majEtablissement(this.e()).subscribe({
      next: (e) => {
        this.e.set(e);
        this.toasts.succes('Établissement enregistré');
      },
      error: (err) => this.erreur.set(messageErreur(err)),
    });
  }
}
