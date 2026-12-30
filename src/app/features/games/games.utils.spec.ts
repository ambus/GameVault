import { fromGameRow, getStoreLabel, getVersionLabel, isCompleted, toGameRow } from './games.utils';

describe('games.utils', () => {
  it('czyta platformę gry zapisanej przed wprowadzeniem kilku platform', () => {
    expect(fromGameRow({ id: '1', platform: 'PC' })).toEqual({ id: '1', platforms: ['PC'] });
    expect(fromGameRow({ id: '1', platform: 'PC', platforms: [] }).platforms).toEqual(['PC']);
    expect(fromGameRow({ id: '1', platform: null }).platforms).toEqual([]);
  });

  it('woli listę platform od starej kolumny', () => {
    const game = fromGameRow({ id: '1', platform: 'PC', platforms: ['Mac', 'Nintendo Switch'] });

    expect(game).toEqual({ id: '1', platforms: ['Mac', 'Nintendo Switch'] });
  });

  it('przypisuje jedną cenę starszej gry do jej pierwotnej platformy', () => {
    const game = fromGameRow({
      id: '1',
      platform: 'Nintendo Switch',
      platforms: ['PC', 'Nintendo Switch'],
      purchasePrice: 199,
    });

    expect(game.platformPrices).toEqual({ 'Nintendo Switch': 199 });
    expect(fromGameRow({ id: '1', platform: 'PC' }).platformPrices).toBeUndefined();
  });

  it('zapisuje rozbicie ceny jako JSON i odczytuje je z powrotem', () => {
    const platformPrices = { PC: 100, Mac: 50.5 };
    const row = toGameRow({ platforms: ['PC', 'Mac'], platformPrices, purchasePrice: 150.5 });

    expect(row['platformPrices']).toBe('{"PC":100,"Mac":50.5}');
    expect(fromGameRow({ id: '1', ...row }).platformPrices).toEqual(platformPrices);
  });

  it('odróżnia wyczyszczenie cen od braku zmian', () => {
    expect(toGameRow({ platformPrices: null })).toEqual({ platformPrices: null });
    expect(toGameRow({ parentGameId: null })).toEqual({ parentGameId: null });
  });

  it('uznaje za ukończoną także grę bez statusu, ale z datą ukończenia', () => {
    expect(isCompleted({ status: 'completed' })).toBe(true);
    expect(isCompleted({ completionDate: '2024-01-01' })).toBe(true);
    expect(isCompleted({ status: 'on_hold', completionDate: '2024-01-01' })).toBe(false);
  });

  it('pokazuje nazwy z formularza, a nieznane wartości bez zmian', () => {
    expect(getVersionLabel('subscription')).toBe('Abonament / Usługa');
    expect(getStoreLabel('itch')).toBe('itch');
    expect(getStoreLabel(null)).toBe('');
  });
});
