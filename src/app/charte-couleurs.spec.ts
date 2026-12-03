import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/**
 * Charte des couleurs :
 *  1. aucune couleur en dur (hexadécimal, rgb(), hsl()) hors de shared/styles/_tokens.scss ;
 *  2. contraste d'au moins 4,5:1 pour les paires texte / fond déclarées (ENF-08).
 */
const RACINE = resolve(process.cwd(), 'src');
const TOKENS = join(RACINE, 'app/shared/styles/_tokens.scss');

function fichiers(dossier: string, ext: string[]): string[] {
  const res: string[] = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) res.push(...fichiers(chemin, ext));
    else if (ext.some((e) => nom.endsWith(e)) && !nom.endsWith('.spec.ts')) res.push(chemin);
  }
  return res;
}

const RE_COULEUR = /(?<![\w&#-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])|\b(?:rgb|rgba|hsl|hsla)\(/g;

function sansCommentaires(s: string): string {
  return s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

describe('Charte des couleurs', () => {
  it('aucune couleur en dur hors des tokens', () => {
    const fautes: string[] = [];
    for (const f of fichiers(RACINE, ['.scss', '.html', '.ts'])) {
      if (f === TOKENS) continue;
      const brut = sansCommentaires(readFileSync(f, 'utf8'));
      for (const m of brut.matchAll(RE_COULEUR)) fautes.push(`${relative(RACINE, f)} : ${m[0]}`);
    }
    expect(fautes).toEqual([]);
  });

  function jetons(): Record<string, string> {
    const res: Record<string, string> = {};
    for (const m of readFileSync(TOKENS, 'utf8').matchAll(/--(kb-[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) res[m[1]] = m[2];
    return res;
  }

  function luminance(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contraste(a: string, b: string): number {
    const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
  }

  const PAIRES: [string, string][] = [
    ['kb-texte', 'kb-fond'],
    ['kb-texte', 'kb-surface'],
    ['kb-texte-2', 'kb-surface'],
    ['kb-texte-2', 'kb-neutre-doux'],
    ['kb-texte-3', 'kb-surface'],
    ['kb-texte-3', 'kb-fond'],
    ['kb-texte-3', 'kb-surface-2'],
    ['kb-primaire', 'kb-surface'],
    ['kb-primaire', 'kb-primaire-doux'],
    ['kb-primaire', 'kb-survol-ligne'],
    ['kb-blanc', 'kb-primaire'],
    ['kb-blanc', 'kb-primaire-fonce'],
    ['kb-blanc', 'kb-danger'],
    ['kb-blanc', 'kb-alerte'],
    ['kb-blanc', 'kb-texte'],
    ['kb-danger', 'kb-danger-doux'],
    ['kb-danger', 'kb-surface'],
    ['kb-alerte', 'kb-alerte-doux'],
    ['kb-alerte', 'kb-surface'],
    ['kb-succes', 'kb-succes-doux'],
    ['kb-succes', 'kb-surface'],
    ['kb-info', 'kb-info-doux'],
    ['kb-creche', 'kb-creche-doux'],
    ['kb-maternelle', 'kb-maternelle-doux'],
    ['kb-primaire-cycle', 'kb-primaire-cycle-doux'],
    ['kb-college', 'kb-college-doux'],
    ['kb-lycee', 'kb-lycee-doux'],
  ];

  for (const [texte, fond] of PAIRES) {
    it(`contraste ≥ 4,5:1 : ${texte} sur ${fond}`, () => {
      const j = jetons();
      expect(j[texte], `jeton ${texte} introuvable`).toBeDefined();
      expect(j[fond], `jeton ${fond} introuvable`).toBeDefined();
      expect(contraste(j[texte], j[fond])).toBeGreaterThanOrEqual(4.5);
    });
  }
});
