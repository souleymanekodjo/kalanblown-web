import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Bandeau } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { ParametresApi } from '../../data-access/api/parametres-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { ReglesParamDto } from '../../util-modeles/dto';

type Groupe = keyof ReglesParamDto;
interface Champ {
  groupe: Groupe;
  cle: string;
  libelle: string;
  aide?: string;
  type: 'nombre' | 'heure' | 'liste' | 'oui-non';
  unite?: string;
  pas?: number;
}
interface Section {
  titre: string;
  intro: string;
  champs: Champ[];
}

const SECTIONS: Section[] = [
  {
    titre: 'Frais de scolarité et relances',
    intro: 'Règles d’échéancier, d’impayé et de paiement mobile (SFD § 8.7).',
    champs: [
      { groupe: 'finances', cle: 'joursImpaye', libelle: 'Délai avant impayé', unite: 'jours', type: 'nombre', aide: 'Une échéance est « impayée » après ce délai (défaut 15).' },
      { groupe: 'finances', cle: 'remiseFratrieTaux', libelle: 'Remise fratrie', unite: '%', type: 'nombre', aide: 'Appliquée aux frais de scolarité à partir du 2e enfant.' },
      { groupe: 'finances', cle: 'paiementPartiel', libelle: 'Paiement partiel accepté', type: 'oui-non' },
      { groupe: 'finances', cle: 'expirationMobileMinutes', libelle: 'Expiration d’une demande Mobile Money', unite: 'minutes', type: 'nombre' },
      { groupe: 'finances', cle: 'relances', libelle: 'Jours de relance', type: 'liste', aide: 'Par rapport à l’échéance, séparés par des virgules (ex. -3, 7, 15).' },
    ],
  },
  {
    titre: 'Présences',
    intro: 'Délais d’appel, de relance et seuil d’alerte.',
    champs: [
      { groupe: 'presences', cle: 'delaiAppelMinutes', libelle: 'Délai de l’appel', unite: 'minutes', type: 'nombre' },
      { groupe: 'presences', cle: 'delaiRelanceHeures', libelle: 'Relance des justificatifs', unite: 'heures', type: 'nombre' },
      { groupe: 'presences', cle: 'seuilAbsences', libelle: 'Seuil d’absences avant alerte', unite: 'absences', type: 'nombre' },
      { groupe: 'presences', cle: 'heureAlerteCreche', libelle: 'Alerte arrivée non enregistrée (crèche)', type: 'heure' },
    ],
  },
  {
    titre: 'Admissions, classes et documents',
    intro: 'Délais de dossiers et seuils de remplissage.',
    champs: [
      { groupe: 'admissions', cle: 'delaiAbandonJours', libelle: 'Abandon d’un dossier sans suite', unite: 'jours', type: 'nombre' },
      { groupe: 'classes', cle: 'seuilPresqueComplet', libelle: 'Classe « presque complète » à', unite: '%', type: 'nombre' },
      { groupe: 'documents', cle: 'alerteExpirationJours', libelle: 'Alerte avant expiration d’un document', unite: 'jours', type: 'nombre' },
    ],
  },
  {
    titre: 'Communication et sécurité',
    intro: 'Repli SMS, plage de non-envoi et session.',
    champs: [
      { groupe: 'communication', cle: 'replisSmsHeures', libelle: 'Repli par SMS si message non lu', unite: 'heures', type: 'nombre' },
      { groupe: 'communication', cle: 'nonEnvoiDebut', libelle: 'Non-envoi à partir de', type: 'heure' },
      { groupe: 'communication', cle: 'nonEnvoiFin', libelle: 'Non-envoi jusqu’à', type: 'heure' },
      { groupe: 'session', cle: 'inactiviteMinutes', libelle: 'Déconnexion après inactivité', unite: 'minutes', type: 'nombre' },
    ],
  },
];

