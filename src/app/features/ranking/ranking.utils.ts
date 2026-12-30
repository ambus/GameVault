import { formatDisplayDateNumeric, parseIsoDateToLocalDate } from '../../core/utils/date.utils';
import { Game } from '../games/games.types';

export type RankingDateField = 'completionDate' | 'purchaseDate' | 'releaseDate';

export type RankingPeriodMode = 'all-time' | 'year' | 'range';

export interface RankingFilters {
  dateField: RankingDateField;
  periodMode: RankingPeriodMode;
  year: number | null;
  rangeStart: Date | null;
  rangeEnd: Date | null;
  platform: string | null;
  genre: string | null;
}

export interface RankedGame {
  position: number;
  game: Game;
  rating: number;
  dateLabel: string;
}

export interface RankingResult {
  ranked: RankedGame[];
  unratedCount: number;
  /** Ocenione gry pominięte, bo nie mają daty, według której wybierany jest okres */
  undatedCount: number;
}

/**
 * Zwraca ocenę gry, jeśli jest poprawną liczbą większą od zera.
 */
export function getGameRating(game: Game): number | null {
  const rating = game['rating'];
  return typeof rating === 'number' && !isNaN(rating) && rating > 0 ? rating : null;
}

/**
 * Zwraca datę gry dla wybranego pola jako lokalny obiekt Date.
 */
export function getGameDate(game: Game, dateField: RankingDateField): Date | null {
  return parseIsoDateToLocalDate(game[dateField]);
}

/**
 * Zwraca unikalne lata (malejąco), w których gry mają datę w wybranym polu.
 */
export function getAvailableYears(games: Game[], dateField: RankingDateField): number[] {
  const years = new Set<number>();
  games.forEach((game) => {
    const date = getGameDate(game, dateField);
    if (date) {
      years.add(date.getFullYear());
    }
  });
  return Array.from(years).sort((a, b) => b - a);
}

/**
 * Zwraca najnowszy rok z ocenioną grą, a gdy takiego nie ma – najnowszy dostępny.
 * Sam najnowszy rok nie wystarczy: data premiery preorderu jest w przyszłości.
 */
export function getDefaultYear(games: Game[], dateField: RankingDateField): number | null {
  const ratedGames = games.filter((game) => getGameRating(game) !== null);
  return (
    getAvailableYears(ratedGames, dateField)[0] ?? getAvailableYears(games, dateField)[0] ?? null
  );
}

/**
 * Zwraca unikalne, posortowane alfabetycznie wartości tekstowego pola gry.
 */
export function getUniqueValues(games: Game[], field: 'platforms' | 'genre'): string[] {
  const values = games.flatMap((game) => game[field] ?? []).map((value) => value.trim());
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b, 'pl'));
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/**
 * Sprawdza, czy gra mieści się w wybranym okresie (rok lub zakres dat, granice włącznie).
 * W trybie "cały czas" data nie jest wymagana.
 */
export function matchesPeriod(game: Game, filters: RankingFilters): boolean {
  const { periodMode, dateField, year, rangeStart, rangeEnd } = filters;

  if (periodMode === 'all-time') {
    return true;
  }

  const date = getGameDate(game, dateField);
  if (!date) {
    return false;
  }

  if (periodMode === 'year') {
    return year === null || date.getFullYear() === year;
  }

  const time = startOfDay(date);
  const matchesStart = !rangeStart || time >= startOfDay(rangeStart);
  const matchesEnd = !rangeEnd || time <= startOfDay(rangeEnd);
  return matchesStart && matchesEnd;
}

function matchesText(value: unknown, expected: string | null): boolean {
  return !expected || String(value ?? '').toLowerCase() === expected.toLowerCase();
}

/**
 * Buduje ranking gier: filtruje po okresie, platformie i gatunku, a następnie
 * sortuje malejąco po ocenie (remis: dłuższy czas gry, potem nazwa).
 * Gry z identyczną oceną dzielą miejsce (ranking 1, 1, 3).
 */
export function buildRanking(games: Game[], filters: RankingFilters): RankingResult {
  const matching = games.filter(
    (game) =>
      (!filters.platform ||
        (game.platforms ?? []).some((platform) => matchesText(platform, filters.platform))) &&
      matchesText(game['genre'], filters.genre),
  );
  const inScope = matching.filter((game) => matchesPeriod(game, filters));
  const undated =
    filters.periodMode === 'all-time'
      ? []
      : matching.filter(
          (game) => getGameRating(game) !== null && !getGameDate(game, filters.dateField),
        );

  const rated = inScope
    .map((game) => ({ game, rating: getGameRating(game) }))
    .filter((entry): entry is { game: Game; rating: number } => entry.rating !== null);

  const sorted = [...rated].sort((a, b) => {
    if (b.rating !== a.rating) {
      return b.rating - a.rating;
    }
    const playtimeA = typeof a.game['playtime'] === 'number' ? a.game['playtime'] : 0;
    const playtimeB = typeof b.game['playtime'] === 'number' ? b.game['playtime'] : 0;
    if (playtimeB !== playtimeA) {
      return playtimeB - playtimeA;
    }
    return String(a.game['name'] ?? '').localeCompare(String(b.game['name'] ?? ''), 'pl');
  });

  // Pierwsze wystąpienie danej oceny wyznacza wspólne miejsce dla remisów
  const firstPositionByRating = new Map<number, number>();
  sorted.forEach((entry, index) => {
    if (!firstPositionByRating.has(entry.rating)) {
      firstPositionByRating.set(entry.rating, index + 1);
    }
  });

  const ranked = sorted.map(
    (entry): RankedGame => ({
      position: firstPositionByRating.get(entry.rating) ?? 0,
      game: entry.game,
      rating: entry.rating,
      dateLabel: formatDisplayDateNumeric(entry.game[filters.dateField]) || '-',
    }),
  );

  return {
    ranked,
    unratedCount: inScope.length - rated.length,
    undatedCount: undated.length,
  };
}
