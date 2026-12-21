import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output
} from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { GameInfoStore } from '../../game-info/game-info.store';
import { GameCardComponent } from '../game-card/game-card.component';
import { GamesFiltersComponent } from '../games-filters/games-filters.component';
import { GamesStore } from '../games.store';
import { Game } from '../games.types';

@Component({
  standalone: true,
  selector: 'app-games-list',
  imports: [ButtonModule, GameCardComponent, GamesFiltersComponent],
  templateUrl: './games-list.component.html',
  styleUrl: './games-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GamesListComponent {
  private readonly store = inject(GamesStore);
  private readonly router = inject(Router);

  games = input<Game[] | null>(null);
  gameSelected = output<Game>();

  readonly loading = computed(() => this.store.loading());
  readonly loadFailed = this.store.loadFailed;
  readonly hasAnyGames = computed(() => this.store.games().length > 0);
  readonly gamesById = this.store.gamesById;
  readonly dlcsByParentId = this.store.dlcsByParentId;
  readonly gameInfoById = inject(GameInfoStore).entriesById;

  readonly displayedGames = computed(() => {
    // Zawsze używamy filteredGames z store, który uwzględnia filtry i wyszukiwanie
    this.store.filters(); // Zależność od filters dla reaktywności
    return this.store.filteredGames();
  });

  readonly placeholderCards = computed(() => Array(12).fill(null));

  retry(): void {
    this.store.reload();
  }

  onRowClick(game: Game): void {
    this.store.select(game.id);
    this.gameSelected.emit(game);
    this.router.navigate(['/games', game.id]);
  }
}
