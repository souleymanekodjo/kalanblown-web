import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Icônes au trait (style des maquettes : stroke 1.8, currentColor). */
const ICONES: Record<string, string> = {
  accueil: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  taches: '<path d="M4 4h16v16H4z"/><path d="m8 12 3 3 5-6"/>',
  eleves: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-3.9 3.1-7 7-7s7 3.1 7 7"/><path d="M16 4.1a4 4 0 0 1 0 7.8"/><path d="M18 14.5c2.4.9 4 3.2 4 6.5"/>',
  classes: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  admissions: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-3.9 3.1-7 7-7s7 3.1 7 7"/><path d="M19 8v6M16 11h6"/>',
  bulletins: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 21.5A2.5 2.5 0 0 1 6.5 19H20v3H6.5"/>',
  incidents: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5v.5"/>',
  finances: '<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M16 15h2"/><path d="M6 6V4h12v2"/>',
  communication: '<path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z"/>',
  calendrier: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M7 13h3M14 13h3M7 17h3"/>',
  equipe: '<circle cx="8" cy="14" r="4"/><path d="m11 11 9-9M17 5l3 3M15 7l2 2"/>',
  rapports: '<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-5M12 16V8M16 16v-3"/>',
  parametres: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  presences: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/><path d="m9 15 2 2 4-4"/>',
  pedagogie: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  journal: '<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 2h6v4H9z"/><path d="M9 12h6M9 16h4"/>',
  developpement: '<path d="M12 22V11"/><path d="M12 11C12 6 8 4 4 4c0 5 3 7 8 7z"/><path d="M12 13c0-4 3-6 8-6 0 4-3 6-8 6z"/>',
  orientation: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  horloge: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  recherche: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  cloche: '<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  aide: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7"/><path d="M12 17h.01"/>',
  'chevron-bas': '<path d="m6 9 6 6 6-6"/>',
  'chevron-haut': '<path d="m18 15-6-6-6 6"/>',
  'chevron-droite': '<path d="m9 6 6 6-6 6"/>',
  'chevron-gauche': '<path d="m15 6-6 6 6 6"/>',
  'haut-bas': '<path d="m8 9 4-4 4 4"/><path d="m8 15 4 4 4-4"/>',
  'tri-haut': '<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/>',
  'tri-bas': '<path d="M12 5v14"/><path d="m18 13-6 6-6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  moins: '<path d="M5 12h14"/>',
  telecharger: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  televerser: '<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/>',
  colonnes: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/>',
  filtre: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  plus_h: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  fermer: '<path d="M6 6l12 12M18 6 6 18"/>',
  valider: '<path d="m5 12 5 5 9-10"/>',
  imprimer: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
  telephone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  piece: '<path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/>',
  fichier: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
  oeil: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  cadenas: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  deconnexion: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  espace: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  utilisateur: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
  envoyer: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
  modifier: '<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  supprimer: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 15h10l1-15"/>',
  rafraichir: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9"/><path d="M10 13h4"/>',
  avancer: '<path d="m13 6 6 6-6 6"/><path d="m5 6 6 6-6 6"/>',
  bouclier: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
  repas: '<path d="M4 3v8a3 3 0 0 0 6 0V3M7 3v18"/><path d="M17 3c-2 2-3 5-3 8h3v10"/>',
  biberon: '<path d="M12 2c3 4 5 7 5 10a5 5 0 0 1-10 0c0-3 2-6 5-10z"/>',
  sieste: '<path d="M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z"/>',
  change: '<path d="M4 12a8 8 0 0 1 14-5l2 2"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5l-2-2"/><path d="M4 20v-5h5"/>',
  humeur: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/>',
  activite: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  soin: '<path d="M12 21s-8-4.5-8-11a5 5 0 0 1 8-4 5 5 0 0 1 8 4c0 6.5-8 11-8 11z"/>',
  observation: '<path d="M4 4h16v12H8l-4 4z"/>',
  arrivee: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>',
  argent: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/>',
  lien: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  salle: '<path d="M3 21h18"/><path d="M5 21V5l7-2 7 2v16"/><path d="M10 21v-5h4v5"/>',
};

interface ElementSvg {
  t: string;
  a: Record<string, string>;
}

const CACHE = new Map<string, ElementSvg[]>();
function analyser(nom: string): ElementSvg[] {
  const enCache = CACHE.get(nom);
  if (enCache) return enCache;
  const src = ICONES[nom] ?? ICONES['info'];
  const res: ElementSvg[] = [];
  for (const m of src.matchAll(/<(\w+)([^>]*)\/>/g)) {
    const a: Record<string, string> = {};
    for (const at of m[2].matchAll(/([\w-]+)="([^"]*)"/g)) a[at[1]] = at[2];
    res.push({ t: m[1], a });
  }
  CACHE.set(nom, res);
  return res;
}

export const NOMS_ICONES = Object.keys(ICONES);

@Component({
  selector: 'kb-icone',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:inline-flex;flex:none', 'aria-hidden': 'true' },
  template: `<svg
    [attr.width]="taille()"
    [attr.height]="taille()"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    [attr.stroke-width]="epaisseur()"
    stroke-linecap="round"
    stroke-linejoin="round"
    focusable="false"
  >
    @for (el of elements(); track $index) {
      @switch (el.t) {
        @case ('path') {
          <path [attr.d]="el.a['d']" />
        }
        @case ('circle') {
          <circle [attr.cx]="el.a['cx']" [attr.cy]="el.a['cy']" [attr.r]="el.a['r']" />
        }
        @case ('rect') {
          <rect [attr.x]="el.a['x']" [attr.y]="el.a['y']" [attr.width]="el.a['width']" [attr.height]="el.a['height']" [attr.rx]="el.a['rx']" />
        }
      }
    }
  </svg>`,
})
export class Icone {
  readonly nom = input.required<string>();
  readonly taille = input(18);
  readonly epaisseur = input(1.8);
  protected readonly elements = computed(() => analyser(this.nom()));
}
