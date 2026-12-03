/** Cycles du système malien (SFD § 3.2). */
export type CycleCode = 'creche' | 'maternelle' | 'primaire' | 'college' | 'lycee';
export type EspaceCode = 'global' | CycleCode;
export type ModeEvaluation = 'journal' | 'domaines' | 'notes';

export interface CycleInfo {
  code: CycleCode;
  libelle: string;
  libelleOfficiel: string;
  evaluation: ModeEvaluation;
  examen?: 'DEF' | 'Bac';
  /** Libellé des élèves dans le menu (EF-NAV-03). */
  libelleEleves: string;
  /** Libellé des classes dans le menu (EF-NAV-03). */
  libelleClasses: string;
  prefixeMatricule: string;
  /** Appel par demi-journée ou par cours (EF-PRE-04). */
  frequenceAppel: 'demi-journee' | 'cours';
}

export const CYCLES: readonly CycleInfo[] = [
  {
    code: 'creche',
    libelle: 'Crèche',
    libelleOfficiel: 'Crèche',
    evaluation: 'journal',
    libelleEleves: 'Enfants',
    libelleClasses: 'Groupes',
    prefixeMatricule: 'CR',
    frequenceAppel: 'demi-journee',
  },
  {
    code: 'maternelle',
    libelle: 'Maternelle',
    libelleOfficiel: 'Éducation préscolaire',
    evaluation: 'domaines',
    libelleEleves: 'Élèves',
    libelleClasses: 'Classes',
    prefixeMatricule: 'MA',
    frequenceAppel: 'demi-journee',
  },
  {
    code: 'primaire',
    libelle: 'Primaire',
    libelleOfficiel: "1er cycle de l'enseignement fondamental",
    evaluation: 'notes',
    libelleEleves: 'Élèves',
    libelleClasses: 'Classes',
    prefixeMatricule: 'LB',
    frequenceAppel: 'demi-journee',
  },
  {
    code: 'college',
    libelle: 'Collège',
    libelleOfficiel: "2nd cycle de l'enseignement fondamental",
    evaluation: 'notes',
    examen: 'DEF',
    libelleEleves: 'Élèves',
    libelleClasses: 'Classes',
    prefixeMatricule: 'LB',
    frequenceAppel: 'cours',
  },
  {
    code: 'lycee',
    libelle: 'Lycée',
    libelleOfficiel: 'Enseignement secondaire général',
    evaluation: 'notes',
    examen: 'Bac',
    libelleEleves: 'Élèves',
    libelleClasses: 'Classes',
    prefixeMatricule: 'LB',
    frequenceAppel: 'cours',
  },
];

export const CYCLE_CODES: readonly CycleCode[] = CYCLES.map((c) => c.code);

export function infoCycle(code: CycleCode): CycleInfo {
  return CYCLES.find((c) => c.code === code)!;
}

export function libelleCycle(code: CycleCode | string): string {
  return CYCLES.find((c) => c.code === code)?.libelle ?? code;
}

export function libelleEspace(espace: EspaceCode): string {
  return espace === 'global' ? 'Vue globale' : libelleCycle(espace);
}

export function estCycle(v: string | null | undefined): v is CycleCode {
  return !!v && (CYCLE_CODES as readonly string[]).includes(v);
}

export function estEspace(v: string | null | undefined): v is EspaceCode {
  return v === 'global' || estCycle(v);
}

/** Classe CSS de couleur du cycle (définie dans shared/styles/_base.scss). */
export function classeCycle(code: CycleCode | 'global' | string): string {
  return `cy-${code}`;
}

export const SERIES_LYCEE = [
  { code: 'TSE', libelle: 'Sciences exactes' },
  { code: 'TSExp', libelle: 'Sciences expérimentales' },
  { code: 'TSEco', libelle: 'Sciences économiques' },
  { code: 'TSS', libelle: 'Sciences sociales' },
  { code: 'TLL', libelle: 'Langues et littérature' },
  { code: 'TAL', libelle: 'Arts et lettres' },
] as const;
export type SerieCode = (typeof SERIES_LYCEE)[number]['code'];
