import { Routes } from '@angular/router';

export const RANKING_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./ranking.component').then((m) => m.RankingComponent),
  },
];
