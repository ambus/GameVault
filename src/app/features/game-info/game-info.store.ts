import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { readCache, writeCache } from '../../core/appwrite/local-cache';
import { AuthService } from '../../core/auth/auth.service';
import { GameInfoService } from './game-info.service';
import { GameCandidate, GameInfoEntry } from './game-info.types';

const CACHE_KEY = 'gameInfo';

@Injectable({ providedIn: 'root' })
export class GameInfoStore {
  private readonly api = inject(GameInfoService);
  private readonly auth = inject(AuthService);

  private readonly entries = signal<GameInfoEntry[]>([]);
  readonly entriesById = computed(
    () => new Map(this.entries().map((entry) => [entry.recordId, entry])),
  );

  private isSyncing = false;
  // Gra dodana w trakcie szukania wymaga kolejnego przebiegu
  private syncRequested = false;

  constructor() {
    effect(() => {
      if (this.auth.isAuthenticated()) {
        untracked(() => {
          this.entries.set(readCache<GameInfoEntry[]>(CACHE_KEY) ?? []);
          void this.load();
        });
      }
    });
  }

  /**
   * Szuka danych dla nowych gier. To dodatek do zapisanej już gry, więc błąd trafia
   * tylko do konsoli: funkcja i tak spróbuje ponownie rano.
   */
  async sync(): Promise<void> {
    if (this.isSyncing) {
      this.syncRequested = true;
      return;
    }
    this.isSyncing = true;
    try {
      do {
        this.syncRequested = false;
        await this.api.sync();
      } while (this.syncRequested);
      await this.load();
    } catch (error) {
      console.warn('Nie udało się pobrać ocen i czasów przejścia', error);
    } finally {
      this.isSyncing = false;
    }
  }

  search(title: string): Promise<GameCandidate[]> {
    return this.api.search(title);
  }

  async choose(recordId: string, igdbId: number | null): Promise<void> {
    await this.api.choose(recordId, igdbId);
    await this.load();
  }

  private async load(): Promise<void> {
    try {
      const entries = (await this.api.getLatest())?.items ?? [];
      this.entries.set(entries);
      writeCache(CACHE_KEY, entries);
    } catch (error) {
      console.warn('Nie udało się wczytać ocen i czasów przejścia', error);
    }
  }
}
