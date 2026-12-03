import { Routes } from '@angular/router';
import { espaceAutorise } from './data-access/guards/espace';

/** Routes du micro-service Scolarité : /:espace/… (espace = global ou un cycle). Seul fichier autorisé à charger les features. */
export const routes: Routes = [
  {
    path: 'global/profil',
    data: { titre: 'Mon profil' },
    loadComponent: () => import('./features/profil/profil').then((m) => m.Profil),
  },
  {
    path: ':espace',
    canActivate: [espaceAutorise],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'tableau-de-bord' },
      {
        path: 'eleves',
        data: { titre: 'Élèves et familles' },
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/eleves/liste-eleves').then((m) => m.ListeEleves) },
          {
            path: ':id',
            loadComponent: () => import('./features/eleve-fiche/fiche-eleve').then((m) => m.FicheEleveCadre),
            children: [
              { path: '', pathMatch: 'full', loadComponent: () => import('./features/eleve-fiche/vue-ensemble').then((m) => m.VueEnsemble) },
              { path: 'documents', loadComponent: () => import('./features/eleve-fiche/documents').then((m) => m.OngletDocuments) },
              { path: 'historique', loadComponent: () => import('./features/eleve-fiche/historique').then((m) => m.OngletHistorique) },
              { path: 'presence', loadComponent: () => import('./features/eleve-fiche/presence').then((m) => m.OngletPresence) },
              { path: 'scolarite', loadComponent: () => import('./features/eleve-fiche/onglet-a-venir').then((m) => m.OngletAVenir) },
              { path: 'finances', loadComponent: () => import('./features/eleve-fiche/onglet-a-venir').then((m) => m.OngletAVenir) },
              { path: 'communication', loadComponent: () => import('./features/eleve-fiche/onglet-a-venir').then((m) => m.OngletAVenir) },
            ],
          },
        ],
      },
      {
        path: 'admissions',
        data: { titre: 'Admissions' },
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/admissions/liste-admissions').then((m) => m.ListeAdmissions) },
          { path: 'nouvelle', data: { titre: 'Nouvelle demande' }, loadComponent: () => import('./features/admissions/nouvelle-demande').then((m) => m.NouvelleDemande) },
          { path: ':id', data: { titre: 'Dossier' }, loadComponent: () => import('./features/admissions/detail-admission').then((m) => m.DetailAdmission) },
        ],
      },
      {
        path: 'a-traiter',
        data: { titre: 'À traiter' },
        loadComponent: () => import('./features/taches/centre-taches').then((m) => m.CentreTaches),
      },
      {
        path: 'presences',
        data: { titre: 'Présences' },
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/presences/vue-jour').then((m) => m.PresencesJour) },
          { path: 'appel/:classeId', data: { titre: 'Appel' }, loadComponent: () => import('./features/presences/appel').then((m) => m.Appel) },
          { path: 'justifications', data: { titre: 'Justificatifs reçus', filtre: 'justifications' }, loadComponent: () => import('./features/presences/absences').then((m) => m.Absences) },
          { path: 'absences', data: { titre: 'Absences à justifier' }, loadComponent: () => import('./features/presences/absences').then((m) => m.Absences) },
        ],
      },
      {
        path: 'classes',
        data: { titre: 'Classes' },
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/classes/liste-classes').then((m) => m.ListeClasses) },
          { path: ':id', loadComponent: () => import('./features/classes/detail-classe').then((m) => m.DetailClasse) },
        ],
      },
      {
        path: 'tableau-de-bord',
        data: { titre: 'Tableau de bord' },
        loadComponent: () => import('./features/tableau-de-bord/tableau-de-bord').then((m) => m.TableauDeBord),
      },
    ],
  },
];
