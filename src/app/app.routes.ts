import { Routes } from '@angular/router';
import { accueil, referentielCharge, sessionRequise, visiteurSeulement } from '@core/auth/guards';
import { Shell } from '@core/layout/shell';
import { Introuvable } from '@portail/pages/introuvable';

export const routes: Routes = [
  {
    path: 'connexion',
    canActivate: [visiteurSeulement],
    title: 'Connexion · Kalanblown',
    loadComponent: () => import('@portail/connexion/connexion').then((m) => m.Connexion),
  },
  {
    path: '',
    canActivate: [sessionRequise, referentielCharge],
    component: Shell,
    children: [
      { path: '', pathMatch: 'full', canActivate: [accueil], component: Introuvable },
      { path: '', loadChildren: () => import('@scolarite/routes').then((m) => m.routes) },
      { path: '**', component: Introuvable },
    ],
  },
];
