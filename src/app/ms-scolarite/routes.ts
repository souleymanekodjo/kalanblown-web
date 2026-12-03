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
        path: 'tableau-de-bord',
        data: { titre: 'Tableau de bord' },
        loadComponent: () => import('./features/tableau-de-bord/tableau-de-bord').then((m) => m.TableauDeBord),
      },
    ],
  },
];