/** Règles de gestion paramétrables : frais, relances, présences, admissions, communication (SFD Annexe A). */
@Component({
  selector: 'kb-param-regles',
  imports: [FormsModule, RouterLink, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .g { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; }
    .ch .inp { font-weight: 400; width: 100%; box-sizing: border-box; }
    .ch .k { font-weight: 400; }
    .ligne { display: flex; align-items: center; gap: 8px; }
    section.card { margin-bottom: 16px; }
    @media (max-width: 800px) { .g { grid-template-columns: 1fr; } }
  `,
  template: `
    @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
    @if (r()) {
      @for (s of sections; track s.titre) {
        <section class="card">
          <h2 class="h">{{ s.titre }}</h2>
          <p class="k">{{ s.intro }}</p>
          @if (s.titre.startsWith('Frais')) {
            <p class="k">Les montants se règlent dans la <a [routerLink]="['/', espace(), 'finances', 'frais']">grille des frais</a>.</p>
          }
          <div class="g">
            @for (c of s.champs; track c.groupe + c.cle) {
              <label class="ch">{{ c.libelle }}
                @switch (c.type) {
                  @case ('oui-non') {
                    <span class="ligne"><input type="checkbox" [disabled]="!peutModifier()" [ngModel]="bool(c)" (ngModelChange)="maj(c, $event)" [name]="c.cle" /> {{ bool(c) ? 'Oui' : 'Non' }}</span>
                  }
                  @case ('liste') {
                    <input class="inp" [name]="c.cle" [disabled]="!peutModifier()" [ngModel]="liste(c)" (ngModelChange)="majListe(c, $event)" />
                  }
                  @case ('heure') {
                    <input class="inp" type="time" [name]="c.cle" [disabled]="!peutModifier()" [ngModel]="texte(c)" (ngModelChange)="maj(c, $event)" />
                  }
                  @default {
                    <span class="ligne"><input class="inp" type="number" [name]="c.cle" [disabled]="!peutModifier()" [ngModel]="texte(c)" (ngModelChange)="majNombre(c, $event)" />@if (c.unite) { <span class="k">{{ c.unite }}</span> }</span>
                  }
                }
                @if (c.aide) { <span class="k">{{ c.aide }}</span> }
              </label>
            }
          </div>
        </section>
      }
      @if (peutModifier()) { <p><button type="button" class="btn p" (click)="enregistrer()">Enregistrer les règles</button></p> }
      @else { <kb-bandeau ton="info">Seule la direction modifie les règles de gestion.</kb-bandeau> }
    }
  `,
})
export class ParamRegles {
  private readonly api = inject(ParametresApi);
  private readonly toasts = inject(Toasts);
  private readonly utilisateur = inject(Utilisateur);
  readonly espace = espaceDeRoute();
  readonly sections = SECTIONS;
  readonly r = signal<ReglesParamDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly peutModifier = computed(() => this.utilisateur.peut('parametres', 'gerer'));

  constructor() {
    this.api.regles().subscribe({ next: (r) => this.r.set(r), error: (e) => this.erreur.set(messageErreur(e)) });
  }

  private valeur(c: Champ): unknown {
    return (this.r()?.[c.groupe] as unknown as Record<string, unknown>)?.[c.cle];
  }
  texte(c: Champ): string {
    return String(this.valeur(c) ?? '');
  }
  bool(c: Champ): boolean {
    return !!this.valeur(c);
  }
  liste(c: Champ): string {
    const v = this.valeur(c);
    return Array.isArray(v) ? v.join(', ') : '';
  }
  maj(c: Champ, v: unknown): void {
    this.r.update((r) => (r ? { ...r, [c.groupe]: { ...r[c.groupe], [c.cle]: v } } : r));
  }
  majNombre(c: Champ, v: string | number): void {
    this.maj(c, v === '' ? NaN : Number(v));
  }
  majListe(c: Champ, v: string): void {
    this.maj(c, v.split(',').map((x) => x.trim()).filter((x) => x !== '').map(Number));
  }

  enregistrer(): void {
    const r = this.r();
    if (!r) return;
    this.erreur.set(null);
    this.api.majRegles(r).subscribe({
      next: (n) => {
        this.r.set(n);
        this.toasts.succes('Règles de gestion enregistrées');
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
}
