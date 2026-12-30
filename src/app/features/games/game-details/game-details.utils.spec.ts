import { Game } from '../games.types';
import { getGameDetails } from './game-details.utils';

const labels = (game: Partial<Game>): string[] =>
  getGameDetails({ id: '1', ...game }, (price) => price).map((detail) => detail.label);

const valueOf = (label: string, game: Partial<Game>) =>
  getGameDetails({ id: '1', ...game }, (price) => price).find((detail) => detail.label === label)
    ?.value;

describe('getGameDetails', () => {
  it('pomija puste pola, także zapisane w bazie jako null', () => {
    const emptyRow = { genre: null, version: null, playtime: null } as unknown as Partial<Game>;

    expect(labels(emptyRow)).toEqual([]);
  });

  it('pokazuje sklep tylko dla wersji cyfrowej i abonamentu', () => {
    expect(valueOf('Sklep cyfrowy', { version: 'digital', digitalStore: 'steam' })).toBe('Steam');
    expect(labels({ version: 'box_disc', digitalStore: 'steam' })).toEqual(['Wersja']);
  });

  it('pokazuje jedną cenę bez nazwy platformy', () => {
    const game: Partial<Game> = { platforms: ['PC'], purchasePrice: 199.99 };

    expect(valueOf('Cena zakupu', game)).toMatch(/^199,99\szł$/);
    expect(labels({ ...game, version: 'subscription' })).not.toContain('Cena zakupu');
  });

  it('przy kilku platformach pokazuje cenę każdej z nich i sumę', () => {
    const game: Partial<Game> = {
      platforms: ['PC', 'Mac', 'Nintendo Switch'],
      platformPrices: { PC: 100, 'Nintendo Switch': 50 },
      purchasePrice: 150,
    };

    expect(labels(game)).toEqual([
      'Cena zakupu (PC)',
      'Cena zakupu (Nintendo Switch)',
      'Cena łącznie',
    ]);
    expect(valueOf('Cena łącznie', game)).toMatch(/^150,00\szł$/);
    expect(labels({ ...game, platformPrices: { PC: 100 }, purchasePrice: 100 })).toEqual([
      'Cena zakupu (PC)',
    ]);
  });

  it('przy kilku platformach pokazuje datę zakupu przy każdej z nich', () => {
    const game: Partial<Game> = {
      platforms: ['PC', 'Mac'],
      platformPurchaseDates: { PC: '2024-05-02', Mac: '2026-01-10' },
      platformPrices: { PC: 100 },
      purchaseDate: '2024-05-02',
      purchasePrice: 100,
    };

    expect(labels(game)).toEqual(['Data zakupu (PC)', 'Cena zakupu (PC)', 'Data zakupu (Mac)']);
    expect(valueOf('Data zakupu (Mac)', game)).toBe('10 sty 2026');
    expect(labels({ ...game, version: 'subscription' })).toEqual([
      'Wersja',
      'Data zakupu (PC)',
      'Data zakupu (Mac)',
    ]);
  });

  it('ukrywa każdą z kwot, a nie tylko sumę', () => {
    const game: Game = {
      id: '1',
      platforms: ['PC', 'Mac'],
      platformPrices: { PC: 100, Mac: 50 },
      purchasePrice: 150,
    };
    const values = getGameDetails(game, (price) => price && 0).map((detail) => detail.value);

    expect(values).toHaveLength(3);
    expect(values.every((value) => /^0,00\szł$/.test(value))).toBe(true);
  });

  it('opisuje grę pożyczoną od kogoś i komuś', () => {
    const borrowed: Partial<Game> = {
      isBorrowedFrom: true,
      purchaseDate: '2026-01-02',
      purchasePrice: 50,
    };

    expect(labels(borrowed)).toEqual(['Data pożyczenia', 'Pożyczona od']);
    expect(valueOf('Pożyczona od', borrowed)).toBe('Kogoś');
    expect(
      valueOf('Pożyczona komuś', { isBorrowed: true, borrowedTo: 'Ola', borrowDate: '2026-03-04' }),
    ).toBe('Ola (4 mar 2026)');
  });
});
