import {
  DynamicFieldConfig,
  DynamicFieldOption,
} from '../../shared/dynamic-form/dynamic-form.types';
import { PLATFORMS_FIELD_NAME, PRICE_CONDITIONS } from './games-form.schema';

/** Cena zakupu na każdej platformie, na której gra ją ma */
export type PlatformPrices = Record<string, number>;

const PRICE_FIELD_PREFIX = 'purchasePrice_';

/** Nazwa pola bez spacji i kropek, bo Angular czyta kropkę jako ścieżkę do zagnieżdżonego pola. */
export function getPriceFieldName(platform: string): string {
  return PRICE_FIELD_PREFIX + platform.replace(/[^\p{L}\p{N}]+/gu, '-');
}

/** Osobne pole ceny dla każdej platformy, widoczne po jej wybraniu. */
export function createPriceFields(
  priceField: DynamicFieldConfig,
  platforms: DynamicFieldOption[],
): DynamicFieldConfig[] {
  return platforms.map(({ label, value }) => ({
    ...priceField,
    name: getPriceFieldName(String(value)),
    label: `${priceField.label} (${label})`,
    showWhen: {
      conditions: [
        ...PRICE_CONDITIONS,
        { field: PLATFORMS_FIELD_NAME, operator: 'CONTAINS', value: String(value) },
      ],
    },
  }));
}

/** Wartości formularza bez pól cen, których nie ma w modelu gry. */
export function omitPriceFields(value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(value).filter(([name]) => !name.startsWith(PRICE_FIELD_PREFIX)),
  );
}

/** Suma zaokrąglona do grosza; `null`, gdy żadna platforma nie ma ceny. */
export function sumPrices(prices: PlatformPrices): number | null {
  const values = Object.values(prices);
  return values.length
    ? Math.round(values.reduce((sum, price) => sum + price, 0) * 100) / 100
    : null;
}

/** Odczytuje kolumnę `platformPrices` (JSON); `undefined`, gdy gra nie ma jeszcze rozbicia ceny. */
export function parsePlatformPrices(json: string | null | undefined): PlatformPrices | undefined {
  if (!json) {
    return undefined;
  }
  try {
    const entries = Object.entries(JSON.parse(json) as Record<string, unknown>);
    return Object.fromEntries(
      entries.filter((entry): entry is [string, number] => typeof entry[1] === 'number'),
    );
  } catch {
    return undefined;
  }
}
