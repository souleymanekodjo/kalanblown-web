import { Fonction, Membre } from '../util-modeles/acces';
import { CycleCode } from '../util-modeles/cycles';
import { aPermission, droitDomaine, droitEspace, espacesProposes, nombreAjustements, peut, perimetre } from './acces';
import { FONCTIONS_PAR_DEFAUT } from './fonctions';

const CYCLES: CycleCode[] = ['creche', 'maternelle', 'primaire', 'college', 'lycee'];
const fn = (id: string) => FONCTIONS_PAR_DEFAUT.find((f) => f.id === id) as Fonction;
const membre = (p: Partial<Membre>): Membre => ({
  id: 'm',
  nom: 'X',
  prenom: 'Y',
  telephone: '+22370000000',
  fonctionId: 'fn-enseignant',
  perimetre: [],
  statut: 'actif',
  ajustements: [],
  permissionsAjoutees: [],
  permissionsRetirees: [],
  creeLe: '2026-01-01',
  ...p,
});
const ctx = (m: Membre) => ({ membre: m, fonction: fn(m.fonctionId), cyclesActifs: CYCLES });

describe('droits (SFD § 4.2)', () => {
  it('la Direction gère tout', () => {
    const c = ctx(membre({ fonctionId: 'fn-direction' }));
    expect(peut(c, 'finances', 'gerer')).toBe(true);
    expect(peut(c, 'equipe', 'gerer', 'lycee')).toBe(true);
  });
  it('la Comptabilité gère les finances, consulte les élèves, rien en pédagogie', () => {
    const c = ctx(membre({ fonctionId: 'fn-comptabilite' }));
    expect(droitEspace(c, 'finances', 'global')).toBe('gerer');
    expect(droitEspace(c, 'eleves', 'global')).toBe('consulter');
    expect(droitEspace(c, 'pedagogie', 'global')).toBe('aucun');
  });
  it('le Secrétariat gère les élèves, consulte présences, bulletins et finances', () => {
    const c = ctx(membre({ fonctionId: 'fn-secretariat' }));
    expect(['eleves', 'presences', 'bulletins', 'finances', 'pedagogie'].map((d) => droitEspace(c, d as never, 'global'))).toEqual(['gerer', 'consulter', 'consulter', 'consulter', 'aucun']);
  });
  it('les droits d\'une fonction de cycle ne valent que pour les cycles cochés (RG-ACC-01)', () => {
    const c = ctx(membre({ fonctionId: 'fn-enseignant', perimetre: ['primaire'] }));
    expect(droitDomaine(c, 'pedagogie', 'primaire')).toBe('gerer');
    expect(droitDomaine(c, 'pedagogie', 'college')).toBe('aucun');
    expect(perimetre(c)).toEqual(['primaire']);
  });
  it('un ajustement remplace le droit de la fonction (RG-ACC-03)', () => {
    const c = ctx(
      membre({ fonctionId: 'fn-educatrice', perimetre: ['creche', 'maternelle'], ajustements: [{ cycle: 'creche', domaine: 'finances', niveau: 'gerer', auteurId: 'a', date: '2026-11-01' }], permissionsAjoutees: ['finances.caisse_partagee'] }),
    );
    expect(droitDomaine(c, 'finances', 'creche')).toBe('gerer');
    expect(droitDomaine(c, 'finances', 'maternelle')).toBe('aucun');
    expect(aPermission(c, 'finances.caisse_partagee')).toBe(true);
    expect(nombreAjustements(c.membre)).toBe(2);
  });
  it('un membre suspendu n\'a plus aucun droit (RG-ACC-06)', () => {
    const c = ctx(membre({ fonctionId: 'fn-direction', statut: 'suspendu' }));
    expect(peut(c, 'eleves', 'consulter')).toBe(false);
    expect(aPermission(c, 'bulletins.publier')).toBe(false);
  });
  it('une permission retirée prime sur la fonction', () => {
    const c = ctx(membre({ fonctionId: 'fn-direction', permissionsRetirees: ['finances.annuler'] }));
    expect(aPermission(c, 'finances.annuler')).toBe(false);
    expect(aPermission(c, 'finances.remise')).toBe(true);
  });
});

describe('espaces de travail (RG-ACC-04)', () => {
  it('fonction globale : vue globale + tous les cycles', () => {
    const r = espacesProposes(ctx(membre({ fonctionId: 'fn-direction' })));
    expect(r.espaces).toEqual(['global', ...CYCLES]);
    expect(r.verrouille).toBe(false);
  });
  it('un seul cycle : espace verrouillé, pas de sélecteur', () => {
    const r = espacesProposes(ctx(membre({ perimetre: ['college'] })));
    expect(r).toEqual({ espaces: ['college'], verrouille: true });
  });
  it('plusieurs cycles : vue globale (sur son périmètre) + chaque cycle', () => {
    const r = espacesProposes(ctx(membre({ perimetre: ['creche', 'maternelle'] })));
    expect(r.espaces).toEqual(['global', 'creche', 'maternelle']);
  });
});
