export type ReleasePlatform = 'switch' | 'switch2';

export type CalendarEntryKind = 'game' | 'physical';

export type DatePrecision = 'day' | 'year' | 'tba';

/** Pozycja zwracana przez funkcję `/api/releases` (źródło: Nintendo Europe). */
export interface NintendoReleaseItem {
  id: string;
  title: string;
  platform: ReleasePlatform;
  releaseDate: string;
  publisher?: string;
  coverUrl?: string;
  url?: string;
  hasPhysical: boolean;
}

export interface ReleasesPayload {
  source: string;
  fetchedAt: string;
  items: NintendoReleaseItem[];
}

/** Ręcznie dodane wydanie pudełkowe (Firestore, kolekcja `physicalReleases`). */
export interface PhysicalRelease {
  id: string;
  title: string;
  platform: ReleasePlatform;
  releaseDate: string;
  edition?: string;
  store?: string;
  link?: string;
  note?: string;
  nintendoId?: string;
}

export type PhysicalReleaseDraft = Omit<PhysicalRelease, 'id'>;

/** Wydanie pudełkowe z kalendarza sklepu (Firestore, dokument `storeReleases/latest`). */
export interface StoreReleaseItem {
  id: string;
  store: 'perfectblue' | 'ultima';
  storeName: string;
  title: string;
  platform: ReleasePlatform;
  releaseDate: string;
  url: string;
  coverUrl?: string;
  price?: string;
}

export interface StoreReleasesSnapshot {
  fetchedAt: string;
  items: StoreReleaseItem[];
}

/** Obserwowana gra (Firestore, kolekcja `watchedReleases`, ID dokumentu = `watchKey`). */
export interface WatchedRelease {
  watchKey: string;
  title: string;
  platform: ReleasePlatform;
  createdAt: string;
}

export interface CalendarEntry {
  key: string;
  kind: CalendarEntryKind;
  title: string;
  platform: ReleasePlatform;
  platformLabel: string;
  releaseDate: string;
  precision: DatePrecision;
  publisher?: string;
  coverUrl?: string;
  url?: string;
  hasPhysicalVersion: boolean;
  edition?: string;
  store?: string;
  note?: string;
  /** Wydawca / edycja / sklep złączone do wyświetlenia. */
  meta?: string;
  nintendoId?: string;
  physicalReleaseId?: string;
  inCollection: boolean;
  /** Klucz obserwacji: ID gry z Nintendo (wspólny z jej wydaniami pudełkowymi) lub klucz pozycji. */
  watchKey: string;
  isWatched: boolean;
}

export interface CalendarDay {
  isoDate: string;
  dayLabel: string;
  weekdayLabel: string;
  isToday: boolean;
  entries: CalendarEntry[];
}

export interface CalendarMonth {
  key: string;
  label: string;
  count: number;
  days: CalendarDay[];
}

export interface UndatedEntry {
  entry: CalendarEntry;
  dateLabel: string;
}

export interface CalendarView {
  months: CalendarMonth[];
  undated: UndatedEntry[];
  total: number;
}

export interface CalendarFilters {
  platform: ReleasePlatform | null;
  kind: CalendarEntryKind | null;
  watchedOnly: boolean;
  query: string;
  today: string;
}

export const PLATFORM_LABELS: Record<ReleasePlatform, string> = {
  switch: 'Switch',
  switch2: 'Switch 2',
};
