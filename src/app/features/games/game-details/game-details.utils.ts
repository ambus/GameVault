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

/** Data i cena zakupu, a przy kilku platformach data i cena każdej z nich oraz suma. */
function getPurchaseDetails(game: Game, maskPrice: (price: Price) => Price): GameDetail[] {
  const platforms = game.platforms ?? [];
  const hasPrice = game.version !== 'subscription';
  const total = hasPrice ? formatPrice(maskPrice(game.purchasePrice)) : '';
  if (platforms.length < 2) {
    return [
      { label: 'Data zakupu', value: formatDisplayDate(game.purchaseDate) },
      { label: 'Cena zakupu', value: total },
    ];
  }
  const prices = platforms.map((platform) =>
    hasPrice ? formatPrice(maskPrice(game.platformPrices?.[platform])) : '',
  );
  const details = platforms.flatMap((platform, index) => [
    {
      label: `Data zakupu (${platform})`,
      value: formatDisplayDate(game.platformPurchaseDates?.[platform]),
    },
    { label: `Cena zakupu (${platform})`, value: prices[index] },
  ]);
  const hasSeveralPrices = prices.filter((price) => price !== '').length > 1;
  return hasSeveralPrices ? [...details, { label: 'Cena łącznie', value: total }] : details;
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
    ...(game.isBorrowedFrom
      ? [{ label: 'Data pożyczenia', value: formatDisplayDate(game.purchaseDate) }]
      : getPurchaseDetails(game, maskPrice)),
    { label: 'Data ukończenia', value: formatDisplayDate(game.completionDate) },
    {
      label: 'Mój czas przejścia',
      value: typeof game.playtime === 'number' ? formatHours(game.playtime) : '',
    },
    { label: 'Pożyczona od', value: game.isBorrowedFrom ? game.borrowedFrom || 'Kogoś' : '' },
    { label: 'Pożyczona komuś', value: game.isBorrowed ? describeBorrower(game) : '' },
  ].filter((detail) => detail.value !== '');
}
