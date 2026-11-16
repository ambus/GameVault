import { setGlobalOptions } from 'firebase-functions/v2';
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as fs from 'fs';
import * as path from 'path';
import * as url from 'url';
import {
  StoreId,
  StoreReleaseItem,
  fetchPerfectBlueReleases,
  fetchUltimaReleases,
} from './store-releases';

// Set global options for all functions
setGlobalOptions({
  maxInstances: 10,
  memory: '512MiB',
  timeoutSeconds: 60,
  region: 'europe-west1'
});

// Cache the server module import
let serverModuleCache: any = null;

async function getServerModule() {
  if (serverModuleCache) {
    return serverModuleCache;
  }

  // In Cloud Functions, __dirname points to /workspace/lib
  // Try multiple possible locations
  const possiblePaths = [
    path.join(__dirname, '..', 'dist', 'GameVault', 'server', 'server.mjs'), // functions/dist/GameVault/server/server.mjs
    path.join(process.cwd(), 'dist', 'GameVault', 'server', 'server.mjs'), // /workspace/dist/GameVault/server/server.mjs
    path.join(__dirname, '..', '..', 'dist', 'GameVault', 'server', 'server.mjs'), // Alternative relative path
  ];

  let serverPath: string | null = null;
  
  // Find the first existing path
  for (const testPath of possiblePaths) {
    if (fs.existsSync(testPath)) {
      serverPath = testPath;
      break;
    }
  }
  
  // If not found, log debug info and throw error
  if (!serverPath) {
    const debugInfo = {
      __dirname,
      cwd: process.cwd(),
      possiblePaths,
      checkedPaths: possiblePaths.map(p => ({ path: p, exists: fs.existsSync(p) }))
    };
    console.error('Server file not found. Debug info:', JSON.stringify(debugInfo, null, 2));
    throw new Error(`Server file not found. Checked paths: ${possiblePaths.join(', ')}`);
  }

  console.log(`Loading server module from: ${serverPath}`);

  // Convert to absolute path and then to file:// URL for ES module import
  const absolutePath = path.resolve(serverPath);
  const serverUrl = url.pathToFileURL(absolutePath).href;
  
  // Use dynamic import() for ES modules
  // In Node.js 20, dynamic import() works in CommonJS context
  // We need to use Function constructor to prevent TypeScript from transforming import() to require()
  // The string 'import' must be constructed at runtime to avoid TypeScript transformation
  // Using eval to ensure import() is not transformed by TypeScript
  const importFunc = eval('(specifier) => import(specifier)');
  serverModuleCache = await importFunc(serverUrl);
  
  return serverModuleCache;
}

/**
 * Cloud Function for Server-Side Rendering
 * Handles all requests and renders the Angular application
 */
export const ssr = onRequest(
  {
    concurrency: 80,
    maxInstances: 10,
    memory: '512MiB',
    timeoutSeconds: 60,
    region: 'europe-west1',
    invoker: 'public' // Allow public access (unauthenticated requests)
  },
  async (req, res) => {
    try {
      const serverModule = await getServerModule();
      
      if (serverModule.reqHandler) {
        await serverModule.reqHandler(req, res);
      } else {
        throw new Error('reqHandler not found in server module');
      }
    } catch (error) {
      console.error('SSR Error:', error);
      if (!res.headersSent) {
        res.status(500).send('Internal Server Error');
      }
    }
  }
);


/**
 * Nadchodzące premiery gier na Nintendo Switch i Switch 2 (Europa).
 * Pośredniczy w zapytaniach do publicznej (nieoficjalnej) wyszukiwarki Nintendo Europe,
 * która nie pozwala na wywołania z przeglądarki (CORS). Wynik jest cache'owany.
 */
const NINTENDO_EU_SEARCH_URL = 'https://searching.nintendo-europe.com/en/select';
const NINTENDO_EU_SITE_URL = 'https://www.nintendo.com';
const RELEASES_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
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

interface ReleasesPayload {
  source: 'nintendo-eu';
  fetchedAt: string;
  items: ReleaseItem[];
}

let releasesCache: { payload: ReleasesPayload; expiresAt: number } | null = null;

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

