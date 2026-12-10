import { Injectable, inject } from '@angular/core';
import { ID, Query } from 'appwrite';
import { AppwriteService } from '../../core/appwrite/appwrite.service';
import { DATABASE_ID, isAppwriteError, listAllRows } from '../../core/appwrite/rows';
import { WatchedRelease } from './releases.types';

const TABLE_ID = 'watchedReleases';

/** Obserwowane gry. `watchKey` ma unikalny indeks, więc ponowne oznaczenie niczego nie dubluje. */
@Injectable({ providedIn: 'root' })
export class WatchedReleasesService {
  private readonly tables = inject(AppwriteService).tables;

  async list(): Promise<WatchedRelease[]> {
    const rows = await listAllRows(this.tables, TABLE_ID);
    return rows.map((row) => ({
      watchKey: row['watchKey'],
      title: row['title'],
      platform: row['platform'],
      createdAt: row['createdAt'] ?? row.$createdAt,
    }));
  }

  async watch(release: WatchedRelease): Promise<void> {
    try {
      await this.tables.createRow({
        databaseId: DATABASE_ID,
        tableId: TABLE_ID,
        rowId: ID.unique(),
        data: { ...release },
      });
    } catch (error) {
      if (!isAppwriteError(error, 409)) {
        throw error;
      }
    }
  }

  async unwatch(watchKey: string): Promise<void> {
    const rows = await listAllRows(this.tables, TABLE_ID, [Query.equal('watchKey', watchKey)]);
    await Promise.all(
      rows.map((row) =>
        this.tables.deleteRow({ databaseId: DATABASE_ID, tableId: TABLE_ID, rowId: row.$id }),
      ),
    );
  }
}
