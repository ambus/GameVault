import { Injectable, Signal, computed, effect, inject, signal, untracked } from '@angular/core';
import { MessageService, ToastMessageOptions } from 'primeng/api';
import { Observable, Subscription, firstValueFrom, forkJoin, of, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { getSaveFailedMessage } from '../../core/drafts/form-draft';
import { parseIsoDateToLocalDate } from '../../core/utils/date.utils';
import { GamesService } from './games.service';
import { Game, GameType, isDlc } from './games.types';
import { getGenreLabel } from './schema/genres';

export interface GamesFilters {
  type?: GameType;
  genre?: string;
  platform?: string;
  rating?: number;
  isBorrowed?: boolean;
  isBorrowedFrom?: boolean;
  status?: string;
  tags?: string[];
}

export interface ParentGameOption {
  label: string;
  value: string;
}

@Injectable({ providedIn: 'root' })
export class GamesStore {
  private readonly api = inject(GamesService);
  private readonly auth = inject(AuthService);
  private readonly messages = inject(MessageService);

  readonly games = signal<Game[]>([]);
  /** Czekamy na pierwszą listę gier (z cache lub z serwera) */
  readonly loading = signal(false);
  /** Nasłuch listy gier został przerwany błędem (np. brak uprawnień) */
  readonly loadFailed = signal(false);
  private readonly reloadRequests = signal(0);
  readonly selectedId = signal<string | null>(null);
  readonly query = signal('');
  readonly filters = signal<GamesFilters>({});
  readonly sortBy = signal<{ field: string; direction: 'asc' | 'desc' }>({
    field: 'releaseDate',
    direction: 'desc',
  });

  readonly selectedGame: Signal<Game | null> = computed(() => {
    const id = this.selectedId();
    return this.games().find((g) => g.id === id) ?? null;
  });

  readonly gamesById: Signal<Map<string, Game>> = computed(
    () => new Map(this.games().map((game) => [game.id, game])),
  );

  /** DLC pogrupowane po id gry głównej, posortowane po nazwie */
  readonly dlcsByParentId: Signal<Map<string, Game[]>> = computed(() => {
    const map = new Map<string, Game[]>();
    for (const game of this.games()) {
      if (!isDlc(game) || !game.parentGameId) continue;
      map.set(game.parentGameId, [...(map.get(game.parentGameId) ?? []), game]);
    }
    for (const [parentId, dlcs] of map) {
      map.set(
        parentId,
        [...dlcs].sort((a, b) => String(a.name ?? '').localeCompare(String(b.name ?? ''))),
      );
    }
    return map;
  });

  /** Gry, do których można podpiąć DLC (bez samych DLC) */
  readonly parentGameOptions: Signal<ParentGameOption[]> = computed(() =>
    this.games()
      .filter((game) => !isDlc(game))
      .map((game) => ({
        label: game.platforms?.length
          ? `${game.name ?? ''} (${game.platforms.join(', ')})`
          : String(game.name ?? ''),
        value: game.id,
      }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );

  readonly filteredGames: Signal<Game[]> = computed(() => {
    const q = this.query().toLowerCase();
    const { type, genre, platform, rating, isBorrowed, isBorrowedFrom, status, tags } =
      this.filters();
    const { field, direction } = this.sortBy();
    const gamesById = this.gamesById();

    const filtered = this.games().filter((g) => {
      const name = String(g['name'] ?? '').toLowerCase();
      const parentName = g.parentGameId
        ? String(gamesById.get(g.parentGameId)?.name ?? '').toLowerCase()
        : '';
      const description = String(g['description'] ?? '').toLowerCase();
      const gameGenre = String(g['genre'] ?? '').toLowerCase();
      const gameRating = typeof g['rating'] === 'number' ? g['rating'] : null;
      const gameIsBorrowed = Boolean(g['isBorrowed']);
      const gameIsBorrowedFrom = Boolean(g['isBorrowedFrom']);
      const gameStatus = String(g['status'] ?? '');

      // Pobierz tagi z gry
      const gameTags = this.getGameTags(g['tags']);

      const matchesText =
        !q ||
        name.includes(q) ||
        description.includes(q) ||
        gameGenre.includes(q) ||
        getGenreLabel(g['genre']).toLowerCase().includes(q) ||
        (parentName !== '' && parentName.includes(q));
      const matchesType = !type || (type === 'dlc') === isDlc(g);
      const matchesGenre = !genre || gameGenre === genre.toLowerCase();
      const matchesPlatform =
        !platform ||
        (g.platforms ?? []).some((owned) => owned.toLowerCase() === platform.toLowerCase());
      const matchesRating = rating === undefined || (gameRating !== null && gameRating >= rating);
      const matchesIsBorrowed = isBorrowed === undefined || gameIsBorrowed === isBorrowed;
      const matchesIsBorrowedFrom =
        isBorrowedFrom === undefined || gameIsBorrowedFrom === isBorrowedFrom;
      const matchesStatus = !status || gameStatus === status;
      const matchesTags =
        !tags ||
        tags.length === 0 ||
        tags.every((tag) =>
          gameTags.some((gameTag) => gameTag.toLowerCase() === tag.toLowerCase()),
        );

      return (
        matchesText &&
        matchesType &&
        matchesGenre &&
        matchesPlatform &&
        matchesRating &&
        matchesIsBorrowed &&
        matchesIsBorrowedFrom &&
        matchesStatus &&
        matchesTags
      );
    });

    // Sortowanie
    return this.sortGames(filtered, field, direction);
  });

  /**
   * Sortuje gry według wybranego pola i kierunku
   */
  private sortGames(games: Game[], field: string, direction: 'asc' | 'desc'): Game[] {
    const sorted = [...games];

    sorted.sort((a, b) => {
      let aValue: string | number | Date | null;
      let bValue: string | number | Date | null;

      switch (field) {
        case 'name':
          aValue = String(a['name'] ?? '').toLowerCase();
          bValue = String(b['name'] ?? '').toLowerCase();
          break;
        case 'purchaseDate':
          aValue = a['purchaseDate']
            ? (parseIsoDateToLocalDate(a['purchaseDate'])?.getTime() ?? 0)
            : 0;
          bValue = b['purchaseDate']
            ? (parseIsoDateToLocalDate(b['purchaseDate'])?.getTime() ?? 0)
            : 0;
          break;
        case 'completionDate':
          aValue = a['completionDate']
            ? (parseIsoDateToLocalDate(a['completionDate'])?.getTime() ?? 0)
            : 0;
          bValue = b['completionDate']
            ? (parseIsoDateToLocalDate(b['completionDate'])?.getTime() ?? 0)
            : 0;
          break;
        case 'releaseDate':
          aValue = a['releaseDate']
            ? (parseIsoDateToLocalDate(a['releaseDate'] as string)?.getTime() ?? 0)
            : 0;
          bValue = b['releaseDate']
            ? (parseIsoDateToLocalDate(b['releaseDate'] as string)?.getTime() ?? 0)
            : 0;
          break;
        case 'rating':
          aValue = typeof a['rating'] === 'number' ? a['rating'] : 0;
          bValue = typeof b['rating'] === 'number' ? b['rating'] : 0;
          break;
        case 'status':
          aValue = String(a['status'] ?? '').toLowerCase();
          bValue = String(b['status'] ?? '').toLowerCase();
          break;
        case 'platform':
          aValue = (a.platforms ?? []).join(', ').toLowerCase();
          bValue = (b.platforms ?? []).join(', ').toLowerCase();
          break;
        default:
          aValue = String(a['name'] ?? '').toLowerCase();
          bValue = String(b['name'] ?? '').toLowerCase();
      }

      if (aValue < bValue) {
        return direction === 'asc' ? -1 : 1;
      }
      if (aValue > bValue) {
        return direction === 'asc' ? 1 : -1;
      }
      return 0;
    });

    return sorted;
  }

  /**
   * Konwertuje tagi z gry na tablicę stringów
   */
  private getGameTags(tags: unknown): string[] {
    if (!tags) {
      return [];
    }
    if (Array.isArray(tags)) {
      return tags.map((tag) => String(tag));
    }
    if (typeof tags === 'string') {
      return tags
        .split(',')
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0);
    }
    return [];
  }

  /**
   * Pobiera wszystkie unikalne tagi z wszystkich gier
   */
  readonly allTags: Signal<string[]> = computed(() => {
    const allTagsSet = new Set<string>();
    this.games().forEach((game) => {
      const gameTags = this.getGameTags(game['tags']);
      gameTags.forEach((tag) => allTagsSet.add(tag));
    });
    return Array.from(allTagsSet).sort();
  });

  constructor() {
    // Lista gier jest nasłuchiwana, dopóki użytkownik jest zalogowany
    effect((onCleanup) => {
      this.reloadRequests();
      if (!this.auth.isAuthenticated()) {
        return;
      }
      const subscription = untracked(() => this.watchGames());
      onCleanup(() => subscription.unsubscribe());
    });
  }

  /** Ponawia nasłuch listy gier po błędzie */
  reload(): void {
    this.reloadRequests.update((count) => count + 1);
  }

  private watchGames(): Subscription {
    this.loading.set(true);
    this.loadFailed.set(false);
    return this.api.watchAll().subscribe({
      next: (games) => {
        this.games.set(games);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        console.error('Nie udało się wczytać listy gier', error);
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  setQuery(query: string): void {
    this.query.set(query);
  }

  setFilters(filters: GamesFilters): void {
    this.filters.set(filters);
  }

  setSortBy(field: string, direction: 'asc' | 'desc'): void {
    this.sortBy.set({ field, direction });
  }

  select(id: string | null): void {
    this.selectedId.set(id);
  }

  /**
   * Zapisuje grę; `false`, gdy się nie udało (użytkownik widzi wtedy komunikat).
   * Lista odświeża się sama po zapisie (GamesService.watchAll), ale zmiany istniejącej gry
   * widać od razu, bo z formularza wraca się do jej podglądu.
   */
  async upsert(game: Game): Promise<boolean> {
    const { id, ...gameData } = game;
    const previous = this.gamesById().get(id);
    if (previous) {
      this.replaceGame({ ...previous, ...game });
    }
    const isSaved = await this.runWrite(
      id ? this.api.update(id, gameData) : this.api.create(gameData),
      getSaveFailedMessage(game.name),
    );
    if (!isSaved && previous) {
      this.replaceGame(previous);
    }
    return isSaved;
  }

  private replaceGame(game: Game): void {
    this.games.update((games) => games.map((current) => (current.id === game.id ? game : current)));
  }

  /**
   * Usuwa grę. DLC podpięte do usuwanej gry nie są usuwane — zostają odpięte od gry głównej.
   */
  remove(id: string): void {
    const dlcs = this.dlcsByParentId().get(id) ?? [];
    const unlinkDlcs$ = dlcs.length
      ? forkJoin(dlcs.map((dlc) => this.api.update(dlc.id, { parentGameId: null })))
      : of([]);

    void this.runWrite(unlinkDlcs$.pipe(switchMap(() => this.api.delete(id))), {
      severity: 'error',
      summary: 'Nie usunięto gry',
      detail: 'Sprawdź połączenie z internetem i spróbuj ponownie.',
      life: 8000,
    });
  }

  // Formularz zamyka się od razu, więc o nieudanym zapisie (np. brak sieci) informuje komunikat
  private async runWrite(
    write$: Observable<unknown>,
    failureMessage: ToastMessageOptions,
  ): Promise<boolean> {
    try {
      await firstValueFrom(write$);
      return true;
    } catch (error) {
      console.error('Nie udało się zapisać gry', error);
      this.messages.add(failureMessage);
      return false;
    }
  }
}
