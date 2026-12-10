/**
 * Publiczna (nieoficjalna) wyszukiwarka gier Nintendo Europe. Przeglądarka nie może jej
 * wołać (CORS), dlatego korzystają z niej tylko funkcje.
 */

const NINTENDO_EU_SEARCH_URL = 'https://searching.nintendo-europe.com/en/select';
const NINTENDO_EU_SITE_URL = 'https://www.nintendo.com';
const SEARCH_TIMEOUT_MS = 20000;

export type SwitchPlatform = 'switch' | 'switch2';

export interface NintendoEuDoc {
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

export function toSwitchPlatform(systemNames: string[] | undefined): SwitchPlatform | null {
  const names = systemNames ?? [];
  if (names.includes('Nintendo Switch 2')) {
    return 'switch2';
  }
  if (names.includes('Nintendo Switch')) {
    return 'switch';
  }
  return null;
}

/** Data premiery `YYYY-MM-DD`; gry bez daty Nintendo oznacza odległą zaślepką (np. 2050-12-31). */
export function getReleaseDate(doc: NintendoEuDoc): string | undefined {
  return doc.dates_released_dts?.[0]?.slice(0, 10);
}

export function getPageUrl(doc: NintendoEuDoc): string | undefined {
  return doc.url ? `${NINTENDO_EU_SITE_URL}${doc.url}` : undefined;
}

/** Gry (bez DLC) na Switcha i Switcha 2 spełniające dodatkowe parametry zapytania. */
export async function searchSwitchGames(params: URLSearchParams): Promise<NintendoEuDoc[]> {
  const query = new URLSearchParams(params);
  query.set('wt', 'json');
  query.append('fq', 'type:GAME');
  query.append('fq', 'system_type:nintendoswitch*');

  const response = await fetch(`${NINTENDO_EU_SEARCH_URL}?${query.toString()}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Nintendo EU search responded with HTTP ${response.status}`);
  }

  const body = (await response.json()) as { response?: { docs?: NintendoEuDoc[] } };
  return body.response?.docs ?? [];
}
