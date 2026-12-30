/**
 * Oceny recenzentów i graczy oraz czas przejścia z IGDB dla gier z biblioteki i listy życzeń.
 * Wyniki trafiają do `releaseFeeds/gameInfo`. Funkcja działa według harmonogramu, a aplikacja
 * wywołuje ją też po dodaniu gry. Możliwe żądania w treści wywołania (JSON):
 * - brak: znajdź nowe gry i odśwież dane wszystkich,
 * - `{ "search": "tytuł" }`: tylko zwróć pasujące gry z IGDB,
 * - `{ "recordId": "…", "igdbId": 123 }`: użytkownik sam wskazał grę (`null` = nie pokazuj danych).
 */
import { Models, Query, TablesDB } from 'node-appwrite';
import { DATABASE_ID, FunctionContext, createTables, readFeed, saveFeed } from './feeds';
import { getBaseName, rankCandidates } from './game-match';
import { IgdbClient, IgdbGameInfo } from './igdb';

interface LibraryRecord {
  id: string;
  title: string;
  platforms: string[];
  releaseDate: string | null;
  isDlc: boolean;
}

interface GameInfoEntry {
  recordId: string;
  /** Tytuł, którego szukano: po zmianie nazwy gry szukamy od nowa */
  title: string;
  checkedAt: string;
  /** Grę wskazał użytkownik, więc nie szukamy jej ponownie */
  isManual?: boolean;
  igdb: IgdbGameInfo | null;
}

interface GameInfoRequest {
  search?: string;
  recordId?: string;
  igdbId?: number | null;
}

const PAGE_SIZE = 100;
const SEARCH_RESULTS = 12;
/** Nieznalezionego tytułu nie szukamy ponownie częściej niż raz na dobę */
const RETRY_AFTER_MS = 20 * 60 * 60 * 1000;

/** Lista życzeń i gry sprzed wprowadzenia kilku platform mają tylko kolumnę `platform`. */
function getPlatforms(row: Models.DefaultRow): string[] {
  const platforms = (row['platforms'] as string[] | null | undefined) ?? [];
  const platform = row['platform'] as string | null;
  return platforms.length || !platform ? platforms : [platform];
}

async function listRecords(
  tables: TablesDB,
  tableId: 'games' | 'wishlist',
): Promise<LibraryRecord[]> {
  const columns = ['name', 'platform', 'releaseDate'];
  if (tableId === 'games') {
    columns.push('type', 'platforms');
  }
  const records: LibraryRecord[] = [];
  let cursor: string | null = null;

  for (;;) {
    const page: Models.RowList<Models.DefaultRow> = await tables.listRows({
      databaseId: DATABASE_ID,
      tableId,
      queries: [
        Query.select(columns),
        Query.limit(PAGE_SIZE),
        ...(cursor ? [Query.cursorAfter(cursor)] : []),
      ],
    });
    for (const row of page.rows) {
      const title = String(row['name'] ?? '').trim();
      if (title) {
        records.push({
          id: row.$id,
          title,
          platforms: getPlatforms(row),
          releaseDate: (row['releaseDate'] as string | null) ?? null,
          isDlc: row['type'] === 'dlc',
        });
      }
    }
    if (page.rows.length < PAGE_SIZE) {
      return records;
    }
    cursor = page.rows[page.rows.length - 1].$id;
  }
}

/** ID gier w IGDB dla podanych rekordów; tytuły bez trafienia szukane są jeszcze raz bez dopisków. */
async function findIgdbIds(
  igdb: IgdbClient,
  records: LibraryRecord[],
): Promise<Map<string, number>> {
  const found = new Map<string, number>();
  for (const record of records) {
    for (const searchText of [record.title, getBaseName(record.title)]) {
      const best = rankCandidates(record, await igdb.searchGames(searchText))[0];
      if (best) {
        found.set(record.id, best.id);
        break;
      }
    }
  }
  return found;
}

async function loadEntries(tables: TablesDB): Promise<Map<string, GameInfoEntry>> {
  const feed = await readFeed<GameInfoEntry, unknown>(tables, 'gameInfo');
  return new Map((feed?.items ?? []).map((entry) => [entry.recordId, entry]));
}

