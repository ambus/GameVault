/**
 * Nadchodzące premiery gier na Nintendo Switch i Switch 2 (Europa) z publicznej
 * (nieoficjalnej) wyszukiwarki Nintendo Europe. Przeglądarka nie może jej wołać (CORS),
 * dlatego dane pobiera funkcja i zapisuje w `releaseFeeds/nintendo`.
 */
import { FunctionContext, createTables, saveFeed } from './feeds';

const NINTENDO_EU_SEARCH_URL = 'https://searching.nintendo-europe.com/en/select';
const NINTENDO_EU_SITE_URL = 'https://www.nintendo.com';
const RELEASES_MAX_ROWS = 1000;

interface NintendoEuDoc {
  fs_id?: string;
  title?: string;
  dates_released_dts?: string[];
  system_names_txt?: string[];
  publisher?: string;
  image_url_sq_s?: string;
  url?: string;
  physical_version_b?: boolean;
  digital_version_b?: boolean;
}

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

function toPlatform(systemNames: string[] | undefined): ReleaseItem['platform'] | null {
  const names = systemNames ?? [];
  if (names.includes('Nintendo Switch 2')) {
    return 'switch2';
  }
  if (names.includes('Nintendo Switch')) {
    return 'switch';
  }
  return null;
}

function toReleaseItem(doc: NintendoEuDoc): ReleaseItem | null {
  const platform = toPlatform(doc.system_names_txt);
  const releaseDate = doc.dates_released_dts?.[0]?.slice(0, 10);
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
    url: doc.url ? `${NINTENDO_EU_SITE_URL}${doc.url}` : undefined,
    hasPhysical: Boolean(doc.physical_version_b),
  };
}

async function fetchNintendoEuReleases(): Promise<ReleaseItem[]> {
  const params = new URLSearchParams({
    q: '*',
    sort: 'dates_released_dts asc',
    rows: String(RELEASES_MAX_ROWS),
    wt: 'json',
  });
  params.append('fq', 'type:GAME');
  params.append('fq', 'system_type:nintendoswitch*');
  params.append('fq', 'dates_released_dts:[NOW/DAY TO *]');

  const response = await fetch(`${NINTENDO_EU_SEARCH_URL}?${params.toString()}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    throw new Error(`Nintendo EU search responded with HTTP ${response.status}`);
  }

  const body = (await response.json()) as { response?: { docs?: NintendoEuDoc[] } };
  return (body.response?.docs ?? [])
    .map(toReleaseItem)
    .filter((item): item is ReleaseItem => item !== null);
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
