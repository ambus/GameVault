import {
  DynamicFieldConfig,
  DynamicFieldOption,
} from '../../shared/dynamic-form/dynamic-form.types';
import type { Game } from '../games.types';
import {
  PLATFORMS_FIELD_NAME,
  PRICE_FIELD_NAME,
  PURCHASE_DATE_FIELD_NAME,
  PURCHASE_FIELDS,
} from './games-form.schema';

/** Cena zakupu na każdej platformie, na której gra ją ma */
export type PlatformPrices = Record<string, number>;

/** Data zakupu (`YYYY-MM-DD`) na każdej platformie, na której gra ją ma */
export type PlatformDates = Record<string, string>;

/** Zakup gry na jednej platformie */
export interface Purchase {
  platform: string;
  price: number | null | undefined;
  date: string | null | undefined;
}

/** Nazwa pola bez spacji i kropek, bo Angular czyta kropkę jako ścieżkę do zagnieżdżonego pola. */
function getFieldName(field: string, platform: string): string {
  return `${field}_${platform.replace(/[^\p{L}\p{N}]+/gu, '-')}`;
}

export function getPriceFieldName(platform: string): string {
  return getFieldName(PRICE_FIELD_NAME, platform);
}

export function getPurchaseDateFieldName(platform: string): string {
  return getFieldName(PURCHASE_DATE_FIELD_NAME, platform);
}

/** Osobna data i cena zakupu dla każdej platformy, widoczne po jej wybraniu. */
export function createPurchaseFields(platforms: DynamicFieldOption[]): DynamicFieldConfig[] {
  return platforms.flatMap(({ label, value }) =>
    PURCHASE_FIELDS.map((field) => ({
      ...field,
      name: getFieldName(field.name, String(value)),
      label: `${field.label} (${label})`,
      showWhen: {
        conditions: [
          ...field.showWhen.conditions,
          { field: PLATFORMS_FIELD_NAME, operator: 'CONTAINS' as const, value: String(value) },
        ],
      },
    })),
  );
}

/** Wartości formularza bez pól zakupu poszczególnych platform, których nie ma w modelu gry. */
export function omitPurchaseFields(value: Record<string, unknown>): Record<string, unknown> {
  const prefixes = PURCHASE_FIELDS.map((field) => getFieldName(field.name, ''));
  return Object.fromEntries(
    Object.entries(value).filter(([name]) => !prefixes.some((prefix) => name.startsWith(prefix))),
  );
}

/** Suma zaokrąglona do grosza; `null`, gdy żadna platforma nie ma ceny. */
export function sumPrices(prices: PlatformPrices): number | null {
  const values = Object.values(prices);
  return values.length
    ? Math.round(values.reduce((sum, price) => sum + price, 0) * 100) / 100
    : null;
}

/** Data pierwszego zakupu; `null`, gdy żadna platforma nie ma daty. */
export function getFirstDate(dates: PlatformDates): string | null {
  return Object.values(dates).sort()[0] ?? null;
}

/**
 * Zakupy gry na poszczególnych platformach. Cena bez własnej daty liczy się do pierwszego zakupu,
 * żeby nie zniknęła z wydatków.
 */
export function getPurchases(game: Game): Purchase[] {
  const platforms = game.platforms ?? [];
  const purchases = platforms
    .map((platform) => ({
      platform,
      price: game.platformPrices?.[platform],
      date: game.platformPurchaseDates?.[platform],
    }))
    .filter(({ price, date }) => typeof price === 'number' || date)
    .map((purchase) => ({ ...purchase, date: purchase.date ?? game.purchaseDate }));
  return purchases.length
    ? purchases
    : [{ platform: platforms.join(', '), price: game.purchasePrice, date: game.purchaseDate }];
}

/** Odczytuje z kolumny JSON wartości platform; `undefined`, gdy gra nie ma jeszcze rozbicia. */
function parsePlatformValues<T>(
  json: unknown,
  isValid: (value: unknown) => value is T,
): Record<string, T> | undefined {
  if (typeof json !== 'string' || !json) {
    return undefined;
  }
  try {
    const entries = Object.entries(JSON.parse(json) as Record<string, unknown>);
    return Object.fromEntries(entries.filter((entry): entry is [string, T] => isValid(entry[1])));
  } catch {
    return undefined;
  }
}

export function parsePlatformPrices(json: unknown): PlatformPrices | undefined {
  return parsePlatformValues(json, (value): value is number => typeof value === 'number');
}

export function parsePlatformDates(json: unknown): PlatformDates | undefined {
  return parsePlatformValues(
    json,
    (value): value is string => typeof value === 'string' && value !== '',
  );
}
