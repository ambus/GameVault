export interface WishlistItem {
  id: string;
  name: string;
  /** Pusta w grach czekających na port */
  platform: string;
  /** Tylko preorder z listy gier: wszystkie jego platformy */
  platforms?: string[];
  distributionForm?: string;
  /** Adres okładki do wyświetlenia albo nowy obraz (data URL) z formularza */
  coverImage?: string | null;
  coverFileId?: string | null;
  coverUrl?: string | null;
  link?: string;
  releaseDate?: string;
  comment?: string;
  /** Gra z zakładki „Czekam na port”: czeka na wersję na Switcha, nie jest jeszcze do kupienia */
  awaitingPort?: boolean | null;
}

/** Pozycja zakładki „Do kupienia”: życzenie albo zamówiony preorder z listy gier. */
export interface WishlistEntry {
  item: WishlistItem;
  /** `item.id` jest wtedy identyfikatorem gry, nie pozycji listy życzeń */
  isPreorder: boolean;
}

export interface WishlistSections {
  released: WishlistEntry[];
  upcoming: WishlistEntry[];
}

export type WishlistTab = 'wishlist' | 'ports';

export type PortPlatform = 'switch' | 'switch2';

/** Wersja gry na Switcha znaleziona w eShopie Nintendo Europe. */
export interface PortRelease {
  title: string;
  platform: PortPlatform;
  /** Brak daty albo zaślepka (np. 2050-12-31) oznacza termin nieznany */
  releaseDate?: string;
  url?: string;
  coverUrl?: string;
}

/** Wynik sprawdzenia jednej gry przez funkcję `check-switch-ports` (wiersz `releaseFeeds/ports`). */
export interface PortCheck {
  wishlistId: string;
  /** Tytuł, którego szukano: po zmianie nazwy gry wynik jest nieaktualny */
  name: string;
  checkedAt: string;
  releases: PortRelease[];
}

export interface PortReleaseView {
  platform: PortPlatform;
  platformLabel: string;
  isReleased: boolean;
  /** „od 20 lut 2024”, „premiera w 2027 r.” albo „termin nieznany” */
  dateLabel: string;
  url?: string;
}

export type PortStatus =
  | { kind: 'unchecked' }
  | { kind: 'missing'; checkedAt: string }
  | { kind: 'found'; checkedAt: string; isReleased: boolean; releases: PortReleaseView[] };

export interface PortWatchEntry {
  item: WishlistItem;
  status: PortStatus;
}

/** Wartości przenoszone do formularza listy życzeń, gdy port już jest. */
export type MoveToWishlistDraft = Partial<Pick<WishlistItem, 'platform' | 'releaseDate' | 'link'>>;
