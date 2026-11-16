import { parseIsoDateToLocalDate } from '../../core/utils/date.utils';
import {
  CalendarDay,
  CalendarEntry,
  CalendarFilters,
  CalendarMonth,
  CalendarView,
  DatePrecision,
  NintendoReleaseItem,
  PLATFORM_LABELS,
  PhysicalRelease,
  StoreReleaseItem,
  UndatedEntry,
} from './releases.types';

// Nintendo oznacza gry bez daty odległymi zaślepkami (np. 2050-12-31)
const TBA_FROM_YEAR = 2049;

/**
 * Określa dokładność daty z Nintendo Europe: zaślepka "do ustalenia",
 * sam rok (31 grudnia) lub konkretny dzień.
 */
export function getDatePrecision(isoDate: string): DatePrecision {
  const year = Number(isoDate.slice(0, 4));
  if (!year || year >= TBA_FROM_YEAR) {
    return 'tba';
  }
  return isoDate.slice(5, 10) === '12-31' ? 'year' : 'day';
}

/**
 * Normalizuje tytuł do porównań (bez znaków ™®©, dopisku "Nintendo Switch 2 Edition", wielkości liter).
 */
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/[-–—:]?\s*nintendo switch\s*2 edition/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// Pudełko powiązane z premierą Nintendo dzieli z nią obserwację
function getPhysicalWatchKey(release: PhysicalRelease): string {
  return release.nintendoId ?? `physical-${release.id}`;
}

function joinMeta(parts: (string | undefined)[]): string | undefined {
  const meta = parts.filter((part): part is string => Boolean(part?.trim())).join(' · ');
  return meta || undefined;
}

export function toCalendarEntries(
  nintendoItems: NintendoReleaseItem[],
  physicalReleases: PhysicalRelease[],
  ownedTitles: ReadonlySet<string>,
  watchedKeys: ReadonlySet<string> = new Set(),
  storeItems: StoreReleaseItem[] = [],
): CalendarEntry[] {
  const games = nintendoItems.map(
    (item): CalendarEntry => ({
      key: item.id,
      kind: 'game',
      title: item.title,
      platform: item.platform,
      platformLabel: PLATFORM_LABELS[item.platform],
      releaseDate: item.releaseDate,
      precision: getDatePrecision(item.releaseDate),
      publisher: item.publisher,
      coverUrl: item.coverUrl,
      url: item.url,
      hasPhysicalVersion: item.hasPhysical,
      meta: joinMeta([item.publisher]),
      nintendoId: item.id,
      inCollection: ownedTitles.has(normalizeTitle(item.title)),
      watchKey: item.id,
      isWatched: watchedKeys.has(item.id),
    }),
  );

  const coverByNintendoId = new Map(nintendoItems.map((item) => [item.id, item.coverUrl]));

  const physical = physicalReleases.map(
    (release): CalendarEntry => ({
      key: `physical-${release.id}`,
      kind: 'physical',
      title: release.title,
      platform: release.platform,
      platformLabel: PLATFORM_LABELS[release.platform],
      releaseDate: release.releaseDate,
      precision: 'day',
      coverUrl: release.nintendoId ? coverByNintendoId.get(release.nintendoId) : undefined,
      url: release.link,
      hasPhysicalVersion: true,
      edition: release.edition,
      store: release.store,
      note: release.note,
      meta: joinMeta([release.edition, release.store]),
      nintendoId: release.nintendoId,
      physicalReleaseId: release.id,
      inCollection: ownedTitles.has(normalizeTitle(release.title)),
      watchKey: getPhysicalWatchKey(release),
      isWatched: watchedKeys.has(getPhysicalWatchKey(release)),
    }),
  );

  // Pozycję ze sklepu łączymy z premierą Nintendo o tym samym tytule (wspólna obserwacja, okładka)
  const nintendoByTitle = new Map(
    nintendoItems.map((item) => [`${item.platform}|${normalizeTitle(item.title)}`, item]),
  );

  const fromStores = storeItems.map((item): CalendarEntry => {
    const nintendoItem = nintendoByTitle.get(`${item.platform}|${normalizeTitle(item.title)}`);
    const watchKey = nintendoItem?.id ?? `store-${item.id}`;
    return {
      key: `store-${item.id}`,
      kind: 'physical',
      title: item.title,
      platform: item.platform,
      platformLabel: PLATFORM_LABELS[item.platform],
      releaseDate: item.releaseDate,
      // Sklepy oznaczają nieznany dzień premiery ostatnim dniem roku
      precision: getDatePrecision(item.releaseDate),
      coverUrl: item.coverUrl ?? nintendoItem?.coverUrl,
      url: item.url,
      hasPhysicalVersion: true,
      store: item.storeName,
      meta: joinMeta([item.storeName, item.price]),
      nintendoId: nintendoItem?.id,
      inCollection: ownedTitles.has(normalizeTitle(item.title)),
      watchKey,
      isWatched: watchedKeys.has(watchKey),
    };
  });

  return [...games, ...physical, ...fromStores];
}

