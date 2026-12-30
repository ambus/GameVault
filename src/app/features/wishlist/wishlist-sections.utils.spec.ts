import { Game } from '../games/games.types';
import { WishlistEntry, WishlistItem } from './wishlist.types';
import { getWishlistSections } from './wishlist-sections.utils';

const TODAY = '2026-12-28';

const wish = (name: string, releaseDate?: string): WishlistItem => ({
  id: `w-${name}`,
  name,
  platform: 'PC',
  releaseDate,
});

const preorder = (name: string, releaseDate?: string, extra: Partial<Game> = {}): Game => ({
  id: `g-${name}`,
  name,
  platforms: ['Nintendo Switch 2'],
  status: 'preordered',
  releaseDate,
  ...extra,
});

const names = (entries: WishlistEntry[]): string[] => entries.map((entry) => entry.item.name);

describe('getWishlistSections', () => {
  it('dzieli gry według premiery; dzień premiery liczy się jako po premierze', () => {
    const { released, upcoming } = getWishlistSections(
      [
        wish('Jutro', '2026-12-29'),
        wish('Dziś', TODAY),
        wish('Dawno', '2020-01-01'),
        wish('Bez daty'),
      ],
      [],
      TODAY,
    );

    expect(names(released)).toEqual(['Bez daty', 'Dawno', 'Dziś']);
    expect(names(upcoming)).toEqual(['Jutro']);
  });

  it('dołącza tylko zamówione preordery i układa je razem z życzeniami według daty', () => {
    const { released, upcoming } = getWishlistSections(
      [wish('Marzec', '2027-03-01')],
      [
        preorder('Bez terminu'),
        preorder('Luty', '2027-02-01'),
        preorder('Już wyszła', '2026-12-01'),
        preorder('Kupiona', '2027-01-01', { status: 'ready_to_play' }),
      ],
      TODAY,
    );

    expect(names(upcoming)).toEqual(['Luty', 'Marzec', 'Bez terminu']);
    expect(upcoming.map((entry) => entry.isPreorder)).toEqual([true, false, true]);
    expect(names(released)).toEqual(['Już wyszła']);
  });

  it('przekłada wersję gry na formę dystrybucji', () => {
    const { upcoming } = getWishlistSections(
      [],
      [
        preorder('A', undefined, { version: 'box_cartridge' }),
        preorder('B', undefined, { version: 'digital' }),
        preorder('C'),
      ],
      TODAY,
    );

    expect(upcoming.map((entry) => entry.item.distributionForm)).toEqual([
      'physical',
      'digital',
      undefined,
    ]);
  });
});
