import { Injectable, inject } from '@angular/core';
import { AppwriteService } from '../../core/appwrite/appwrite.service';
import { ReleaseFeed, getReleaseFeed } from '../../core/appwrite/release-feeds';
import { GameCandidate, GameInfoEntry } from './game-info.types';

const FUNCTION_ID = 'sync-game-info';

/**
 * Oceny i czasy przejścia z IGDB. Wiersz `releaseFeeds/gameInfo` zapisuje funkcja
 * `sync-game-info` (codziennie rano i na żądanie), bo klucz do IGDB zna tylko serwer.
 */
@Injectable({ providedIn: 'root' })
export class GameInfoService {
  private readonly appwrite = inject(AppwriteService);

  /** Zwraca `null`, gdy funkcja jeszcze ani razu nie zapisała wyników. */
  getLatest(): Promise<ReleaseFeed<GameInfoEntry> | null> {
    return getReleaseFeed<GameInfoEntry>(this.appwrite.tables, 'gameInfo');
  }

  /** Szuka danych nowych gier; kończy się, gdy wyniki są już zapisane. */
  async sync(): Promise<void> {
    await this.run({});
  }

  async search(title: string): Promise<GameCandidate[]> {
    const { candidates } = await this.run<{ candidates?: GameCandidate[] }>({ search: title });
    return candidates ?? [];
  }

  /** Zapisuje grę wskazaną przez użytkownika; `null` = nie pokazuj danych. */
  async choose(recordId: string, igdbId: number | null): Promise<void> {
    await this.run({ recordId, igdbId });
  }

  private async run<T>(request: Record<string, unknown>): Promise<T> {
    const execution = await this.appwrite.functions.createExecution({
      functionId: FUNCTION_ID,
      body: JSON.stringify(request),
      async: false,
    });
    if (execution.status !== 'completed' || execution.responseStatusCode >= 400) {
      throw new Error(`Funkcja ${FUNCTION_ID} zakończyła się statusem ${execution.status}`);
    }
    return JSON.parse(execution.responseBody || '{}') as T;
  }
}
