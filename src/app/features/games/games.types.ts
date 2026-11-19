export type GameType = 'game' | 'dlc';

export interface Game {
  name?: string;
  type?: GameType; // Brak wartości = zwykła gra (dane sprzed wprowadzenia DLC)
  parentGameId?: string | null; // Gra główna, do której należy DLC
  genre?: string;
  platform?: string;
  coverImage?: string;
  version?: string;
  digitalStore?: string;
  description?: string;
  status?: string;
  completionDate?: string;
  releaseDate?: string;
  playtime?: number;
  comment?: string;
  tags?: string[];
  rating?: number;
  isBorrowed?: boolean; // Lent to someone
  borrowedTo?: string;
  borrowDate?: string;
  isBorrowedFrom?: boolean; // Borrowed from someone
  borrowedFrom?: string;
  purchasePrice?: number;
  purchaseDate?: string;
  id: string;
  [key: string]: unknown;
}

export function isDlc(game: Pick<Game, 'type'> | null | undefined): boolean {
  return game?.type === 'dlc';
}
