import { formatDisplayDate } from '../../../core/utils/date.utils';
import { formatHours } from '../../game-info/game-info.utils';
import { Game } from '../games.types';
import { getStoreLabel, getVersionLabel } from '../games.utils';
import { getGenreLabel } from '../schema/genres';

export interface GameDetail {
  label: string;
  value: string;
}

function formatPrice(price: number | null | undefined): string {
  return typeof price === 'number'
    ? price.toLocaleString('pl-PL', { style: 'currency', currency: 'PLN' })
    : '';
}

function describeBorrower(game: Game): string {
  const date = formatDisplayDate(game.borrowDate);
  return `${game.borrowedTo || 'Tak'}${date ? ` (${date})` : ''}`;
}

/**
 * Wypełnione dane gry do podglądu. Pomija wartości, które formularz ukrywa jako nieaktualne,
 * np. sklep cyfrowy gry pudełkowej.
 * @param price cena po ewentualnym ukryciu przez PricePrivacyService
 */
export function getGameDetails(game: Game, price: number | null | undefined): GameDetail[] {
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
    {
      label: 'Cena zakupu',
      value: isSubscription || game.isBorrowedFrom ? '' : formatPrice(price),
    },
    { label: 'Data ukończenia', value: formatDisplayDate(game.completionDate) },
    {
      label: 'Mój czas przejścia',
      value: typeof game.playtime === 'number' ? formatHours(game.playtime) : '',
    },
    { label: 'Pożyczona od', value: game.isBorrowedFrom ? game.borrowedFrom || 'Kogoś' : '' },
    { label: 'Pożyczona komuś', value: game.isBorrowed ? describeBorrower(game) : '' },
  ].filter((detail) => detail.value !== '');
}
