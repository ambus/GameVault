import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';
import { LayoutComponent } from './core/layout/layout.component';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    component: LayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'games',
      },
      {
        path: 'games',
        loadChildren: () => import('./features/games/games.routes').then((m) => m.GAMES_ROUTES),
      },
      {
        path: 'analysis',
        loadChildren: () =>
          import('./features/analysis/analysis.routes').then((m) => m.ANALYSIS_ROUTES),
      },
      {
        path: 'ranking',
        loadChildren: () => import('./features/ranking/ranking.routes').then((m) => m.RANKING_ROUTES),
      },
      {
        path: 'releases',
        loadChildren: () =>
          import('./features/releases/releases.routes').then((m) => m.RELEASES_ROUTES),
      },
      {
        path: 'wishlist',
        loadChildren: () =>
          import('./features/wishlist/wishlist.routes').then((m) => m.WISHLIST_ROUTES),
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'games',
  },
];
