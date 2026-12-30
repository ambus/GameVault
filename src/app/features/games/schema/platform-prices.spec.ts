import { GAME_FORM_FIELDS, PRICE_FIELD_NAME } from './games-form.schema';
import {
  createPriceFields,
  getPriceFieldName,
  omitPriceFields,
  parsePlatformPrices,
  sumPrices,
} from './platform-prices';

describe('platform-prices', () => {
  it('tworzy osobne pole ceny dla każdej platformy', () => {
    const priceField = GAME_FORM_FIELDS.find((field) => field.name === PRICE_FIELD_NAME)!;
    const fields = createPriceFields(priceField, [
      { label: 'PC', value: 'PC' },
      { label: 'Nintendo Switch 2', value: 'Nintendo Switch 2' },
    ]);

    expect(fields.map(({ name, label }) => [name, label])).toEqual([
      ['purchasePrice_PC', 'Cena zakupu (PC)'],
      ['purchasePrice_Nintendo-Switch-2', 'Cena zakupu (Nintendo Switch 2)'],
    ]);
  });

  it('usuwa z wartości formularza tylko pola cen platform', () => {
    const value = { name: 'Hades', [getPriceFieldName('PC')]: 50, purchaseDate: null };

    expect(omitPriceFields(value)).toEqual({ name: 'Hades', purchaseDate: null });
  });

  it('sumuje ceny bez błędów zaokrągleń, a brak cen to nie 0 zł', () => {
    expect(sumPrices({ PC: 0.1, Mac: 0.2 })).toBe(0.3);
    expect(sumPrices({ PC: 0 })).toBe(0);
    expect(sumPrices({})).toBeNull();
  });

  it('odczytuje ceny z JSON i ignoruje uszkodzone dane', () => {
    expect(parsePlatformPrices('{"PC":129.99,"Mac":null}')).toEqual({ PC: 129.99 });
    expect(parsePlatformPrices('{')).toBeUndefined();
    expect(parsePlatformPrices(null)).toBeUndefined();
  });
});
