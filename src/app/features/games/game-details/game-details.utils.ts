import { formatDisplayDate } from '../../../core/utils/date.utils';
import { formatHours } from '../../game-info/game-info.utils';
import { Game } from '../games.types';
import { getStoreLabel, getVersionLabel } from '../games.utils';
import { getGenreLabel } from '../schema/genres';

export interface GameDetail {
  label: string;
  value: string;
}

type Price = number | null | undefined;

function formatPrice(price: Price): string {
  return typeof price === 'number'
    ? price.toLocaleString('pl-PL', { style: 'currency', currency: 'PLN' })
    : '';
}

/** Jedna cena, a przy kilku platformach cena każdej z nich i suma. */
function getPriceDetails(game: Game, maskPrice: (price: Price) => Price): GameDetail[] {
  const platforms = game.platforms ?? [];
  const total = formatPrice(maskPrice(game.purchasePrice));
  if (platforms.length < 2) {
    return [{ label: 'Cena zakupu', value: total }];
  }
  const prices = platforms
    .map((platform) => ({
      label: `Cena zakupu (${platform})`,
      value: formatPrice(maskPrice(game.platformPrices?.[platform])),
    }))
    .filter((price) => price.value !== '');
  return prices.length > 1 ? [...prices, { label: 'Cena łącznie', value: total }] : prices;
}

function describeBorrower(game: Game): string {
  const date = formatDisplayDate(game.borrowDate);
  return `${game.borrowedTo || 'Tak'}${date ? ` (${date})` : ''}`;
}

/**
 * Wypełnione dane gry do podglądu. Pomija wartości, które formularz ukrywa jako nieaktualne,
 * np. sklep cyfrowy gry pudełkowej.
 * @param maskPrice ukrywa kwotę, gdy ceny nie są odsłonięte (PricePrivacyService)
 */
export function getGameDetails(
  game: Game,
  maskPrice: (price: Price) => Price,
): GameDetail[] {
  const isSubscription = game.version === 'subscription';
  const hasStore = isSubscription || game.version === 'digital';

  return [
    { label: 'Gatunek', value: getGenreLabel(game.genre) },
    { label: 'Wersja', value: getVersionLabel(game.version) },
    { label: 'Sklep cyfrowy', value: hasStore ? getStoreLabel(game.digitalStore) : '' },
    { label: 'Data premiery', value: formatDisplayDate(game.releaseDate) },
    {
      label: game.isBorrowedFrom ? 'Data pożyczenia' : 'Data zakupu',
      value: formatDisplayDate(game.purchaseDate),
    },
    ...(isSubscription || game.isBorrowedFrom ? [] : getPriceDetails(game, maskPrice)),
    { label: 'Data ukończenia', value: formatDisplayDate(game.completionDate) },
    {
      label: 'Mój czas przejścia',
      value: typeof game.playtime === 'number' ? formatHours(game.playtime) : '',
    },
    { label: 'Pożyczona od', value: game.isBorrowedFrom ? game.borrowedFrom || 'Kogoś' : '' },
    { label: 'Pożyczona komuś', value: game.isBorrowed ? describeBorrower(game) : '' },
  ].filter((detail) => detail.value !== '');
}
