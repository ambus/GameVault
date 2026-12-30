import { Injectable, inject } from '@angular/core';
import { Channel, Query } from 'appwrite';
import { Observable, Subject, defer, tap } from 'rxjs';
import { AppwriteService } from '../../core/appwrite/appwrite.service';
import { CoverTable } from '../../core/appwrite/cover-table';
import { CoversService } from '../../core/appwrite/covers.service';
import { readCache, writeCache } from '../../core/appwrite/local-cache';
import { DATABASE_ID } from '../../core/appwrite/rows';
import { Game } from './games.types';
import { fromGameRow, toGameRow } from './games.utils';

const GAME_COLUMNS = [
  'name',
  'type',
  'parentGameId',
  'genre',
  'platforms',
  'version',
  'digitalStore',
  'description',
  'status',
  'purchaseDate',
  'completionDate',
  'releaseDate',
  'borrowDate',
  'playtime',
  'comment',
  'tags',
  'rating',
  'isBorrowed',
  'borrowedTo',
  'isBorrowedFrom',
  'borrowedFrom',
  'purchasePrice',
  'platformPrices',
  'platformPurchaseDates',
] as const;

const CACHE_KEY = 'games';
const REFRESH_DEBOUNCE_MS = 300;

@Injectable({ providedIn: 'root' })
export class GamesService {
  private readonly appwrite = inject(AppwriteService);
  private readonly table = new CoverTable<Game>(
    this.appwrite,
    inject(CoversService),
    'games',
    GAME_COLUMNS,
  );
  private readonly localWrites = new Subject<void>();

  /**
   * Lista gier: najpierw kopia z urządzenia (jeśli jest), potem dane z serwera.
   * Odświeża się po zmianach w tabeli (Realtime), po własnych zapisach
   * i po powrocie aplikacji z tła, bo Realtime nie dosyła zdarzeń z czasu rozłączenia.
   * Błąd emituje tylko wtedy, gdy nie ma żadnych danych do pokazania.
   */
  watchAll(): Observable<Game[]> {
    return new Observable<Game[]>((subscriber) => {
      let active = true;
      let hasData = false;
      let refreshTimer: ReturnType<typeof setTimeout> | undefined;

      const cached = readCache<Game[]>(CACHE_KEY);
      if (cached) {
        hasData = true;
        subscriber.next(cached.map(fromGameRow));
      }

      const refresh = async (): Promise<void> => {
        try {
          const rows = await this.table.listAll([Query.orderAsc('name')]);
          if (!active) return;
          writeCache(CACHE_KEY, rows);
          hasData = true;
          subscriber.next(rows.map(fromGameRow));
        } catch (error) {
          if (!active) return;
          if (hasData) {
            console.warn('Nie udało się odświeżyć listy gier', error);
          } else {
            subscriber.error(error);
          }
        }
      };
      const scheduleRefresh = (): void => {
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(refresh, REFRESH_DEBOUNCE_MS);
      };
      const onVisibilityChange = (): void => {
        if (document.visibilityState === 'visible') scheduleRefresh();
      };

      void refresh();
      const writesSubscription = this.localWrites.subscribe(scheduleRefresh);
      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('online', scheduleRefresh);
      const realtime = this.appwrite.realtime
        .subscribe(Channel.tablesdb(DATABASE_ID).table('games').row(), scheduleRefresh)
        .catch((error: unknown) => {
          console.warn('Realtime niedostępny — lista odświeża się po zapisach i powrocie z tła', error);
          return null;
        });

      return () => {
        active = false;
        clearTimeout(refreshTimer);
        writesSubscription.unsubscribe();
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('online', scheduleRefresh);
        void realtime.then((subscription) => subscription?.unsubscribe());
      };
    });
  }

  create(game: Omit<Game, 'id'>): Observable<string> {
    return defer(() => this.table.create(toGameRow(game))).pipe(tap(() => this.localWrites.next()));
  }

  update(id: string, game: Partial<Omit<Game, 'id'>>): Observable<void> {
    return defer(() => this.table.update(id, toGameRow(game))).pipe(tap(() => this.localWrites.next()));
  }

  delete(id: string): Observable<void> {
    return defer(() => this.table.delete(id)).pipe(tap(() => this.localWrites.next()));
  }
}
