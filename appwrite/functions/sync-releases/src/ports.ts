/**
 * Porty na Switcha gier z zakładki „Czekam na port” listy życzeń. Każdą grę funkcja szuka
 * w wyszukiwarce Nintendo Europe (także wśród gier już wydanych) i zapisuje wyniki
 * w `releaseFeeds/ports`. Działa według harmonogramu; aplikacja może ją też wywołać od razu.
 */
import { Models, Query, TablesDB } from 'node-appwrite';
import { DATABASE_ID, FunctionContext, createTables, readFeed, saveFeed } from './feeds';
import {
  NintendoEuDoc,
  SwitchPlatform,
  getPageUrl,
  getReleaseDate,
  searchSwitchGames,
  toSwitchPlatform,
} from './nintendo-eu';
import { isSameGame, normalizeTitle } from './port-match';

interface PortRelease {
  title: string;
  platform: SwitchPlatform;
  /** Brak daty albo zaślepka (np. 2050-12-31) oznacza termin nieznany */
  releaseDate?: string;
  url?: string;
  coverUrl?: string;
}

interface PortCheck {
  wishlistId: string;
  /** Tytuł, którego szukano: po zmianie nazwy gry wynik jest nieaktualny */
  name: string;
  checkedAt: string;
  releases: PortRelease[];
}

interface WatchedGame {
  id: string;
  name: string;
}

const PAGE_SIZE = 100;
// Wyszukiwarka sortuje po trafności; dokładny tytuł jest zwykle na początku
const SEARCH_ROWS = 50;
const SEARCH_CONCURRENCY = 4;

async function listWatchedGames(tables: TablesDB): Promise<WatchedGame[]> {
  const games: WatchedGame[] = [];
  let cursor: string | null = null;

  for (;;) {
    const page: Models.RowList<Models.DefaultRow> = await tables.listRows({
      databaseId: DATABASE_ID,
      tableId: 'wishlist',
      queries: [
        Query.select(['name', 'awaitingPort']),
        Query.limit(PAGE_SIZE),
        ...(cursor ? [Query.cursorAfter(cursor)] : []),
      ],
    });
    for (const row of page.rows) {
      if (row['awaitingPort'] === true && typeof row['name'] === 'string') {
        games.push({ id: row.$id, name: row['name'] });
      }
    }
    if (page.rows.length < PAGE_SIZE) {
      return games;
    }
    cursor = page.rows[page.rows.length - 1].$id;
  }
}

function toPortRelease(doc: NintendoEuDoc): PortRelease | null {
  const platform = toSwitchPlatform(doc.system_names_txt);
  if (!doc.title || !platform) {
    return null;
  }
  return {
    title: doc.title,
    platform,
    releaseDate: getReleaseDate(doc),
    url: getPageUrl(doc),
    coverUrl: doc.image_url_sq_s,
  };
}

async function findSwitchReleases(name: string): Promise<PortRelease[]> {
  const params = new URLSearchParams({
    q: normalizeTitle(name),
    rows: String(SEARCH_ROWS),
    fl: 'title,dates_released_dts,system_names_txt,url,image_url_sq_s',
  });
  const docs = await searchSwitchGames(params);
  return docs
    .filter((doc) => doc.title && isSameGame(name, doc.title))
    .map(toPortRelease)
    .filter((release): release is PortRelease => release !== null)
    .sort((a, b) => (a.releaseDate ?? '9999').localeCompare(b.releaseDate ?? '9999'));
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  map: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await map(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

// Gdy wyszukiwanie gry się nie uda, zostaje jej poprzedni wynik
export default async (context: FunctionContext): Promise<unknown> => {
  try {
    const tables = createTables(context);
    const [games, previous] = await Promise.all([
      listWatchedGames(tables),
      readFeed<PortCheck, unknown>(tables, 'ports'),
    ]);
    const previousById = new Map((previous?.items ?? []).map((check) => [check.wishlistId, check]));

    let failed = 0;
    const checks = await mapWithConcurrency(games, SEARCH_CONCURRENCY, async (game) => {
      try {
        const releases = await findSwitchReleases(game.name);
        return { wishlistId: game.id, name: game.name, checkedAt: new Date().toISOString(), releases };
      } catch (error) {
        failed++;
        context.error(`Port check failed for "${game.name}": ${String(error)}`);
        return previousById.get(game.id) ?? null;
      }
    });

    const items = checks.filter((check): check is PortCheck => check !== null);
    await saveFeed(tables, 'ports', { fetchedAt: new Date().toISOString(), items });

    const found = items.filter((check) => check.releases.length > 0).length;
    context.log(`Port checks: ${games.length} games, ${found} on Switch, ${failed} failed`);
    return context.res.json({ ok: failed === 0, checked: games.length, found, failed });
  } catch (error) {
    context.error(`Port check failed: ${String(error)}`);
    return context.res.json({ ok: false }, 500);
  }
};
