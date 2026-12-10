import { Models, TablesDB } from 'appwrite';
import { DATABASE_ID, isAppwriteError } from './rows';

/** Wiersze tabeli `releaseFeeds`, zapisywane przez funkcje synchronizujące premiery. */
export type ReleaseFeedId = 'nintendo' | 'stores' | 'ports';

export interface ReleaseFeed<Item> {
  fetchedAt: string;
  items: Item[];
}

/** Zwraca `null`, gdy funkcja jeszcze ani razu nie zapisała danych. */
export async function getReleaseFeed<Item>(
  tables: TablesDB,
  feedId: ReleaseFeedId,
): Promise<ReleaseFeed<Item> | null> {
  let row: Models.DefaultRow;
  try {
    row = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'releaseFeeds', rowId: feedId });
  } catch (error) {
    if (isAppwriteError(error, 404)) {
      return null;
    }
    throw error;
  }

  const items: unknown = JSON.parse(String(row['items'] ?? '[]'));
  return {
    fetchedAt: String(row['fetchedAt'] ?? ''),
    items: Array.isArray(items) ? (items as Item[]) : [],
  };
}
