import { Injectable, inject } from '@angular/core';
import { AppwriteService } from '../../core/appwrite/appwrite.service';
import { getReleaseFeed } from '../../core/appwrite/release-feeds';
import { NintendoReleaseItem, ReleasesPayload } from './releases.types';

export class ReleasesApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReleasesApiError';
  }
}

/**
 * Nadchodzące premiery z Nintendo Europe. Wiersz `releaseFeeds/nintendo`
 * odświeża co 6 godzin funkcja `sync-nintendo-releases`.
 */
@Injectable({ providedIn: 'root' })
export class ReleasesApiService {
  private readonly tables = inject(AppwriteService).tables;

  async fetchUpcoming(): Promise<ReleasesPayload> {
    let feed;
    try {
      feed = await getReleaseFeed<NintendoReleaseItem>(this.tables, 'nintendo');
    } catch {
      throw new ReleasesApiError('Brak połączenia z serwerem premier.');
    }
    if (!feed) {
      throw new ReleasesApiError('Premiery Nintendo nie zostały jeszcze pobrane.');
    }
    return { source: 'nintendo-eu', fetchedAt: feed.fetchedAt, items: feed.items };
  }
}