export function filterEntries(entries: CalendarEntry[], filters: CalendarFilters): CalendarEntry[] {
  const query = normalizeTitle(filters.query);
  return entries.filter((entry) => {
    const matchesPlatform = !filters.platform || entry.platform === filters.platform;
    // "Wydania pudełkowe" obejmują też premiery, które Nintendo oznacza jako dostępne fizycznie
    const matchesKind =
      !filters.kind ||
      (filters.kind === 'physical' ? entry.hasPhysicalVersion : entry.kind === filters.kind);
    const matchesQuery = !query || normalizeTitle(entry.title).includes(query);
    const matchesWatched = !filters.watchedOnly || entry.isWatched;
    const isUpcoming = entry.releaseDate >= filters.today;
    return matchesPlatform && matchesKind && matchesQuery && matchesWatched && isUpcoming;
  });
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function compareEntries(a: CalendarEntry, b: CalendarEntry): number {
  return (
    a.releaseDate.localeCompare(b.releaseDate) ||
    a.title.localeCompare(b.title, 'pl') ||
    a.platform.localeCompare(b.platform) ||
    a.kind.localeCompare(b.kind)
  );
}

function getUndatedLabel(entry: CalendarEntry): string {
  return entry.precision === 'year' ? `${entry.releaseDate.slice(0, 4)} r.` : 'Do ustalenia';
}

/**
 * Grupuje pozycje w miesiące i dni; pozycje bez dokładnej daty trafiają do osobnej listy.
 */
export function buildCalendar(entries: CalendarEntry[], today: string): CalendarView {
  const sorted = [...entries].sort(compareEntries);
  const dated = sorted.filter((entry) => entry.precision === 'day');

  const undated = sorted
    .filter((entry) => entry.precision !== 'day')
    .map((entry): UndatedEntry => ({ entry, dateLabel: getUndatedLabel(entry) }));

  const monthsByKey = new Map<string, Map<string, CalendarEntry[]>>();
  dated.forEach((entry) => {
    const monthKey = entry.releaseDate.slice(0, 7);
    const days = monthsByKey.get(monthKey) ?? new Map<string, CalendarEntry[]>();
    days.set(entry.releaseDate, [...(days.get(entry.releaseDate) ?? []), entry]);
    monthsByKey.set(monthKey, days);
  });

  const months = Array.from(monthsByKey.entries()).map(([key, daysMap]): CalendarMonth => {
    const monthDate = parseIsoDateToLocalDate(`${key}-01`);
    const days = Array.from(daysMap.entries()).map(([isoDate, dayEntries]): CalendarDay => {
      const date = parseIsoDateToLocalDate(isoDate);
      return {
        isoDate,
        dayLabel: String(date?.getDate() ?? isoDate.slice(8, 10)),
        weekdayLabel: date?.toLocaleDateString('pl-PL', { weekday: 'short' }) ?? '',
        isToday: isoDate === today,
        entries: dayEntries,
      };
    });
    return {
      key,
      label: capitalize(
        monthDate?.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' }) ?? key,
      ),
      count: days.reduce((sum, day) => sum + day.entries.length, 0),
      days,
    };
  });

  return { months, undated, total: sorted.length };
}
