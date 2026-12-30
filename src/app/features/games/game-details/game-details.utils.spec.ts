import { Game } from '../games.types';
import { getGameDetails } from './game-details.utils';

const labels = (game: Partial<Game>, price: number | null = null): string[] =>
  getGameDetails({ id: '1', ...game }, price).map((detail) => detail.label);

const valueOf = (label: string, game: Partial<Game>, price: number | null = null) =>
  getGameDetails({ id: '1', ...game }, price).find((detail) => detail.label === label)?.value;

describe('getGameDetails', () => {
  it('pomija puste pola, także zapisane w bazie jako null', () => {
    const emptyRow = { genre: null, version: null, playtime: null } as unknown as Partial<Game>;

    expect(labels(emptyRow)).toEqual([]);
  });

  it('pokazuje sklep tylko dla wersji cyfrowej i abonamentu', () => {
    expect(valueOf('Sklep cyfrowy', { version: 'digital', digitalStore: 'steam' })).toBe('Steam');
    expect(labels({ version: 'box_disc', digitalStore: 'steam' })).toEqual(['Wersja']);
  });

  it('pokazuje przekazaną cenę, także ukrytą jako 0 zł', () => {
    expect(valueOf('Cena zakupu', {}, 199.99)).toMatch(/^199,99\szł$/);
    expect(valueOf('Cena zakupu', {}, 0)).toMatch(/^0,00\szł$/);
    expect(labels({ version: 'subscription' }, 50)).not.toContain('Cena zakupu');
  });

  it('opisuje grę pożyczoną od kogoś i komuś', () => {
    const borrowed: Partial<Game> = { isBorrowedFrom: true, purchaseDate: '2026-01-02' };

    expect(labels(borrowed, 50)).toEqual(['Data pożyczenia', 'Pożyczona od']);
    expect(valueOf('Pożyczona od', borrowed)).toBe('Kogoś');
    expect(
      valueOf('Pożyczona komuś', { isBorrowed: true, borrowedTo: 'Ola', borrowDate: '2026-03-04' }),
    ).toBe('Ola (4 mar 2026)');
  });
});
