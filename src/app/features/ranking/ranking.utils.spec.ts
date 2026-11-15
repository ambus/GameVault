import { Game } from '../games/games.types';
import {
  RankingFilters,
  buildRanking,
  getAvailableYears,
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
  { id: '1', name: 'Alpha', rating: 9, completionDate: '2025-03-10', platform: 'PS5', genre: 'RPG' },
  { id: '2', name: 'Beta', rating: 7, completionDate: '2025-12-31', platform: 'PC', genre: 'FPS' },
  { id: '3', name: 'Gamma', rating: 9, completionDate: '2024-06-01', platform: 'PS5', playtime: 80 },
  { id: '4', name: 'Delta', completionDate: '2025-05-05', platform: 'PC' },
  { id: '5', name: 'Epsilon', rating: 10, purchaseDate: '2025-01-15', platform: 'Switch' },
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
    expect(getUniqueValues(games, 'platform')).toEqual(['PC', 'PS5', 'Switch']);
  });
});
