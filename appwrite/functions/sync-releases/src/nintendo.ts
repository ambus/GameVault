/**
 * Nadchodzące premiery gier na Nintendo Switch i Switch 2 (Europa) z publicznej
 * (nieoficjalnej) wyszukiwarki Nintendo Europe. Przeglądarka nie może jej wołać (CORS),
 * dlatego dane pobiera funkcja i zapisuje w `releaseFeeds/nintendo`.
 */
import { FunctionContext, createTables, saveFeed } from './feeds';
import {
  NintendoEuDoc,
  getPageUrl,
  getReleaseDate,
  searchSwitchGames,
  toSwitchPlatform,
} from './nintendo-eu';

const RELEASES_MAX_ROWS = 1000;

interface ReleaseItem {
  id: string;
  title: string;
  platform: 'switch' | 'switch2';
  releaseDate: string;
  publisher?: string;
  coverUrl?: string;
  url?: string;
  hasPhysical: boolean;
}

function toReleaseItem(doc: NintendoEuDoc): ReleaseItem | null {
  const platform = toSwitchPlatform(doc.system_names_txt);
  const releaseDate = getReleaseDate(doc);
  if (!doc.fs_id || !doc.title || !platform || !releaseDate) {
    return null;
  }
  return {
    id: `nintendo-eu-${doc.fs_id}`,
    title: doc.title,
    platform,
    releaseDate,
    publisher: doc.publisher,
    coverUrl: doc.image_url_sq_s,
    url: getPageUrl(doc),
    hasPhysical: Boolean(doc.physical_version_b),
  };
}

async function fetchNintendoEuReleases(): Promise<ReleaseItem[]> {
  const params = new URLSearchParams({
    q: '*',
    sort: 'dates_released_dts asc',
    rows: String(RELEASES_MAX_ROWS),
  });
  params.append('fq', 'dates_released_dts:[NOW/DAY TO *]');

  const docs = await searchSwitchGames(params);
  return docs.map(toReleaseItem).filter((item): item is ReleaseItem => item !== null);
}

// Przy błędzie zostaje poprzedni wiersz — aplikacja pokaże nieco starsze dane
export default async (context: FunctionContext): Promise<unknown> => {
  try {
    const items = await fetchNintendoEuReleases();
    await saveFeed(createTables(context), 'nintendo', {
      fetchedAt: new Date().toISOString(),
      items,
    });
    context.log(`Nintendo releases synced: ${items.length}`);
    return context.res.json({ ok: true, count: items.length });
  } catch (error) {
    context.error(`Nintendo releases sync failed: ${String(error)}`);
    return context.res.json({ ok: false }, 500);
  }
};
