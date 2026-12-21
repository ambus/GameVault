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

/** Krótkie teksty na kartę gry; pusta lista, gdy nie ma czego pokazać. */
export function getSummaryParts(info: GameInfo | null | undefined): string[] {
  if (!info) {
    return [];
  }
  const hours = info.hoursExtra ?? info.hoursMain ?? info.hoursFull;
  return [
    info.criticScore !== undefined ? `Recenzenci ${info.criticScore}` : null,
    info.playerScore !== undefined ? `Gracze ${info.playerScore}` : null,
    hours !== undefined ? `ok. ${formatHours(hours)}` : null,
  ].filter((part): part is string => part !== null);
}

export interface GameInfoDetail {
  label: string;
  value: string;
  note?: string;
}

/** Wszystkie dostępne dane z opisem, na czym się opierają. */
export function getDetails(info: GameInfo): GameInfoDetail[] {
  const details: (GameInfoDetail | null)[] = [
    info.criticScore !== undefined
      ? {
          label: 'Recenzenci',
          value: `${info.criticScore}/100`,
          note: `recenzji: ${info.criticCount ?? 0}`,
        }
      : null,
    info.playerScore !== undefined
      ? {
          label: 'Gracze',
          value: `${info.playerScore}/100`,
          note: `ocen: ${info.playerCount ?? 0}`,
        }
      : null,
    info.hoursMain !== undefined
      ? { label: 'Sama fabuła', value: formatHours(info.hoursMain) }
      : null,
    info.hoursExtra !== undefined
      ? { label: 'Fabuła i dodatki', value: formatHours(info.hoursExtra) }
      : null,
    info.hoursFull !== undefined ? { label: 'Na 100%', value: formatHours(info.hoursFull) } : null,
  ];
  return details.filter((detail): detail is GameInfoDetail => detail !== null);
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
