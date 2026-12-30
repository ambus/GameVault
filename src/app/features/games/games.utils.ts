import { Game } from './games.types';
import { GAME_FORM_FIELDS } from './schema/games-form.schema';
import { parsePlatformPrices } from './schema/platform-prices';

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

/** Wiersz tabeli `games`: ceny jako JSON i stara kolumna z jedną platformą */
type GameRow = Game & { platform?: string | null; platformPrices?: unknown };

/**
 * Zamienia wiersz z bazy na grę. Starsze gry mają tylko kolumnę `platform` i jedną cenę: gra dostaje
 * listę z tą platformą, a cena należy do niej, nawet jeśli później doszły kolejne platformy.
 */
export function fromGameRow(row: GameRow): Game {
  const { platform, platformPrices, ...game } = row;
  const platforms = game.platforms?.length ? game.platforms : platform ? [platform] : [];
  const pricedPlatform = platform && platforms.includes(platform) ? platform : platforms[0];
  const singlePrice =
    typeof game.purchasePrice === 'number' && pricedPlatform
      ? { [pricedPlatform]: game.purchasePrice }
      : undefined;
  return {
    ...game,
    platforms,
    platformPrices: parsePlatformPrices(platformPrices as string | null) ?? singlePrice,
  };
}

/** Dane do zapisu w tabeli; `undefined` dalej oznacza „bez zmian”, a `null` czyści kolumnę. */
export function toGameRow(game: Partial<Game>): Record<string, unknown> {
  const { platformPrices } = game;
  return platformPrices ? { ...game, platformPrices: JSON.stringify(platformPrices) } : { ...game };
}
