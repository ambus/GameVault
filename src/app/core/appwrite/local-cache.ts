/**
 * Kopie danych w localStorage, pokazywane od razu przy starcie aplikacji
 * (zanim odpowie serwer), oraz szkice formularzy. Czyszczone przy wylogowaniu.
 */
const CACHE_PREFIX = 'gv_cache_';

export function readCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeCache(key: string, value: unknown): void {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
  } catch {
    // Brak miejsca lub tryb prywatny — aplikacja działa dalej bez kopii
  }
}

export function removeCache(key: string): void {
  try {
    localStorage.removeItem(CACHE_PREFIX + key);
  } catch {
    // jw.
  }
}

export function clearCaches(): void {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(CACHE_PREFIX))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // jw.
  }
}
