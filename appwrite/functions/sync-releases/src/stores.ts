/**
 * Raz dziennie pobiera kalendarze premier sklepów (Perfect Blue, Ultima) i zapisuje
 * wydania pudełkowe na Switch / Switch 2 w `releaseFeeds/stores`.
 * Gdy któryś sklep zawiedzie, zostają jego pozycje z poprzedniego udanego pobrania.
 */
import { FunctionContext, createTables, readFeed, saveFeed } from './feeds';
import {
  StoreId,
  StoreReleaseItem,
  fetchPerfectBlueReleases,
  fetchUltimaReleases,
} from './store-releases';

const STORE_FETCHERS: Record<StoreId, (today: string) => Promise<StoreReleaseItem[]>> = {
  perfectblue: fetchPerfectBlueReleases,
  ultima: fetchUltimaReleases,
};

type StoreSources = Record<string, { ok: boolean; count: number; fetchedAt?: string; error?: string }>;

export default async (context: FunctionContext): Promise<unknown> => {
  try {
    const tables = createTables(context);
    const previous = await readFeed<StoreReleaseItem, StoreSources>(tables, 'stores');
    const now = new Date();
    const today = now.toISOString().slice(0, 10);

    const items: StoreReleaseItem[] = [];
    const sources: StoreSources = {};
    for (const [store, fetchReleases] of Object.entries(STORE_FETCHERS) as [
      StoreId,
      (typeof STORE_FETCHERS)[StoreId],
    ][]) {
      try {
        const storeItems = await fetchReleases(today);
        if (!storeItems.length) {
          // Kalendarz sklepu nigdy nie jest pusty — najpewniej zmienił się szablon strony
          throw new Error('Parser nie znalazł żadnych premier');
        }
        items.push(...storeItems);
        sources[store] = { ok: true, count: storeItems.length, fetchedAt: now.toISOString() };
      } catch (error) {
        context.error(`Store releases fetch error (${store}): ${String(error)}`);
        const stale = (previous?.items ?? []).filter(
          (item) => item.store === store && item.releaseDate >= today,
        );
        items.push(...stale);
        sources[store] = {
          ok: false,
          count: stale.length,
          fetchedAt: previous?.sources?.[store]?.fetchedAt,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    }

    await saveFeed(tables, 'stores', { fetchedAt: now.toISOString(), items, sources });
    context.log(`Store releases synced: ${JSON.stringify(sources)}`);
    return context.res.json({ ok: true, sources });
  } catch (error) {
    context.error(`Store releases sync failed: ${String(error)}`);
    return context.res.json({ ok: false }, 500);
  }
};
