import { GroupeMenu, ItemMenu } from '@shared/ms/descripteur';
import { ContexteAcces, droitEspace } from '../util-acces/acces';
import { Domaine } from '../util-modeles/acces';
import { CycleCode, EspaceCode } from '../util-modeles/cycles';

interface Entree {
  id: string;
  libelle: string;
  icone: string;
  chemin: string;
  domaine?: Domaine;
  compteur?: string;
  /** Limite l'entrée à certains espaces. */
  espaces?: (EspaceCode)[];
  exact?: boolean;
}

interface Section {
  titre?: string;
  entrees: Entree[];
}

const SCOLAIRES: EspaceCode[] = ['global', 'primaire', 'college', 'lycee'];

const SECTIONS: Section[] = [
  {
    entrees: [
      { id: 'tableau', libelle: "Vue d'ensemble", icone: 'accueil', chemin: 'tableau-de-bord' },
      { id: 'taches', libelle: 'À traiter', icone: 'taches', chemin: 'a-traiter', compteur: 'taches' },
    ],
  },
  {
    titre: 'Scolarité',
    entrees: [
      { id: 'eleves', libelle: 'Élèves et familles', icone: 'eleves', chemin: 'eleves', domaine: 'eleves' },
      { id: 'classes', libelle: 'Classes', icone: 'classes', chemin: 'classes', domaine: 'eleves' },
      { id: 'admissions', libelle: 'Admissions', icone: 'admissions', chemin: 'admissions', domaine: 'admissions', compteur: 'admissions' },
      { id: 'presences', libelle: 'Présences', icone: 'presences', chemin: 'presences', domaine: 'presences', espaces: ['creche', 'maternelle', 'primaire', 'college', 'lycee'] },
      { id: 'journal', libelle: 'Journal de la journée', icone: 'journal', chemin: 'journal', domaine: 'pedagogie', espaces: ['creche'] },
      { id: 'developpement', libelle: 'Développement', icone: 'developpement', chemin: 'developpement', domaine: 'pedagogie', espaces: ['creche'] },
      { id: 'carnet', libelle: 'Carnet de suivi', icone: 'developpement', chemin: 'carnet', domaine: 'pedagogie', espaces: ['maternelle'] },
      { id: 'notes', libelle: 'Notes', icone: 'pedagogie', chemin: 'notes', domaine: 'pedagogie', espaces: ['primaire', 'college', 'lycee'] },
      { id: 'edt', libelle: 'Emploi du temps', icone: 'horloge', chemin: 'emploi-du-temps', domaine: 'parametres', espaces: ['primaire', 'college', 'lycee', 'global'] },
      { id: 'bulletins', libelle: 'Bulletins', icone: 'bulletins', chemin: 'bulletins', domaine: 'bulletins', compteur: 'bulletins', espaces: SCOLAIRES },
      { id: 'orientation', libelle: 'Orientation et examens', icone: 'orientation', chemin: 'orientation', domaine: 'pedagogie', espaces: ['lycee', 'college'] },
      { id: 'incidents', libelle: 'Incidents', icone: 'incidents', chemin: 'incidents', domaine: 'incidents', compteur: 'incidents' },
    ],
  },
  {
    titre: 'Gestion',
    entrees: [
      { id: 'finances', libelle: 'Finances', icone: 'finances', chemin: 'finances', domaine: 'finances' },
      { id: 'communication', libelle: 'Communication', icone: 'communication', chemin: 'communication', domaine: 'communication' },
      { id: 'calendrier', libelle: 'Calendrier', icone: 'calendrier', chemin: 'calendrier' },
      { id: 'equipe', libelle: 'Équipe et accès', icone: 'equipe', chemin: 'equipe', domaine: 'equipe', espaces: ['global'] },
      { id: 'rapports', libelle: 'Rapports', icone: 'rapports', chemin: 'rapports', domaine: 'rapports' },
    ],
  },
  { entrees: [{ id: 'parametres', libelle: 'Paramètres', icone: 'parametres', chemin: 'parametres', domaine: 'parametres' }] },
];

/** Construit le menu latéral d'un espace : une entrée n'apparaît que si la fonction a au moins le droit « consulter » sur son domaine (EF-NAV). */
export function construireMenu(acces: ContexteAcces, espace: EspaceCode): GroupeMenu[] {
  const groupes: GroupeMenu[] = [];
  for (const s of SECTIONS) {
    const items: ItemMenu[] = [];
    for (const e of s.entrees) {
      if (e.espaces && !e.espaces.includes(espace)) continue;
      if (e.domaine && droitEspace(acces, e.domaine, espace) === 'aucun') continue;
      items.push({ id: e.id, libelle: e.libelle, icone: e.icone, lien: `/${espace}/${e.chemin}`, compteur: e.compteur, exact: e.exact });
    }
    if (items.length) groupes.push({ titre: s.titre, items });
  }
  return groupes;
}

export const ESPACES_CYCLES: CycleCode[] = ['creche', 'maternelle', 'primaire', 'college', 'lycee'];
