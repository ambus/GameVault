import { Routes } from '@angular/router';

const loadList = () => import('./wishlist-list.component').then((m) => m.WishlistListComponent);
const loadForm = () => import('./wishlist-form.component').then((m) => m.WishlistFormComponent);

export const WISHLIST_ROUTES: Routes = [
  { path: '', loadComponent: loadList, data: { tab: 'wishlist' } },
  { path: 'ports', loadComponent: loadList, data: { tab: 'ports' } },
  { path: 'new', loadComponent: loadForm },
  { path: 'ports/new', loadComponent: loadForm, data: { awaitingPort: true } },
  { path: ':id', loadComponent: loadForm },
];
