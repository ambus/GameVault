import { Routes } from '@angular/router';
import { KEEP_SCROLL } from '../../core/layout/router-scroll.directive';

const loadList = () => import('./wishlist-list.component').then((m) => m.WishlistListComponent);
const loadForm = () => import('./wishlist-form.component').then((m) => m.WishlistFormComponent);

export const WISHLIST_ROUTES: Routes = [
  { path: '', loadComponent: loadList, data: { tab: 'wishlist', ...KEEP_SCROLL } },
  { path: 'ports', loadComponent: loadList, data: { tab: 'ports', ...KEEP_SCROLL } },
  { path: 'new', loadComponent: loadForm },
  { path: 'ports/new', loadComponent: loadForm, data: { awaitingPort: true } },
  { path: ':id', loadComponent: loadForm },
];