async function syncAll(tables: TablesDB, igdb: IgdbClient) {
  const startedAt = new Date().toISOString();
  const [games, wishlist, previous] = await Promise.all([
    listRecords(tables, 'games'),
    listRecords(tables, 'wishlist'),
    loadEntries(tables),
  ]);
  const records = [...games, ...wishlist];

  // Gra przeniesiona z listy życzeń to nowy rekord, ale zachowuje wskazanie użytkownika
  const manualByTitle = new Map(
    [...previous.values()].filter((entry) => entry.isManual).map((entry) => [entry.title, entry]),
  );
  const getPrevious = (record: LibraryRecord): GameInfoEntry | undefined =>
    previous.get(record.id) ?? manualByTitle.get(record.title);

  const isKnown = (record: LibraryRecord): boolean => {
    const entry = getPrevious(record);
    return Boolean(entry?.isManual || (entry?.igdb && entry.title === record.title));
  };
  const getRecentSearchTime = (record: LibraryRecord): string | undefined => {
    const entry = getPrevious(record);
    const isRecent =
      !isKnown(record) &&
      entry?.title === record.title &&
      Date.now() - Date.parse(entry.checkedAt) < RETRY_AFTER_MS;
    return isRecent ? entry?.checkedAt : undefined;
  };
  const foundIds = await findIgdbIds(
    igdb,
    records.filter((record) => !isKnown(record) && !getRecentSearchTime(record)),
  );
  const getIgdbId = (record: LibraryRecord): number | undefined =>
    isKnown(record) ? getPrevious(record)?.igdb?.id : foundIds.get(record.id);

  const ids = [...new Set(records.map(getIgdbId).filter((id): id is number => id !== undefined))];
  const infoById = ids.length ? await igdb.getGames(ids) : new Map<number, IgdbGameInfo>();

  // Wskazanie gry przez użytkownika w trakcie synchronizacji jest ważniejsze niż jej wynik
  const latest = await loadEntries(tables);
  const items = records.map((record): GameInfoEntry => {
    const current = latest.get(record.id);
    if (current?.isManual && current.checkedAt > startedAt) {
      return current;
    }
    const id = getIgdbId(record);
    return {
      recordId: record.id,
      title: record.title,
      checkedAt: getRecentSearchTime(record) ?? startedAt,
      isManual: getPrevious(record)?.isManual,
      igdb: (id !== undefined && infoById.get(id)) || null,
    };
  });
  await saveFeed(tables, 'gameInfo', { fetchedAt: new Date().toISOString(), items });
  return { records: records.length, found: items.filter((entry) => entry.igdb).length };
}

async function chooseGame(
  tables: TablesDB,
  igdb: IgdbClient,
  recordId: string,
  igdbId: number | null,
) {
  const info = igdbId === null ? null : (await igdb.getGames([igdbId])).get(igdbId);
  if (info === undefined) {
    throw new Error(`IGDB nie ma gry o ID ${igdbId}`);
  }
  const entries = await loadEntries(tables);
  const now = new Date().toISOString();
  entries.set(recordId, {
    recordId,
    title: entries.get(recordId)?.title ?? '',
    checkedAt: now,
    isManual: true,
    igdb: info,
  });
  await saveFeed(tables, 'gameInfo', { fetchedAt: now, items: [...entries.values()] });
  return { recordId, igdb: info };
}

export default async (context: FunctionContext): Promise<unknown> => {
  try {
    const request = JSON.parse(context.req.bodyText || '{}') as GameInfoRequest;
    const igdb = await IgdbClient.connect();

    if (typeof request.search === 'string') {
      const candidates = await igdb.searchGames(request.search, SEARCH_RESULTS);
      return context.res.json({ ok: true, candidates });
    }

    const tables = createTables(context);
    if (typeof request.recordId === 'string') {
      const igdbId = Number.isInteger(request.igdbId) ? (request.igdbId as number) : null;
      return context.res.json({
        ok: true,
        ...(await chooseGame(tables, igdb, request.recordId, igdbId)),
      });
    }

    const result = await syncAll(tables, igdb);
    context.log(`Game info: ${result.records} records, ${result.found} found in IGDB`);
    return context.res.json({ ok: true, ...result });
  } catch (error) {
    context.error(`Game info sync failed: ${String(error)}`);
    return context.res.json({ ok: false }, 500);
  }
};
