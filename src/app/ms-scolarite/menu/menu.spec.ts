import { describe, expect, it } from 'vitest';
import { construireMenu } from './menu';
import { FONCTIONS_PAR_DEFAUT } from '../util-acces/fonctions';
import { ContexteAcces } from '../util-acces/acces';
import { Membre } from '../util-modeles/acces';

const CYCLES = ['creche', 'maternelle', 'primaire', 'college', 'lycee'] as const;
const membre = (fonctionId: string, perimetre: Membre['perimetre'] = []): Membre => ({ id: 'm', nom: 'N', prenom: 'P', telephone: '', fonctionId, perimetre, statut: 'actif', ajustements: [], permissionsAjoutees: [], permissionsRetirees: [], creeLe: '2026-01-01' });
const acces = (fonctionId: string, perimetre: Membre['perimetre'] = []): ContexteAcces => ({ membre: membre(fonctionId, perimetre), fonction: FONCTIONS_PAR_DEFAUT.find((f) => f.id === fonctionId)!, cyclesActifs: [...CYCLES] });
const ids = (a: ContexteAcces, e: Parameters<typeof construireMenu>[1]) => construireMenu(a, e).flatMap((g) => g.items.map((i) => i.id));

describe('menu', () => {
  it('la direction voit tout en vue globale', () => {
    const m = ids(acces('fn-direction'), 'global');
    for (const id of ['tableau', 'taches', 'eleves', 'classes', 'admissions', 'bulletins', 'incidents', 'finances', 'communication', 'equipe', 'rapports', 'parametres']) expect(m).toContain(id);
  });
  it("la crèche propose le journal et le développement, pas les notes", () => {
    const m = ids(acces('fn-direction'), 'creche');
    expect(m).toContain('journal');
    expect(m).not.toContain('notes');
    expect(m).not.toContain('bulletins');
  });
  it("masque les domaines sans droit (enseignant : ni finances ni équipe)", () => {
    const m = ids(acces('fn-enseignant', ['primaire']), 'primaire');
    expect(m).not.toContain('finances');
    expect(m).not.toContain('equipe');
    expect(m).toContain('notes');
  });
  it('les liens sont préfixés par l\'espace', () => {
    expect(construireMenu(acces('fn-direction'), 'college')[0].items[0].lien).toBe('/college/tableau-de-bord');
  });
});
