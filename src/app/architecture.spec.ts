import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix, relative, resolve, sep } from 'node:path';

/**
 * Test d'architecture : 7 règles sur les imports de src/app (voir doc/PLAN_FRONTEND_ANGULAR_Kalanblown.md § 4).
 * Les règles sont exprimées en fonction de la « zone » de chaque fichier.
 */

const RACINE = resolve(process.cwd(), 'src/app');
const COUCHES = ['util-modeles', 'util-calculs', 'util-acces', 'menu', 'data-access', 'ui'] as const;
type Couche = (typeof COUCHES)[number];

/** Imports transverses autorisés, par couche (règle 6). */
const COUCHES_AUTORISEES: Record<Couche, Couche[]> = {
  'util-modeles': ['util-modeles'],
  'util-calculs': ['util-modeles', 'util-calculs'],
  'util-acces': ['util-modeles', 'util-calculs', 'util-acces'],
  menu: ['util-modeles', 'util-calculs', 'util-acces', 'menu'],
  'data-access': ['util-modeles', 'util-calculs', 'util-acces', 'data-access'],
  ui: ['util-modeles', 'util-calculs', 'util-acces', 'data-access', 'ui'],
};

/** Exceptions temporaires à la règle 5 : [dossier source, dossier cible, raison]. Vide au départ. */
const EXCEPTIONS_REGLE_5: [string, string, string][] = [];

type Zone =
  | { type: 'racine' }
  | { type: 'core' }
  | { type: 'shared' }
  | { type: 'portail' }
  | { type: 'ms-fichier'; ms: string; fichier: 'descripteur' | 'routes' | 'autre' }
  | { type: 'ms-couche'; ms: string; couche: Couche; mock: boolean }
  | { type: 'ms-feature'; ms: string; feature: string }
  | { type: 'inconnue' };

export function zoneDe(cheminRelatif: string): Zone {
  const p = cheminRelatif.split(sep).join('/').replace(/\.ts$/, '');
  const seg = p.split('/');
  if (seg.length === 1) return { type: 'racine' };
  if (seg[0] === 'core') return { type: 'core' };
  if (seg[0] === 'shared') return { type: 'shared' };
  if (seg[0] === 'portail') return { type: 'portail' };
  if (seg[0].startsWith('ms-')) {
    const ms = seg[0];
    if (seg.length === 2) {
      return { type: 'ms-fichier', ms, fichier: seg[1] === 'descripteur' ? 'descripteur' : seg[1] === 'routes' ? 'routes' : 'autre' };
    }
    if (seg[1] === 'features') return seg.length >= 4 ? { type: 'ms-feature', ms, feature: seg[2] } : { type: 'inconnue' };
    if ((COUCHES as readonly string[]).includes(seg[1])) {
      return { type: 'ms-couche', ms, couche: seg[1] as Couche, mock: seg[1] === 'data-access' && seg[2] === 'mock' };
    }
  }
  return { type: 'inconnue' };
}

const ALIAS: Record<string, string> = {
  '@core/': 'core/',
  '@shared/': 'shared/',
  '@portail/': 'portail/',
  '@scolarite/': 'ms-scolarite/',
};

/** Résout un import vers un chemin relatif à src/app, ou null pour une dépendance externe. */
export function resoudre(depuis: string, spec: string): string | null {
  for (const [alias, cible] of Object.entries(ALIAS)) {
    if (spec.startsWith(alias)) return cible + spec.slice(alias.length);
  }
  if (spec.startsWith('.')) {
    const dossier = posix.dirname(depuis.split(sep).join('/'));
    return posix.normalize(posix.join(dossier, spec));
  }
  return null;
}

export function extraireImports(source: string): string[] {
  const sansCommentaires = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const res: string[] = [];
  const re = /(?:import|export)\s+(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sansCommentaires))) res.push(m[1] ?? m[2]);
  return res;
}

function fichiersTs(dossier: string): string[] {
  const res: string[] = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) res.push(...fichiersTs(chemin));
    else if (nom.endsWith('.ts') && !nom.endsWith('.spec.ts') && !nom.endsWith('.d.ts')) res.push(chemin);
  }
  return res;
}

export interface Violation {
  regle: number;
  message: string;
  fichier: string;
  import: string;
}

