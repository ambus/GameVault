import { Game } from '../games/games.types';
import {
  RankingFilters,
  buildRanking,
  getAvailableYears,
  getDefaultYear,
  getUniqueValues,
  matchesPeriod,
} from './ranking.utils';

const baseFilters: RankingFilters = {
  dateField: 'completionDate',
  periodMode: 'all-time',
  year: null,
  rangeStart: null,
  rangeEnd: null,
  platform: null,
  genre: null,
};

const games: Game[] = [
  { id: '1', name: 'Alpha', rating: 9, completionDate: '2025-03-10', platforms: ['PS5', 'PC'], genre: 'RPG' },
  { id: '2', name: 'Beta', rating: 7, completionDate: '2025-12-31', platforms: ['PC'], genre: 'FPS' },
  { id: '3', name: 'Gamma', rating: 9, completionDate: '2024-06-01', platforms: ['PS5'], playtime: 80 },
  { id: '4', name: 'Delta', completionDate: '2025-05-05', platforms: ['PC'] },
  { id: '5', name: 'Epsilon', rating: 10, purchaseDate: '2025-01-15', platforms: ['Switch'] },
];

describe('ranking.utils', () => {
  describe('buildRanking', () => {
    it('sortuje malejąco po ocenie i pomija gry bez oceny', () => {
      // Act
      const result = buildRanking(games, baseFilters);

      // Assert
      expect(result.ranked.map((entry) => entry.game.id)).toEqual(['5', '3', '1', '2']);
      expect(result.unratedCount).toBe(1);
    });

    it('przypisuje to samo miejsce grom z identyczną oceną', () => {
      // Act
      const positions = buildRanking(games, baseFilters).ranked.map((entry) => entry.position);

      // Assert
      expect(positions).toEqual([1, 2, 2, 4]);
    });

    it('filtruje po roku dla wybranego pola daty', () => {
      // Arrange
      const filters: RankingFilters = { ...baseFilters, periodMode: 'year', year: 2025 };

      // Act
      const result = buildRanking(games, filters);

      // Assert
      expect(result.ranked.map((entry) => entry.game.id)).toEqual(['1', '2']);
      expect(result.unratedCount).toBe(1);
    });

    it('filtruje po zakresie dat włącznie z granicami', () => {
      // Arrange
      const filters: RankingFilters = {
        ...baseFilters,
        periodMode: 'range',
        rangeStart: new Date(2025, 2, 10),
        rangeEnd: new Date(2025, 11, 31),
      };

      // Act
      const result = buildRanking(games, filters);

      // Assert
      expect(result.ranked.map((entry) => entry.game.id)).toEqual(['1', '2']);
    });

    it('filtruje po platformie i gatunku bez rozróżniania wielkości liter', () => {
      // Arrange
      const filters: RankingFilters = { ...baseFilters, platform: 'ps5', genre: 'rpg' };

      // Act
      const result = buildRanking(games, filters);

      // Assert
      expect(result.ranked.map((entry) => entry.game.id)).toEqual(['1']);
    });

    it('uwzględnia grę z kilku platform w rankingu każdej z nich', () => {
      const idsFor = (platform: string): string[] =>
        buildRanking(games, { ...baseFilters, platform }).ranked.map((entry) => entry.game.id);

      expect(idsFor('PS5')).toEqual(['3', '1']);
      expect(idsFor('PC')).toEqual(['1', '2']);
    });

    it('formatuje datę wybranego pola jako etykietę', () => {
      // Arrange
      const filters: RankingFilters = { ...baseFilters, dateField: 'purchaseDate' };

      // Act
      const [first, second] = buildRanking(games, filters).ranked;

      // Assert
      expect(first.dateLabel).toBe('15.01.2025');
      expect(second.dateLabel).toBe('-');
    });
  });

  describe('ranking według daty premiery', () => {
    const released: Game[] = [
      { id: 'a', name: 'Port', rating: 8, releaseDate: '2024-10-01', completionDate: '2026-02-01' },
      { id: 'b', name: 'Nowość', rating: 9, releaseDate: '2024-01-20', completionDate: '2025-01-01' },
      { id: 'c', name: 'Bez daty', rating: 10, completionDate: '2024-05-05' },
      { id: 'd', name: 'Preorder', releaseDate: '2027-03-01' },
    ];
    const filters: RankingFilters = {
      ...baseFilters,
      dateField: 'releaseDate',
      periodMode: 'year',
      year: 2024,
    };

    it('wybiera gry po roku premiery, a nie ukończenia, i liczy ocenione gry bez daty', () => {
      // Act
      const result = buildRanking(released, filters);

      // Assert
      expect(result.ranked.map((entry) => entry.game.id)).toEqual(['b', 'a']);
      expect(result.ranked[0].dateLabel).toBe('20.01.2024');
      expect(result.undatedCount).toBe(1);
    });

    it('nie liczy gier bez daty w trybie "cały czas"', () => {
      const result = buildRanking(released, { ...filters, periodMode: 'all-time' });

      expect(result.ranked.length).toBe(3);
      expect(result.undatedCount).toBe(0);
    });

    it('domyślnie wybiera najnowszy rok z ocenioną grą, a nie rok preorderu', () => {
      expect(getDefaultYear(released, 'releaseDate')).toBe(2024);
      expect(getDefaultYear([released[3]], 'releaseDate')).toBe(2027);
      expect(getDefaultYear([], 'releaseDate')).toBeNull();
    });
  });

  describe('matchesPeriod', () => {
    it('w zakresie bez daty końcowej uwzględnia wszystko od daty początkowej', () => {
      // Arrange
      const filters: RankingFilters = {
        ...baseFilters,
        periodMode: 'range',
        rangeStart: new Date(2025, 11, 31),
      };

      // Act & Assert
      expect(matchesPeriod(games[1], filters)).toBe(true);
      expect(matchesPeriod(games[0], filters)).toBe(false);
    });

    it('odrzuca gry bez daty poza trybem "cały czas"', () => {
      // Arrange
      const filters: RankingFilters = { ...baseFilters, periodMode: 'year', year: 2025 };

      // Act & Assert
      expect(matchesPeriod(games[4], filters)).toBe(false);
    });
  });

  it('getAvailableYears zwraca unikalne lata malejąco', () => {
    expect(getAvailableYears(games, 'completionDate')).toEqual([2025, 2024]);
  });

  it('getUniqueValues zwraca posortowane unikalne wartości', () => {
    expect(getUniqueValues(games, 'platforms')).toEqual(['PC', 'PS5', 'Switch']);
  });
});
