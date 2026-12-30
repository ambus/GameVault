import type { PlatformDates, PlatformPrices } from './schema/platform-purchases';

export type GameType = 'game' | 'dlc';

export interface Game {
  name?: string;
  type?: GameType; // Brak wartości = zwykła gra (dane sprzed wprowadzenia DLC)
  parentGameId?: string | null; // Gra główna, do której należy DLC
  genre?: string;
  /** Wszystkie platformy, na których mam grę */
  platforms?: string[];
  /** Adres okładki do wyświetlenia albo nowy obraz (data URL) z formularza */
  coverImage?: string | null;
  coverFileId?: string | null;
  coverUrl?: string | null;
  version?: string;
  digitalStore?: string;
  description?: string;
  status?: string;
  completionDate?: string;
  releaseDate?: string; // Premiera na mojej platformie, np. portu, a nie oryginału
  playtime?: number;
  comment?: string;
  tags?: string[];
  rating?: number;
  isBorrowed?: boolean; // Lent to someone
  borrowedTo?: string;
  borrowDate?: string;
  isBorrowedFrom?: boolean; // Borrowed from someone
  borrowedFrom?: string;
  /** Suma cen ze wszystkich platform */
  purchasePrice?: number | null;
  /** Cena zakupu na poszczególnych platformach */
  platformPrices?: PlatformPrices | null;
  /** Data pierwszego zakupu, a w grze pożyczonej od kogoś data pożyczenia */
  purchaseDate?: string | null;
  /** Data zakupu na poszczególnych platformach */
  platformPurchaseDates?: PlatformDates | null;
  id: string;
  [key: string]: unknown;
}

export function isDlc(game: Pick<Game, 'type'> | null | undefined): boolean {
  return game?.type === 'dlc';
}
