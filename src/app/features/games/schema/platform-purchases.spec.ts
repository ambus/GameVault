import {
  createPurchaseFields,
  getFirstDate,
  getPriceFieldName,
  getPurchaseDateFieldName,
  getPurchases,
  omitPurchaseFields,
  parsePlatformDates,
  parsePlatformPrices,
  sumPrices,
} from './platform-purchases';

describe('platform-purchases', () => {
  it('tworzy osobną datę i cenę zakupu dla każdej platformy', () => {
    const fields = createPurchaseFields([
      { label: 'PC', value: 'PC' },
      { label: 'Nintendo Switch 2', value: 'Nintendo Switch 2' },
    ]);

    expect(fields.map(({ name, label }) => [name, label])).toEqual([
      ['purchaseDate_PC', 'Data zakupu (PC)'],
      ['purchasePrice_PC', 'Cena zakupu (PC)'],
      ['purchaseDate_Nintendo-Switch-2', 'Data zakupu (Nintendo Switch 2)'],
      ['purchasePrice_Nintendo-Switch-2', 'Cena zakupu (Nintendo Switch 2)'],
    ]);
  });

  it('usuwa z wartości formularza tylko pola zakupu platform', () => {
    const value = {
      name: 'Hades',
      [getPriceFieldName('PC')]: 50,
      [getPurchaseDateFieldName('PC')]: '2026-01-02',
      purchaseDate: null,
    };

    expect(omitPurchaseFields(value)).toEqual({ name: 'Hades', purchaseDate: null });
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
    expect(parsePlatformDates('{"PC":"2026-01-02","Mac":null}')).toEqual({ PC: '2026-01-02' });
  });

  it('za datę gry uznaje pierwszy zakup', () => {
    expect(getFirstDate({ PC: '2026-03-01', Mac: '2025-12-31' })).toBe('2025-12-31');
    expect(getFirstDate({})).toBeNull();
  });

  describe('getPurchases', () => {
    it('rozdziela zakupy na platformy z własną datą i ceną', () => {
      const purchases = getPurchases({
        id: '1',
        platforms: ['PC', 'Mac', 'Nintendo Switch'],
        platformPrices: { PC: 100, Mac: 50 },
        purchasePrice: 150,
        platformPurchaseDates: { PC: '2024-05-02', Mac: '2026-01-10' },
        purchaseDate: '2024-05-02',
      });

      expect(purchases).toEqual([
        { platform: 'PC', price: 100, date: '2024-05-02' },
        { platform: 'Mac', price: 50, date: '2026-01-10' },
      ]);
    });

    it('liczy cenę bez daty do pierwszego zakupu, żeby nie zniknęła z wydatków', () => {
      const purchases = getPurchases({
        id: '1',
        platforms: ['PC', 'Mac'],
        platformPrices: { PC: 100, Mac: 50 },
        platformPurchaseDates: { PC: '2024-05-02' },
        purchaseDate: '2024-05-02',
      });

      expect(purchases.map((purchase) => purchase.date)).toEqual(['2024-05-02', '2024-05-02']);
    });

    it('zwraca jeden zakup dla gry bez rozbicia na platformy', () => {
      expect(getPurchases({ id: '1', purchasePrice: 80, purchaseDate: '2024-05-02' })).toEqual([
        { platform: '', price: 80, date: '2024-05-02' },
      ]);
    });
  });
});
