import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icone } from './icone';

export type TonUi = 'danger' | 'alerte' | 'succes' | 'info' | 'primaire' | 'neutre';

/** Pastille de statut : point + libellé (classes .st .t-<ton> de la charte). */
@Component({
  selector: 'kb-statut',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="st" [class]="'t-' + ton()"><i></i>{{ libelle() }}</span>`,
})
export class Statut {
  readonly libelle = input.required<string>();
  readonly ton = input<TonUi>('neutre');
}

/** Pastille de cycle colorée. */
@Component({
  selector: 'kb-cycle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="cy" [class]="'cy-' + code()">{{ libelle() }}</span>`,
})
export class CyclePastille {
  readonly code = input.required<string>();
  readonly libelle = input.required<string>();
}

/** Barre de progression avec valeur. */
@Component({
  selector: 'kb-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="prog" [style.--cy]="couleur()">
    <span class="t" role="img" [attr.aria-label]="etiquette()"><i [style.width.%]="pct()"></i></span>
    @if (valeur()) {
      <span>{{ etiquette() }}</span>
    }
  </span>`,
})
export class Progress {
  readonly pourcent = input.required<number>();
  readonly couleur = input<string | null>(null);
  readonly valeur = input(true);
  protected readonly pct = computed(() => Math.max(0, Math.min(100, this.pourcent())));
  protected readonly etiquette = computed(() => `${Math.round(this.pourcent())} %`);
}

/** Carte indicateur (KPI) des tableaux de bord. */
@Component({
  selector: 'kb-kpi',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="kpi">
    <div class="between">
      <span class="k" style="font-size:13px">{{ titre() }}</span>
      @if (icone()) {
        <span class="kpi-i"><kb-icone [nom]="icone()!" [taille]="16" /></span>
      }
    </div>
    <div class="v">{{ valeur() }}</div>
    <div class="d" [class]="'txt-' + ton()">{{ detail() }}</div>
  </div>`,
})
export class Kpi {
  readonly titre = input.required<string>();
  readonly valeur = input.required<string | number>();
  readonly detail = input('');
  readonly icone = input<string | null>(null);
  readonly ton = input<'neutre' | 'succes' | 'alerte' | 'danger'>('neutre');
}

/** Avatar à initiales. */
@Component({
  selector: 'kb-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="av" aria-hidden="true" [style.width.px]="taille()" [style.height.px]="taille()" [style.font-size.px]="taille() * 0.35">{{ initiales() }}</span>`,
})
export class Avatar {
  readonly initiales = input.required<string>();
  readonly taille = input(34);
}

/** Bandeau d'information (alerte, info, succès). */
@Component({
  selector: 'kb-bandeau',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="alerte-box" [class]="ton() === 'alerte' ? '' : ton()" [attr.role]="ton() === 'danger' ? 'alert' : 'status'">
    <kb-icone [nom]="ton() === 'succes' ? 'valider' : ton() === 'info' ? 'info' : 'incidents'" [taille]="18" />
    <div><ng-content /></div>
  </div>`,
})
export class Bandeau {
  readonly ton = input<'alerte' | 'danger' | 'info' | 'succes'>('alerte');
}

/** En-tête de page : titre, sous-titre et zone d'actions. */
@Component({
  selector: 'kb-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="ph">
    <div>
      <h1>{{ titre() }}</h1>
      @if (sousTitre()) {
        <div class="ph-s">{{ sousTitre() }}</div>
      }
    </div>
    <div class="cluster"><ng-content /></div>
  </div>`,
})
export class PageHeader {
  readonly titre = input.required<string>();
  readonly sousTitre = input('');
}

/** État vide explicite avec action proposée (EF-TAB-08). */
@Component({
  selector: 'kb-etat-vide',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div style="text-align:center;padding:48px 16px;color:var(--kb-texte-3)">
    <kb-icone [nom]="icone()" [taille]="32" />
    <p style="margin:12px 0 4px;color:var(--kb-texte);font-weight:600;font-size:15px">{{ titre() }}</p>
    @if (texte()) {
      <p style="margin:0 0 14px">{{ texte() }}</p>
    }
    <ng-content />
  </div>`,
})
export class EtatVide {
  readonly titre = input.required<string>();
  readonly texte = input('');
  readonly icone = input('info');
}
