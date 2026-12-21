import { Routes } from '@angular/router';
import { KEEP_SCROLL } from '../../core/layout/router-scroll.directive';
import { GamesListComponent } from './games-list/games-list.component';
import { GameFormComponent } from './game-form/game-form.component';

export const GAMES_ROUTES: Routes = [
  {
    path: '',
    component: GamesListComponent,
    data: KEEP_SCROLL
  },
  {
    path: 'new',
    component: GameFormComponent
  },
  {
    path: ':id',
    component: GameFormComponent
  }
];