export function verifier(imports: { fichier: string; cible: string; spec: string }[]): Violation[] {
  const v: Violation[] = [];
  const ajouter = (regle: number, message: string, i: { fichier: string; spec: string }) =>
    v.push({ regle, message, fichier: i.fichier, import: i.spec });

  for (const i of imports) {
    const de = zoneDe(i.fichier);
    const vers = zoneDe(i.cible);
    const fichierSrc = i.fichier.split(sep).join('/').replace(/\.ts$/, '');

    // Règle 1 : shared n'importe ni core, ni portail, ni ms-*
    if (de.type === 'shared' && (vers.type === 'core' || vers.type === 'portail' || vers.type.startsWith('ms-'))) {
      ajouter(1, 'shared doit rester sans métier', i);
    }

    // Règle 2 : core et portail n'importent d'un ms-* que son descripteur
    if ((de.type === 'core' || de.type === 'portail') && vers.type.startsWith('ms-')) {
      if (!(vers.type === 'ms-fichier' && vers.fichier === 'descripteur')) ajouter(2, 'core ne connaît que le descripteur', i);
    }
    if (de.type === 'racine' && vers.type.startsWith('ms-')) {
      const ok = vers.type === 'ms-fichier' && (vers.fichier === 'routes' || vers.fichier === 'descripteur');
      const estProvider = vers.type === 'ms-couche' && vers.mock && fichierSrc === 'app.config';
      if (!ok && !estProvider) ajouter(2, "l'application racine ne connaît que routes.ts et descripteur.ts", i);
    }

    // Règle 3 : seul routes.ts importe features/*, et aucune feature n'importe routes.ts
    if (vers.type === 'ms-feature' && !(de.type === 'ms-fichier' && de.fichier === 'routes') && !(de.type === 'ms-feature' && de.feature === vers.feature)) {
      if (de.type !== 'ms-feature') ajouter(3, 'seul routes.ts charge les features', i);
    }
    if (de.type === 'ms-feature' && vers.type === 'ms-fichier' && vers.fichier === 'routes') ajouter(3, 'une feature ne peut pas importer routes.ts', i);

    // Règle 4 : une couche transverse n'importe jamais features/
    if (de.type === 'ms-couche' && vers.type === 'ms-feature') ajouter(4, 'une couche transverse ne dépend pas d\'un écran', i);

    // Règle 5 : une feature n'importe jamais une autre feature
    if (de.type === 'ms-feature' && vers.type === 'ms-feature' && de.feature !== vers.feature) {
      const exception = EXCEPTIONS_REGLE_5.some(([a, b]) => a === de.feature && b === vers.feature);
      if (!exception) ajouter(5, 'features isolées : déplacer le code commun dans ui/ ou data-access/', i);
    }

    // Règle 6 : sens des couches transverses (menu n'importe que util-*)
    if (de.type === 'ms-couche' && vers.type === 'ms-couche' && de.ms === vers.ms) {
      if (!COUCHES_AUTORISEES[de.couche].includes(vers.couche)) ajouter(6, `couche « ${vers.couche} » importée dans le mauvais sens depuis « ${de.couche} »`, i);
    }
    if (de.type === 'ms-couche' && vers.type === 'ms-fichier' && (vers.fichier === 'routes' || vers.fichier === 'descripteur')) {
      ajouter(6, 'une couche transverse ne dépend pas de routes.ts ni du descripteur', i);
    }

    // Règle 7 : le mock n'est importé que par app.config.ts (et par lui-même)
    if (vers.type === 'ms-couche' && vers.mock) {
      const dansMock = de.type === 'ms-couche' && de.mock;
      if (!dansMock && fichierSrc !== 'app.config') ajouter(7, 'le mock doit pouvoir être retiré en une ligne (app.config.ts)', i);
    }
    if (/assets\/mock|\.json['"]?$/.test(i.spec) && !(de.type === 'ms-couche' && de.mock)) {
      if (/kalanblown-db/.test(i.spec)) ajouter(7, 'aucun fichier n\'importe directement le seed JSON', i);
    }
  }
  return v;
}

function collecter(): { fichier: string; cible: string; spec: string }[] {
  const res: { fichier: string; cible: string; spec: string }[] = [];
  for (const abs of fichiersTs(RACINE)) {
    const rel = relative(RACINE, abs);
    for (const spec of extraireImports(readFileSync(abs, 'utf8'))) {
      const cible = resoudre(rel, spec);
      if (cible) res.push({ fichier: rel, cible, spec });
    }
  }
  return res;
}

describe('Architecture (7 règles)', () => {
  const imports = collecter();
  const violations = verifier(imports);
  const sur = (n: number) => violations.filter((v) => v.regle === n).map((v) => `${v.fichier} → ${v.import}`);

  it('règle 1 : shared reste sans métier', () => expect(sur(1)).toEqual([]));
  it('règle 2 : core et portail ne connaissent que le descripteur', () => expect(sur(2)).toEqual([]));
  it('règle 3 : seul routes.ts importe features/*', () => expect(sur(3)).toEqual([]));
  it("règle 4 : aucune couche transverse n'importe features/", () => expect(sur(4)).toEqual([]));
  it('règle 5 : les features sont isolées entre elles', () => expect(sur(5)).toEqual([]));
  it('règle 6 : sens des couches transverses', () => expect(sur(6)).toEqual([]));
  it('règle 7 : le mock ne se branche que dans app.config.ts', () => expect(sur(7)).toEqual([]));
});

describe("Architecture : le détecteur voit bien les violations", () => {
  const cas = (fichier: string, cible: string) => verifier([{ fichier, cible, spec: cible }]).map((v) => v.regle);

  it('règle 1', () => expect(cas('shared/ui/x.ts', 'core/auth/session')).toEqual([1]));
  it('règle 2', () => expect(cas('core/layouts/shell.ts', 'ms-scolarite/util-modeles/cycles')).toEqual([2]));
  it('règle 2 : le descripteur est autorisé', () => expect(cas('core/navigation/x.ts', 'ms-scolarite/descripteur')).toEqual([]));
  it('règle 3 : import d\'une feature hors routes.ts', () => expect(cas('core/x.ts', 'ms-scolarite/features/eleves/liste')).toContain(3));
  it('règle 3 : routes.ts peut charger une feature', () => expect(cas('ms-scolarite/routes.ts', 'ms-scolarite/features/eleves/liste')).toEqual([]));
  it('règle 3 : une feature n\'importe pas routes.ts', () => expect(cas('ms-scolarite/features/eleves/liste.ts', 'ms-scolarite/routes')).toEqual([3]));
  it('règle 4', () => expect(cas('ms-scolarite/ui/x.ts', 'ms-scolarite/features/eleves/liste')).toContain(4));
  it('règle 5', () => expect(cas('ms-scolarite/features/eleves/a.ts', 'ms-scolarite/features/classes/b')).toEqual([5]));
  it('règle 5 : même feature autorisée', () => expect(cas('ms-scolarite/features/eleves/a.ts', 'ms-scolarite/features/eleves/b')).toEqual([]));
  it('règle 6 : util-modeles n\'importe pas data-access', () => expect(cas('ms-scolarite/util-modeles/a.ts', 'ms-scolarite/data-access/api/x')).toEqual([6]));
  it('règle 6 : menu n\'importe pas ui', () => expect(cas('ms-scolarite/menu/a.ts', 'ms-scolarite/ui/x')).toEqual([6]));
  it('règle 6 : ui peut importer data-access', () => expect(cas('ms-scolarite/ui/a.ts', 'ms-scolarite/data-access/stores/x')).toEqual([]));
  it('règle 7', () => expect(cas('ms-scolarite/ui/a.ts', 'ms-scolarite/data-access/mock/mock-db')).toEqual([7]));
  it('règle 7 : app.config.ts est autorisé', () => expect(cas('app.config.ts', 'ms-scolarite/data-access/mock/provider')).toEqual([]));

  it('zones', () => {
    expect(zoneDe('ms-scolarite/features/eleves/liste.ts')).toEqual({ type: 'ms-feature', ms: 'ms-scolarite', feature: 'eleves' });
    expect(zoneDe('ms-scolarite/data-access/mock/db.ts')).toEqual({ type: 'ms-couche', ms: 'ms-scolarite', couche: 'data-access', mock: true });
  });

  it("extraction des imports (statiques, dynamiques, commentaires ignorés)", () => {
    const src = `import { a } from './a';\nimport b from "@shared/ui/b";\n// import c from './c';\nconst x = () => import('./d');\nexport * from './e';\n/* import f from './f' */`;
    expect(extraireImports(src)).toEqual(['./a', '@shared/ui/b', './d', './e']);
  });
});
