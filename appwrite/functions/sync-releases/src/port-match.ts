/**
 * Rozpoznawanie, czy gra z eShopu Nintendo to port obserwowanej gry z PC.
 */

/** Małe litery, bez ™®©, dopisku „Nintendo Switch 2 Edition” i znaków innych niż litery i cyfry. */
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/[-–—:]?\s*nintendo switch\s*2 edition/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// Dopisek wydania: „Complete Edition”, „Director's Cut”, „Remastered”, „GOTY”
const EDITION_WORDS = /\b(edition|cut|remaster|remastered|goty)\b/;
// Kontynuacja: „Hades II”, „Dead Cells 2”
const SEQUEL_START = /^(\d+|[ivx]+)\b/;
const MAX_EDITION_WORDS = 4;

/**
 * Ten sam tytuł albo tytuł z dopiskiem wydania („Cyberpunk 2077: Ultimate Edition”).
 * Kontynuacje i inne gry z tej samej serii („Hollow Knight: Silksong”) się nie liczą.
 */
export function isSameGame(watchedTitle: string, eshopTitle: string): boolean {
  const watched = normalizeTitle(watchedTitle);
  const candidate = normalizeTitle(eshopTitle);
  if (!watched) {
    return false;
  }
  if (candidate === watched) {
    return true;
  }
  if (!candidate.startsWith(`${watched} `)) {
    return false;
  }

  const suffix = candidate.slice(watched.length + 1);
  return (
    suffix.split(' ').length <= MAX_EDITION_WORDS &&
    EDITION_WORDS.test(suffix) &&
    !SEQUEL_START.test(suffix)
  );
}
