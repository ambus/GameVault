import { Game } from './games.types';
import { GAME_FORM_FIELDS } from './schema/games-form.schema';
import { parsePlatformDates, parsePlatformPrices } from './schema/platform-purchases';

/** Czytelne nazwy wartości pola z formularza gry; nieznaną wartość zwraca bez zmian. */
function createLabelLookup(fieldName: string): (value: unknown) => string {
  const options = GAME_FORM_FIELDS.find((field) => field.name === fieldName)?.options ?? [];
  const labels = new Map(options.map(({ label, value }) => [String(value), label]));
  return (value) => {
    const key = String(value ?? '');
    return labels.get(key) ?? key;
  };
}

export const getStatusLabel = createLabelLookup('status');
export const getVersionLabel = createLabelLookup('version');
export const getStoreLabel = createLabelLookup('digitalStore');

/** Brak statusu = dane sprzed statusów, wtedy o ukończeniu mówi data. */
export function isCompleted(game: Pick<Game, 'status' | 'completionDate'>): boolean {
  return game.status === 'completed' || (!game.status && Boolean(game.completionDate));
}

/** Wiersz tabeli `games`: ceny i daty zakupu jako JSON oraz stara kolumna z jedną platformą */
type GameRow = Game & {
  platform?: string | null;
  platformPrices?: unknown;
  platformPurchaseDates?: unknown;
};

/**
 * Zamienia wiersz z bazy na grę. Starsze gry mają tylko kolumnę `platform`, jedną cenę i datę zakupu:
 * gra dostaje listę z tą platformą, a cena i data należą do niej, nawet jeśli później doszły kolejne.
 */
export function fromGameRow(row: GameRow): Game {
  const { platform, platformPrices, platformPurchaseDates, ...game } = row;
  const platforms = game.platforms?.length ? game.platforms : platform ? [platform] : [];
  const originalPlatform = platform && platforms.includes(platform) ? platform : platforms[0];
  const singlePrice =
    typeof game.purchasePrice === 'number' && originalPlatform
      ? { [originalPlatform]: game.purchasePrice }
      : undefined;
  const singleDate =
    game.purchaseDate && !game.isBorrowedFrom && originalPlatform
      ? { [originalPlatform]: game.purchaseDate }
      : undefined;
  return {
    ...game,
    platforms,
    platformPrices: parsePlatformPrices(platformPrices) ?? singlePrice,
    platformPurchaseDates: parsePlatformDates(platformPurchaseDates) ?? singleDate,
  };
}

/** Dane do zapisu w tabeli; `undefined` dalej oznacza „bez zmian”, a `null` czyści kolumnę. */
export function toGameRow(game: Partial<Game>): Record<string, unknown> {
  const row: Record<string, unknown> = { ...game };
  for (const column of ['platformPrices', 'platformPurchaseDates'] as const) {
    if (game[column]) {
      row[column] = JSON.stringify(game[column]);
    }
  }
  return row;
}
