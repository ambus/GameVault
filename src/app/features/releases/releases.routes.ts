import { Routes } from '@angular/router';

export const RELEASES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./releases-calendar.component').then((m) => m.ReleasesCalendarComponent),
  },
];
