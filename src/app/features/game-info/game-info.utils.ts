import { GameCandidate, GameInfo } from './game-info.types';

const PLATFORM_LABELS = new Map([
  [6, 'PC'],
  [14, 'Mac'],
  [130, 'Switch'],
  [508, 'Switch 2'],
  [48, 'PS4'],
  [167, 'PS5'],
  [49, 'Xbox One'],
  [169, 'Xbox Series'],
]);

const TYPE_LABELS = new Map([
  [1, 'DLC'],
  [2, 'dodatek'],
  [3, 'zestaw'],
  [4, 'samodzielny dodatek'],
  [5, 'mod'],
  [8, 'remake'],
  [9, 'remaster'],
]);

export function formatHours(hours: number): string {
  return `${hours.toLocaleString('pl-PL')} h`;
}

const PLURAL_RULES = new Intl.PluralRules('pl-PL');

/** Liczba z odmienionym słowem, np. „1 recenzja”, „4 recenzje”, „6 recenzji”. */
export function formatCount(count: number, [one, few, many]: [string, string, string]): string {
  const rule = PLURAL_RULES.select(count);
  return `${count.toLocaleString('pl-PL')} ${rule === 'one' ? one : rule === 'few' ? few : many}`;
}

/** Progi jak w Metacritic: od 75 dobra, od 50 przeciętna, niżej słaba. */
export type ScoreTier = 'high' | 'mid' | 'low';

export function getScoreTier(score: number): ScoreTier {
  return score >= 75 ? 'high' : score >= 50 ? 'mid' : 'low';
}

export interface GameInfoScore {
  label: string;
  score: number;
  tier: ScoreTier;
  /** Na ilu ocenach opiera się wynik */
  note: string;
}

export function getScores(info: GameInfo): GameInfoScore[] {
  const scores: (GameInfoScore | null)[] = [
    info.criticScore !== undefined
      ? {
          label: 'Recenzenci',
          score: info.criticScore,
          tier: getScoreTier(info.criticScore),
          note: formatCount(info.criticCount ?? 0, ['recenzja', 'recenzje', 'recenzji']),
        }
      : null,
    info.playerScore !== undefined
      ? {
          label: 'Gracze',
          score: info.playerScore,
          tier: getScoreTier(info.playerScore),
          note: formatCount(info.playerCount ?? 0, ['ocena', 'oceny', 'ocen']),
        }
      : null,
  ];
  return scores.filter((score): score is GameInfoScore => score !== null);
}

export interface GameInfoPlaytime {
  label: string;
  value: string;
  /** Długość paska w procentach, względem najdłuższego czasu */
  share: number;
}

export function getPlaytimes(info: GameInfo): GameInfoPlaytime[] {
  const times = [
    { label: 'Sama fabuła', hours: info.hoursMain },
    { label: 'Fabuła i dodatki', hours: info.hoursExtra },
    { label: 'Na 100%', hours: info.hoursFull },
  ].filter((time): time is { label: string; hours: number } => time.hours !== undefined);
  const longest = Math.max(...times.map((time) => time.hours));
  return times.map(({ label, hours }) => ({
    label,
    value: formatHours(hours),
    // Krótki czas nadal ma widoczny pasek
    share: longest > 0 ? Math.max(4, Math.round((hours / longest) * 100)) : 4,
  }));
}

export interface GameInfoSummary {
  scores: GameInfoScore[];
  /** Najlepszy dostępny czas przejścia, najpierw fabuła z dodatkami */
  hours: string | null;
}

/** Skrót na kartę gry; `null`, gdy nie ma czego pokazać. */
export function getSummary(info: GameInfo | null | undefined): GameInfoSummary | null {
  if (!info) {
    return null;
  }
  const scores = getScores(info);
  const hours = info.hoursExtra ?? info.hoursMain ?? info.hoursFull;
  if (!scores.length && hours === undefined) {
    return null;
  }
  return { scores, hours: hours === undefined ? null : formatHours(hours) };
}

/** Wszystkie dane jako tekst podpowiedzi, po jednej w linii. */
export function describeInfo(info: GameInfo): string {
  return [
    ...getScores(info).map(({ label, score, note }) => `${label}: ${score}/100 (${note})`),
    ...getPlaytimes(info).map(({ label, value }) => `${label}: ${value}`),
  ].join('\n');
}

/** Rok, rodzaj i platformy, po których da się odróżnić gry o podobnym tytule. */
export function describeCandidate(candidate: GameCandidate): string {
  const year = candidate.first_release_date
    ? String(new Date(candidate.first_release_date * 1000).getUTCFullYear())
    : 'rok nieznany';
  const platforms = (candidate.platforms ?? [])
    .map((id) => PLATFORM_LABELS.get(id))
    .filter((label) => label !== undefined);
  return [year, TYPE_LABELS.get(candidate.game_type ?? 0), platforms.join(', ')]
    .filter(Boolean)
    .join(' · ');
}
