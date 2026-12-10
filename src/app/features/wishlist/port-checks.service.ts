import { Injectable, inject } from '@angular/core';
import { AppwriteService } from '../../core/appwrite/appwrite.service';
import { ReleaseFeed, getReleaseFeed } from '../../core/appwrite/release-feeds';
import { PortCheck } from './wishlist.types';

const PORT_CHECK_FUNCTION_ID = 'check-switch-ports';

/**
 * Porty na Switcha gier z zakładki „Czekam na port”. Wiersz `releaseFeeds/ports` zapisuje
 * funkcja `check-switch-ports` (codziennie rano albo na żądanie, np. po dodaniu gry).
 */
@Injectable({ providedIn: 'root' })
export class PortChecksService {
  private readonly appwrite = inject(AppwriteService);

  /** Zwraca `null`, gdy funkcja jeszcze ani razu nie zapisała wyników. */
  getLatest(): Promise<ReleaseFeed<PortCheck> | null> {
    return getReleaseFeed<PortCheck>(this.appwrite.tables, 'ports');
  }

  /** Sprawdza od razu wszystkie gry; kończy się, gdy wyniki są już zapisane. */
  async runCheck(): Promise<void> {
    const execution = await this.appwrite.functions.createExecution({
      functionId: PORT_CHECK_FUNCTION_ID,
      async: false,
    });
    if (execution.status !== 'completed' || execution.responseStatusCode >= 400) {
      throw new Error(`Sprawdzanie portów zakończyło się statusem ${execution.status}`);
    }
  }
}
