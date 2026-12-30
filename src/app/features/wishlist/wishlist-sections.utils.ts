import { resolveImageUrl } from '../../core/utils/image.utils';
import { Game } from '../games/games.types';
import { WishlistEntry, WishlistItem, WishlistSections } from './wishlist.types';

/** Gra z listy gier w postaci pozycji listy życzeń, żeby pokazać ją na takiej samej karcie. */
function toWishlistItem(game: Game): WishlistItem {
  return {
    id: game.id,
    name: game.name ?? '',
    platform: game.platforms?.[0] ?? '',
    platforms: game.platforms,
    distributionForm: toDistributionForm(game.version),
    coverImage: resolveImageUrl(game.coverImage) || null,
    releaseDate: game.releaseDate,
    comment: game.comment,
  };
}

function toDistributionForm(version: string | undefined): string | undefined {
  if (version === 'digital') {
    return 'digital';
  }
  return version?.startsWith('box_') ? 'physical' : undefined;
}

/** Bez daty: gra z listy życzeń uchodzi za wydaną, a preorder z definicji czeka na premierę. */
function isReleased({ item, isPreorder }: WishlistEntry, today: string): boolean {
  return item.releaseDate ? item.releaseDate <= today : !isPreorder;
}

function compareByName(a: WishlistEntry, b: WishlistEntry): number {
  return a.item.name.localeCompare(b.item.name);
}

/** Od najwcześniejszej premiery, przy tej samej dacie po nazwie; `undated` zastępuje brak daty. */
function compareByReleaseDate(undated: string) {
  return (a: WishlistEntry, b: WishlistEntry): number =>
    (a.item.releaseDate || undated).localeCompare(b.item.releaseDate || undated) ||
    compareByName(a, b);
}

/** Dzieli listę życzeń i zamówione preordery z listy gier na gry po premierze i przed premierą. */
export function getWishlistSections(
  items: readonly WishlistItem[],
  games: readonly Game[],
  today: string,
): WishlistSections {
  const entries: WishlistEntry[] = [
    ...items.map((item) => ({ item, isPreorder: false })),
    ...games
      .filter((game) => game.status === 'preordered')
      .map((game) => ({ item: toWishlistItem(game), isPreorder: true })),
  ];

  return {
    released: entries.filter((entry) => isReleased(entry, today)).sort(compareByReleaseDate('')),
    upcoming: entries
      .filter((entry) => !isReleased(entry, today))
      .sort(compareByReleaseDate('9999')),
  };
}
