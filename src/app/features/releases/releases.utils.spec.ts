import {
  CalendarFilters,
  NintendoReleaseItem,
  PhysicalRelease,
  StoreReleaseItem,
} from './releases.types';
import {
  buildCalendar,
  filterEntries,
  getDatePrecision,
  normalizeTitle,
  toCalendarEntries,
} from './releases.utils';

const nintendoItems: NintendoReleaseItem[] = [
  {
    id: 'nintendo-eu-1',
    title: 'Spirit Crossing',
    platform: 'switch2',
    releaseDate: '2026-11-16',
    publisher: 'Spry Fox',
    coverUrl: 'https://example.com/spirit.jpg',
    hasPhysical: false,
  },
  {
    id: 'nintendo-eu-2',
    title: 'Professor Layton and the New World of Steam',
    platform: 'switch',
    releaseDate: '2026-12-10',
    hasPhysical: true,
  },
  { id: 'nintendo-eu-3', title: 'Year Game', platform: 'switch', releaseDate: '2027-12-31', hasPhysical: false },
  { id: 'nintendo-eu-4', title: 'Mystery Game', platform: 'switch2', releaseDate: '2050-12-31', hasPhysical: false },
  { id: 'nintendo-eu-5', title: 'Old Game', platform: 'switch', releaseDate: '2026-11-01', hasPhysical: false },
];

const physicalReleases: PhysicalRelease[] = [
  {
    id: 'abc',
    title: 'Spirit Crossing',
    platform: 'switch2',
    releaseDate: '2026-12-10',
    edition: 'Kolekcjonerska',
    store: 'Limited Run',
    nintendoId: 'nintendo-eu-1',
  },
];

const baseFilters: CalendarFilters = {
  platform: null,
  kind: null,
  watchedOnly: false,
  query: '',
  today: '2026-11-15',
};

