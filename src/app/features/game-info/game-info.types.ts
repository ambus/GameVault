/** Dane z IGDB: oceny w skali 0–100, czasy przejścia w godzinach. */
export interface GameInfo {
  id: number;
  name: string;
  url?: string;
  criticScore?: number;
  criticCount?: number;
  playerScore?: number;
  playerCount?: number;
  /** Sama fabuła */
  hoursMain?: number;
  /** Fabuła i część zadań pobocznych */
  hoursExtra?: number;
  /** Ukończenie na 100% */
  hoursFull?: number;
}

/** Wynik dla jednej gry z biblioteki albo listy życzeń (wiersz `releaseFeeds/gameInfo`). */
export interface GameInfoEntry {
  recordId: string;
  title: string;
  checkedAt: string;
  /** Grę wskazał użytkownik */
  isManual?: boolean;
  /** `null`, gdy gry nie znaleziono albo użytkownik nie chce jej danych */
  igdb: GameInfo | null;
}

/** Gra z wyszukiwarki IGDB. */
export interface GameCandidate {
  id: number;
  name: string;
  /** Sekundy od 1970 */
  first_release_date?: number;
  platforms?: number[];
  game_type?: number;
}
