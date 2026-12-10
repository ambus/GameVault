import { AppwriteException, Models, Query, TablesDB } from 'appwrite';
import { environment } from '../../../environments/environment';

export const DATABASE_ID = environment.appwrite.databaseId;

export type TableId = 'games' | 'wishlist' | 'physicalReleases' | 'watchedReleases' | 'releaseFeeds';

/** Appwrite zwraca najwyżej 100 wierszy na stronę (domyślnie 25). */
const PAGE_SIZE = 100;

/** Pobiera wszystkie wiersze tabeli, strona po stronie. */
export async function listAllRows(
  tables: TablesDB,
  tableId: TableId,
  queries: string[] = [],
): Promise<Models.DefaultRow[]> {
  const rows: Models.DefaultRow[] = [];
  let cursor: string | null = null;

  for (;;) {
    const page: Models.RowList<Models.DefaultRow> = await tables.listRows({
      databaseId: DATABASE_ID,
      tableId,
      queries: [...queries, Query.limit(PAGE_SIZE), ...(cursor ? [Query.cursorAfter(cursor)] : [])],
      total: false,
    });
    rows.push(...page.rows);
    if (page.rows.length < PAGE_SIZE) {
      return rows;
    }
    cursor = page.rows[page.rows.length - 1].$id;
  }
}

/** Kolumny wiersza bez pól systemowych Appwrite (`$id`, `$createdAt`, ...). */
export function rowData(row: Models.DefaultRow): Record<string, unknown> {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !key.startsWith('$')));
}

/**
 * Wybiera tylko kolumny tabeli — Appwrite odrzuca zapis z nieznanym polem.
 * `undefined` oznacza „bez zmian”, `null` czyści kolumnę.
 */
export function pickColumns(
  data: Record<string, unknown>,
  columns: readonly string[],
): Record<string, unknown> {
  return Object.fromEntries(
    columns.filter((column) => data[column] !== undefined).map((column) => [column, data[column]]),
  );
}

export function isAppwriteError(error: unknown, code: number): boolean {
  return error instanceof AppwriteException && error.code === code;
}
