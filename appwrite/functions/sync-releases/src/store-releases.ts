/**
 * Premiery wydań pudełkowych na Nintendo Switch / Switch 2 pobierane z kalendarzy sklepów
 * (perfectblue.pl, ultima.pl). Strony nie mają API, więc parsujemy HTML — w razie zmiany
 * szablonu sklepu parser zwróci pustą listę lub błąd, a poprzednie dane zostaną zachowane.
 */

export type StoreId = 'perfectblue' | 'ultima';

export interface StoreReleaseItem {
  id: string;
  store: StoreId;
  storeName: string;
  title: string;
  platform: 'switch' | 'switch2';
  releaseDate: string;
  url: string;
  coverUrl?: string;
  price?: string;
}

export const STORE_NAMES: Record<StoreId, string> = {
  perfectblue: 'Perfect Blue',
  ultima: 'Ultima',
};

const PERFECTBLUE_CALENDAR_URL = 'https://perfectblue.pl/kalendarz-premier/';
const ULTIMA_SITE_URL = 'https://www.ultima.pl';
const ULTIMA_CALENDAR_PATHS = ['/kalendarz-premier/nintendo-switch', '/kalendarz-premier/nintendo-switch-2'];
// Perfect Blue pokazuje jeden miesiąc na stronę; zapowiedzi sięgają zwykle ok. roku w przód
const PERFECTBLUE_MONTHS_AHEAD = 18;
const FETCH_TIMEOUT_MS = 20000;

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ',
  oacute: 'ó', Oacute: 'Ó', eacute: 'é', Eacute: 'É', aacute: 'á', uuml: 'ü', ouml: 'ö', auml: 'ä',
  ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“',
  trade: '™', reg: '®', copy: '©',
};

export function decodeHtml(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (match, name: string) => NAMED_ENTITIES[name] ?? match)
    .replace(/\s+/g, ' ')
    .trim();
}

function slugFromUrl(url: string): string {
  return url.replace(/\/+$/, '').split('/').pop() ?? url;
}

function addMonths(month: string, offset: number): string {
  const [year, monthIndex] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, monthIndex - 1 + offset, 1));
  return date.toISOString().slice(0, 7);
}

// "Gra Nintendo Switch 2 Xenoblade Chronicles 3", "Gra Nintendo Switch / Switch 2 / Hollow Knight"
const PERFECTBLUE_TITLE_PATTERN = /^Gra\s+(?:Nintendo\s+)?Switch(\s*\/\s*Switch)?(\s*2)?\s*\/?\s*(.+)$/i;

export function parsePerfectBlueMonth(html: string): StoreReleaseItem[] {
  const month = html.match(/class="pb-cal"[^>]*data-month="(\d{4}-\d{2})"/)?.[1];
  if (!month) {
    throw new Error('Perfect Blue: nie znaleziono kalendarza na stronie');
  }

  const items: StoreReleaseItem[] = [];
  const daySections = html.split(/<li id="pb-cal-d(?=\d)/).slice(1);
  for (const section of daySections) {
    const day = section.match(/^(\d{1,2})"/)?.[1];
    if (!day) {
      continue;
    }
    const releaseDate = `${month}-${day.padStart(2, '0')}`;
    const itemPattern =
      /<a class="pb-cal__item" href="([^"]+)">([\s\S]*?)<span class="pb-cal__meta"><span>([^<]*)<\/span>([\s\S]*?)<\/a>/g;
    for (const match of section.matchAll(itemPattern)) {
      const [, url, imageHtml, rawTitle, priceHtml] = match;
      const titleMatch = decodeHtml(rawTitle).match(PERFECTBLUE_TITLE_PATTERN);
      if (!titleMatch) {
        continue; // gra na inną platformę
      }
      const [, bothPlatforms, isSwitch2, rest] = titleMatch;
      const title = rest.replace(/\s*\/\s*Edycja Standardowa$/i, '').trim();
      const platform = isSwitch2 || bothPlatforms ? 'switch2' : 'switch';
      const price = priceHtml.match(/<bdi>([\d\s,.]+)/)?.[1]?.trim();
      items.push({
        id: `perfectblue-${slugFromUrl(url)}`,
        store: 'perfectblue',
        storeName: STORE_NAMES.perfectblue,
        title,
        platform,
        releaseDate,
        url,
        coverUrl: imageHtml.match(/\ssrc="([^"]+)"/)?.[1],
        price: price ? `${price} zł` : undefined,
      });
    }
  }
  return items;
}

export function parseUltimaCalendar(html: string): StoreReleaseItem[] {
  const items: StoreReleaseItem[] = [];
  const boxes = html.split('product-box-container').slice(1);
  for (const box of boxes) {
    const link = box.match(/<a href="(\/ct\/(nintendo-switch(?:-2)?)\/gry\/[^"]+)" class="title-small">([^<]*)<\/a>/);
    const date = box.match(/Premiera (\d{2})\/(\d{2})\/(\d{4})/);
    if (!link || !date) {
      continue; // akcesoria, amiibo, konsole lub brak daty
    }
    const [, path, category, rawTitle] = link;
    const [, day, month, year] = date;
    const title = decodeHtml(rawTitle).replace(/\s+NS2?$/, '');
    const price = box.match(/class="product-price">\s*<div>(\d+)<\/div><div>(\d{2})/);
    items.push({
      id: `ultima-${slugFromUrl(path)}`,
      store: 'ultima',
      storeName: STORE_NAMES.ultima,
      title,
      platform: category === 'nintendo-switch-2' ? 'switch2' : 'switch',
      releaseDate: `${year}-${month}-${day}`,
      url: `${ULTIMA_SITE_URL}${path}`,
      coverUrl: box.match(/<img data-src="([^"]+)"/)?.[1],
      price: price ? `${price[1]},${price[2]} zł` : undefined,
    });
  }
  return items;
}

async function fetchHtml(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`${url} responded with HTTP ${response.status}`);
  }
  return response.text();
}

function uniqueById(items: StoreReleaseItem[]): StoreReleaseItem[] {
  return [...new Map(items.map((item) => [item.id, item])).values()];
}

export async function fetchPerfectBlueReleases(today: string): Promise<StoreReleaseItem[]> {
  const currentMonth = today.slice(0, 7);
  const items: StoreReleaseItem[] = [];
  // Kolejno, żeby nie obciążać sklepu kilkunastoma równoległymi zapytaniami
  for (let offset = 0; offset < PERFECTBLUE_MONTHS_AHEAD; offset++) {
    const month = addMonths(currentMonth, offset);
    const html = await fetchHtml(`${PERFECTBLUE_CALENDAR_URL}?pbm=${month}`);
    items.push(...parsePerfectBlueMonth(html));
  }
  return uniqueById(items.filter((item) => item.releaseDate >= today));
}

export async function fetchUltimaReleases(today: string): Promise<StoreReleaseItem[]> {
  const items: StoreReleaseItem[] = [];
  for (const calendarPath of ULTIMA_CALENDAR_PATHS) {
    items.push(...parseUltimaCalendar(await fetchHtml(`${ULTIMA_SITE_URL}${calendarPath}`)));
  }
  return uniqueById(items.filter((item) => item.releaseDate >= today));
}