describe('releases.utils', () => {
  it('getDatePrecision rozpoznaje zaślepki dat Nintendo', () => {
    expect(getDatePrecision('2026-11-16')).toBe('day');
    expect(getDatePrecision('2027-12-31')).toBe('year');
    expect(getDatePrecision('2050-12-31')).toBe('tba');
  });

  it('normalizeTitle pomija znaki towarowe i dopisek Switch 2 Edition', () => {
    expect(normalizeTitle('Reverie in the Moonlight – Nintendo Switch™ 2 Edition')).toBe(
      'reverie in the moonlight',
    );
    expect(normalizeTitle('Pokémon™ Legends: Z-A')).toBe('pokémon legends z a');
  });

  describe('toCalendarEntries', () => {
    it('łączy premiery z wydaniami pudełkowymi i oznacza gry z kolekcji', () => {
      // Act
      const entries = toCalendarEntries(
        nintendoItems,
        physicalReleases,
        new Set([normalizeTitle('Spirit Crossing')]),
      );
      const physical = entries.find((entry) => entry.kind === 'physical');

      // Assert
      expect(entries).toHaveLength(6);
      expect(physical?.coverUrl).toBe('https://example.com/spirit.jpg');
      expect(physical?.meta).toBe('Kolekcjonerska · Limited Run');
      expect(physical?.inCollection).toBe(true);
      expect(entries.find((entry) => entry.key === 'nintendo-eu-2')?.inCollection).toBe(false);
    });

    it('dodaje wydania ze sklepów i łączy je z premierą Nintendo o tym samym tytule', () => {
      // Arrange
      const storeItems: StoreReleaseItem[] = [
        {
          id: 'ultima-spirit-crossing',
          store: 'ultima',
          storeName: 'Ultima',
          title: 'Spirit Crossing',
          platform: 'switch2',
          releaseDate: '2026-12-05',
          url: 'https://www.ultima.pl/ct/spirit-crossing',
          price: '189,90 zł',
        },
        {
          id: 'perfectblue-indie',
          store: 'perfectblue',
          storeName: 'Perfect Blue',
          title: 'Indie Collector',
          platform: 'switch',
          releaseDate: '2026-12-31',
          url: 'https://perfectblue.pl/produkt/indie',
          coverUrl: 'https://example.com/indie.jpg',
        },
      ];

      // Act
      const entries = toCalendarEntries(
        nintendoItems,
        [],
        new Set(),
        new Set(['nintendo-eu-1']),
        storeItems,
      );
      const linked = entries.find((entry) => entry.key === 'store-ultima-spirit-crossing');
      const standalone = entries.find((entry) => entry.key === 'store-perfectblue-indie');

      // Assert
      expect(linked).toMatchObject({
        kind: 'physical',
        meta: 'Ultima · 189,90 zł',
        coverUrl: 'https://example.com/spirit.jpg',
        nintendoId: 'nintendo-eu-1',
        watchKey: 'nintendo-eu-1',
        isWatched: true,
        precision: 'day',
      });
      expect(linked?.physicalReleaseId).toBeUndefined();
      expect(standalone).toMatchObject({
        watchKey: 'store-perfectblue-indie',
        isWatched: false,
        precision: 'year',
        coverUrl: 'https://example.com/indie.jpg',
      });
    });
  });

  describe('filterEntries', () => {
    const entries = toCalendarEntries(nintendoItems, physicalReleases, new Set());

    it('pomija pozycje sprzed dzisiejszej daty', () => {
      const keys = filterEntries(entries, baseFilters).map((entry) => entry.key);
      expect(keys).not.toContain('nintendo-eu-5');
    });

    it('filtr "Wydania pudełkowe" obejmuje też premiery z wersją fizyczną od Nintendo', () => {
      // Arrange
      const filters: CalendarFilters = { ...baseFilters, kind: 'physical' };

      // Act
      const keys = filterEntries(entries, filters).map((entry) => entry.key);

      // Assert
      expect(keys).toEqual(['nintendo-eu-2', 'physical-abc']);
    });

    it('filtruje po platformie i tytule', () => {
      // Arrange
      const filters: CalendarFilters = { ...baseFilters, platform: 'switch2', query: 'spirit' };

      // Act
      const keys = filterEntries(entries, filters).map((entry) => entry.key);

      // Assert
      expect(keys).toEqual(['nintendo-eu-1', 'physical-abc']);
    });
  });

  describe('obserwowanie', () => {
    it('pudełko powiązane z premierą dzieli z nią obserwację', () => {
      // Act
      const entries = toCalendarEntries(
        nintendoItems,
        physicalReleases,
        new Set(),
        new Set(['nintendo-eu-1']),
      );
      const watched = entries.filter((entry) => entry.isWatched).map((entry) => entry.key);

      // Assert
      expect(watched).toEqual(['nintendo-eu-1', 'physical-abc']);
    });

    it('pudełko bez powiązania z Nintendo ma własny klucz obserwacji', () => {
      // Arrange
      const standalone: PhysicalRelease = {
        id: 'xyz',
        title: 'Indie Box',
        platform: 'switch',
        releaseDate: '2026-12-01',
      };

      // Act
      const [entry] = toCalendarEntries([], [standalone], new Set(), new Set(['physical-xyz']));

      // Assert
      expect(entry.watchKey).toBe('physical-xyz');
      expect(entry.isWatched).toBe(true);
    });

    it('filtr "Tylko obserwowane" zostawia wyłącznie obserwowane pozycje', () => {
      // Arrange
      const entries = toCalendarEntries(nintendoItems, [], new Set(), new Set(['nintendo-eu-2']));

      // Act
      const keys = filterEntries(entries, { ...baseFilters, watchedOnly: true }).map(
        (entry) => entry.key,
      );

      // Assert
      expect(keys).toEqual(['nintendo-eu-2']);
    });
  });

  describe('buildCalendar', () => {
    it('grupuje po miesiącach i dniach, a daty niepotwierdzone odkłada osobno', () => {
      // Arrange
      const entries = filterEntries(
        toCalendarEntries(nintendoItems, physicalReleases, new Set()),
        baseFilters,
      );

      // Act
      const calendar = buildCalendar(entries, '2026-11-16');

      // Assert
      expect(calendar.total).toBe(5);
      expect(calendar.months.map((month) => month.key)).toEqual(['2026-11', '2026-12']);
      expect(calendar.months[0].label).toBe('Listopad 2026');
      expect(calendar.months[0].days[0].isToday).toBe(true);
      expect(calendar.months[1].days).toHaveLength(1);
      expect(calendar.months[1].days[0].entries.map((entry) => entry.kind)).toEqual([
        'game',
        'physical',
      ]);
      expect(calendar.undated.map((item) => item.dateLabel)).toEqual(['2027 r.', 'Do ustalenia']);
    });
  });
});
