import { CycleCode, EspaceCode, CYCLE_CODES } from '../util-modeles/cycles';
import { Ajustement, Domaine, DroitsDomaines, Fonction, Membre, NiveauDroit, Permission } from '../util-modeles/acces';

const ORDRE: Record<NiveauDroit, number> = { aucun: 0, consulter: 1, gerer: 2 };

export function niveauAuMoins(niveau: NiveauDroit, requis: NiveauDroit): boolean {
  return ORDRE[niveau] >= ORDRE[requis];
}

export interface ContexteAcces {
  membre: Membre;
  fonction: Fonction;
  /** Cycles actifs de l'établissement (périmètre d'une fonction globale). */
  cyclesActifs: CycleCode[];
}

/** Périmètre effectif : tous les cycles actifs (fonction globale) ou la liste cochée (RG-ACC-01). */
export function perimetre(c: ContexteAcces): CycleCode[] {
  if (c.fonction.type === 'globale') return c.cyclesActifs;
  return c.membre.perimetre.filter((cy) => c.cyclesActifs.includes(cy));
}

/** Droit effectif sur un domaine pour un cycle donné, en tenant compte des ajustements (RG-ACC-03). */
export function droitDomaine(c: ContexteAcces, domaine: Domaine, cycle: CycleCode | null): NiveauDroit {
  if (c.membre.statut === 'suspendu') return 'aucun';
  const p = perimetre(c);
  if (cycle !== null && !p.includes(cycle)) return 'aucun';
  const ajustement = trouverAjustement(c.membre.ajustements, domaine, cycle);
  return ajustement ?? c.fonction.droits[domaine];
}

function trouverAjustement(ajustements: Ajustement[], domaine: Domaine, cycle: CycleCode | null): NiveauDroit | null {
  const specifique = ajustements.find((a) => a.domaine === domaine && cycle !== null && a.cycle === cycle);
  if (specifique) return specifique.niveau;
  const general = ajustements.find((a) => a.domaine === domaine && a.cycle === '*');
  return general ? general.niveau : null;
}

/**
 * Droit pour un espace de travail : en Vue globale, le meilleur niveau obtenu sur au moins un cycle du périmètre
 * (une fonction globale l'a sur tous). Dans un cycle, le droit propre à ce cycle.
 */
export function droitEspace(c: ContexteAcces, domaine: Domaine, espace: EspaceCode): NiveauDroit {
  if (espace !== 'global') return droitDomaine(c, domaine, espace);
  if (c.membre.statut === 'suspendu') return 'aucun';
  const niveaux = perimetre(c).map((cy) => droitDomaine(c, domaine, cy));
  return niveaux.reduce<NiveauDroit>((m, n) => (ORDRE[n] > ORDRE[m] ? n : m), 'aucun');
}

export function peut(c: ContexteAcces, domaine: Domaine, requis: NiveauDroit, espace: EspaceCode = 'global'): boolean {
  return niveauAuMoins(droitEspace(c, domaine, espace), requis);
}

/** Permission détaillée (réglages avancés) : celles de la fonction + ajoutées − retirées. */
export function aPermission(c: ContexteAcces, permission: Permission): boolean {
  if (c.membre.statut === 'suspendu') return false;
  if (c.membre.permissionsRetirees.includes(permission)) return false;
  return c.fonction.permissions.includes(permission) || c.membre.permissionsAjoutees.includes(permission);
}

/** Espaces proposés (RG-ACC-04) : Vue globale + chaque cycle du périmètre. Un seul cycle : espace verrouillé. */
export function espacesProposes(c: ContexteAcces): { espaces: EspaceCode[]; verrouille: boolean } {
  const cycles = perimetre(c);
  if (c.fonction.type === 'cycle' && cycles.length === 1) return { espaces: [cycles[0]], verrouille: true };
  if (cycles.length === 0) return { espaces: [], verrouille: true };
  return { espaces: ['global', ...cycles], verrouille: false };
}

/** Nombre d'ajustements par rapport à la fonction (EF-EQU-03). */
export function nombreAjustements(m: Membre): number {
  return m.ajustements.length + m.permissionsAjoutees.length + m.permissionsRetirees.length;
}

/** Matrice domaine × cycle des droits effectifs (fiche membre, EF-EQU-04). */
export function matriceDroits(c: ContexteAcces, domaines: Domaine[]): Record<string, Record<string, { niveau: NiveauDroit; ajuste: boolean }>> {
  const res: Record<string, Record<string, { niveau: NiveauDroit; ajuste: boolean }>> = {};
  for (const d of domaines) {
    res[d] = {};
    for (const cy of CYCLE_CODES) {
      const niveau = droitDomaine(c, d, cy);
      const ajuste = perimetre(c).includes(cy) && trouverAjustement(c.membre.ajustements, d, cy) !== null;
      res[d][cy] = { niveau, ajuste };
    }
  }
  return res;
}

/** Message d'accès refusé explicite (RG-ACC-07). */
export function messageRefus(domaine: Domaine, espace: EspaceCode): string {
  const noms: Record<Domaine, string> = {
    eleves: 'aux élèves et dossiers',
    admissions: 'aux admissions',
    presences: 'aux présences',
    pedagogie: 'à la pédagogie et aux évaluations',
    bulletins: 'aux bulletins',
    finances: 'aux finances',
    communication: 'à la communication',
    incidents: 'aux incidents',
    equipe: "à l'équipe et aux accès",
    parametres: 'aux paramètres',
    rapports: 'aux rapports',
  };
  const portee = espace === 'global' ? 'de cet établissement' : 'de ce cycle';
  return `Vous n'avez pas accès ${noms[domaine]} ${portee}`;
}

export function droitsParDefaut(f: Fonction): DroitsDomaines {
  return { ...f.droits };
}
