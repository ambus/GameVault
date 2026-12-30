/**
 * Dopasowanie gry z biblioteki do gry w IGDB. Zasada: lepiej nie znaleźć niczego
 * niż pokazać ocenę innej części serii.
 */

export interface GameQuery {
  title: string;
  /** Wszystkie platformy, na których użytkownik ma grę */
  platforms?: readonly string[];
  releaseDate?: string | null;
  isDlc?: boolean;
}

export interface GameCandidate {
  id: number;
  name: string;
  alternative_names?: { name: string }[];
  platforms?: number[];
  /** Sekundy od 1970 */
  first_release_date?: number;
  game_type?: number;
  rating_count?: number;
  aggregated_rating_count?: number;
}

/** Rodzaje gier w IGDB (`game_type`) */
export const GAME_TYPE = {
  dlc: 1,
  expansion: 2,
  bundle: 3,
  standaloneExpansion: 4,
  mod: 5,
  expandedGame: 10,
  port: 11,
  fork: 12,
} as const;

const DLC_TYPES: readonly number[] = [
  GAME_TYPE.dlc,
  GAME_TYPE.expansion,
  GAME_TYPE.standaloneExpansion,
];
const IGNORED_TYPES: readonly number[] = [GAME_TYPE.mod, GAME_TYPE.fork];

const IGDB_PLATFORM_IDS: Record<string, number> = {
  PC: 6,
  Mac: 14,
  'Nintendo Switch': 130,
  'Nintendo Switch 2': 508,
  PS5: 167,
  'Xbox Series': 169,
};

const EDITION_WORDS =
  'ultimate|complete|definitive|deluxe|delux|gold|royal|midnight|enhanced|legendary|standard|special|collectors|anniversary|game of the year|goty';
const EDITION_SUFFIX = new RegExp(
  `\\s(?:(?:${EDITION_WORDS})(?:\\s(?:edition|collection))?|edition)$`,
);
const OTHER_SUFFIX = /\s(?:(?:gra )?nintendo switch(?: 2)?(?: edition)?|ns2|pc|dlc|friends pass)$/;
const NUMERAL = /^(?:\d+|[ivx]+)$/;

/** Małe litery bez znaków diakrytycznych, znaków towarowych i interpunkcji. */
export function normalizeName(title: string): string {
  return title
    .toLowerCase()
    .replace(/ł/g, 'l')
    .replace(/[™®©]/g, '')
    .replace(/['’`]/g, '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\band\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tytuł bez dopisków platformy, wydania itp. („Cyberpunk 2077 Ultimate Edition” → „cyberpunk 2077”). */
export function getBaseName(title: string): string {
  let name = normalizeName(title);
  for (;;) {
    const shorter = name.replace(OTHER_SUFFIX, '').replace(EDITION_SUFFIX, '').trim();
    if (!shorter || shorter === name) {
      return name;
    }
    name = shorter;
  }
}

function getDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
}

/** Literówka w długim tytule. Numer części musi się zgadzać: „II” i „III” to różne gry. */
export function isTypo(a: string, b: string): boolean {
  const numerals = (name: string): string =>
    name
      .split(' ')
      .filter((word) => NUMERAL.test(word))
      .join();
  return (
    Math.min(a.length, b.length) >= 12 && numerals(a) === numerals(b) && getDistance(a, b) <= 2
  );
}

/**
 * Numerowana część serii z podtytułem albo przedrostkiem: „Planet of Lana II” to „Planet of Lana II:
 * Children of the Leaf”, a „Civilization VII” to „Sid Meier's Civilization VII”. Bez numeru to za mało:
 * „Hollow Knight: Silksong” nie jest grą „Hollow Knight”.
 */
function isNumberedPart(query: string, name: string): boolean {
  const lastWord = query.split(' ').at(-1) ?? '';
  return (
    query.includes(' ') &&
    NUMERAL.test(lastWord) &&
    (name.startsWith(`${query} `) || name.endsWith(` ${query}`))
  );
}

function scoreName(query: string, queryBase: string, candidate: string): number {
  const name = normalizeName(candidate);
  if (name === query) return 100;
  const base = getBaseName(candidate);
  if (name === queryBase) return 90;
  if (base === queryBase) return 80;
  if (isTypo(name, query) || isTypo(base, queryBase)) return 70;
  if (isNumberedPart(queryBase, name)) return 60;
  return 0;
}

/** Najlepiej pasujące gry od najlepszej; pusta lista, gdy żaden tytuł się nie zgadza. */
export function rankCandidates<T extends GameCandidate>(query: GameQuery, candidates: T[]): T[] {
  const title = normalizeName(query.title);
  const base = getBaseName(query.title);
  const platformIds = (query.platforms ?? []).map((platform) => IGDB_PLATFORM_IDS[platform]);

  return candidates
    .filter((candidate) => !IGNORED_TYPES.includes(candidate.game_type ?? 0))
    .map((candidate) => {
      const nameScore = Math.max(
        scoreName(title, base, candidate.name),
        ...(candidate.alternative_names ?? []).map(({ name }) => scoreName(title, base, name) - 3),
      );
      if (nameScore <= 0) {
        return { candidate, score: 0 };
      }
      const isDlc = DLC_TYPES.includes(candidate.game_type ?? 0);
      const ratings = (candidate.rating_count ?? 0) + (candidate.aggregated_rating_count ?? 0);
      const score =
        nameScore +
        (candidate.platforms?.some((id) => platformIds.includes(id)) ? 12 : 0) +
        (isDlc === Boolean(query.isDlc) ? 8 : 0) +
        (candidate.game_type === GAME_TYPE.bundle ? -5 : 0) +
        // Przy tym samym tytule wygrywa gra, którą ludzie faktycznie oceniali
        Math.min(6, 2 * Math.log10(1 + ratings));
      return { candidate, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ candidate }) => candidate);
}
