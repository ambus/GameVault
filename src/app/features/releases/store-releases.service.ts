import { Injectable, inject } from '@angular/core';
import { AppwriteService } from '../../core/appwrite/appwrite.service';
import { getReleaseFeed } from '../../core/appwrite/release-feeds';
import { StoreReleaseItem, StoreReleasesSnapshot } from './releases.types';

/**
 * Wydania pudełkowe z kalendarzy sklepów (Perfect Blue, Ultima).
 * Wiersz `releaseFeeds/stores` aktualizuje raz dziennie funkcja `sync-store-releases`.
 */
@Injectable({ providedIn: 'root' })
export class StoreReleasesService {
  private readonly tables = inject(AppwriteService).tables;

  getLatest(): Promise<StoreReleasesSnapshot | null> {
    return getReleaseFeed<StoreReleaseItem>(this.tables, 'stores');
  }
}