async function fetchNintendoEuReleases(): Promise<ReleasesPayload> {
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
  const items = (body.response?.docs ?? [])
    .map(toReleaseItem)
    .filter((item): item is ReleaseItem => item !== null);

  return { source: 'nintendo-eu', fetchedAt: new Date().toISOString(), items };
}

export const releases = onRequest(
  {
    concurrency: 80,
    maxInstances: 2,
    memory: '256MiB',
    timeoutSeconds: 30,
    region: 'europe-west1',
    invoker: 'public',
  },
  async (req, res) => {
    // Dane są publiczne; zezwalamy na dostęp z dowolnego originu (np. ng serve na localhost)
    res.set('Access-Control-Allow-Origin', '*');
    if (req.method === 'OPTIONS') {
      res.set('Access-Control-Allow-Methods', 'GET');
      res.status(204).send('');
      return;
    }
    if (req.method !== 'GET') {
      res.status(405).send('Method Not Allowed');
      return;
    }

    try {
      if (!releasesCache || releasesCache.expiresAt < Date.now()) {
        releasesCache = {
          payload: await fetchNintendoEuReleases(),
          expiresAt: Date.now() + RELEASES_CACHE_TTL_MS,
        };
      }
      // s-maxage: cache na CDN Firebase Hosting
      res.set('Cache-Control', 'public, max-age=1800, s-maxage=21600');
      res.status(200).json(releasesCache.payload);
    } catch (error) {
      console.error('Releases fetch error:', error);
      if (releasesCache) {
        // Lepiej pokazać nieco starsze dane niż błąd
        res.set('Cache-Control', 'no-store');
        res.status(200).json(releasesCache.payload);
        return;
      }
      res.status(502).json({ error: 'Nie udało się pobrać danych o premierach.' });
    }
  }
);


/**
 * Raz dziennie pobiera kalendarze premier sklepów (Perfect Blue, Ultima) i zapisuje
 * wydania pudełkowe na Switch / Switch 2 w dokumencie `storeReleases/latest`.
 * Gdy któryś sklep zawiedzie, zostają jego pozycje z poprzedniego udanego pobrania.
 */
initializeApp();

const STORE_FETCHERS: Record<StoreId, (today: string) => Promise<StoreReleaseItem[]>> = {
  perfectblue: fetchPerfectBlueReleases,
  ultima: fetchUltimaReleases,
};

interface StoreReleasesDoc {
  fetchedAt: string;
  items: StoreReleaseItem[];
  sources: Record<string, { ok: boolean; count: number; fetchedAt?: string; error?: string }>;
}

// Firestore nie przyjmuje `undefined`
function withoutUndefined(item: StoreReleaseItem): StoreReleaseItem {
  return Object.fromEntries(
    Object.entries(item).filter(([, value]) => value !== undefined),
  ) as unknown as StoreReleaseItem;
}

export const syncStoreReleases = onSchedule(
  {
    schedule: 'every day 05:00',
    timeZone: 'Europe/Warsaw',
    region: 'europe-west1',
    memory: '256MiB',
    timeoutSeconds: 300,
    retryCount: 1,
  },
  async () => {
    const docRef = getFirestore().doc('storeReleases/latest');
    const previous = (await docRef.get()).data() as StoreReleasesDoc | undefined;
    const now = new Date();
    const today = now.toISOString().slice(0, 10);

    const items: StoreReleaseItem[] = [];
    const sources: StoreReleasesDoc['sources'] = {};
    for (const [store, fetchReleases] of Object.entries(STORE_FETCHERS) as [StoreId, (typeof STORE_FETCHERS)[StoreId]][]) {
      try {
        const storeItems = await fetchReleases(today);
        if (!storeItems.length) {
          // Kalendarz sklepu nigdy nie jest pusty — najpewniej zmienił się szablon strony
          throw new Error('Parser nie znalazł żadnych premier');
        }
        items.push(...storeItems);
        sources[store] = { ok: true, count: storeItems.length, fetchedAt: now.toISOString() };
      } catch (error) {
        console.error(`Store releases fetch error (${store}):`, error);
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

    const payload: StoreReleasesDoc = {
      fetchedAt: now.toISOString(),
      items: items.map(withoutUndefined),
      sources: JSON.parse(JSON.stringify(sources)),
    };
    await docRef.set(payload);
    console.log('Store releases synced:', JSON.stringify(payload.sources));
  }
);
