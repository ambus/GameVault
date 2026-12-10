import type { GamesFilters } from '../games.store';

export interface FilterOption {
  label: string;
  value: string | number | boolean | null;
}

/** Opcje filtrów, z których bierzemy czytelne nazwy wartości */
export interface FilterLabelSources {
  type: FilterOption[];
  genre: FilterOption[];
  platform: FilterOption[];
  status: FilterOption[];
}

/** Jeden włączony filtr w podglądzie nad listą gier */
export interface ActiveFilterChip {
  id: string;
  label: string;
  key: keyof GamesFilters;
  /** Tylko dla tagów: tag, który ten chip wyłącza */
  tag?: string;
}

function optionLabel(options: FilterOption[], value: unknown): string {
  return options.find((option) => option.value === value)?.label ?? String(value);
}

/** Zamienia włączone filtry na krótkie etykiety, w kolejności pól w panelu filtrów */
export function buildActiveFilterChips(
  filters: GamesFilters,
  sources: FilterLabelSources,
): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];

  if (filters.type) {
    chips.push({
      id: 'type',
      key: 'type',
      label: `Rodzaj: ${optionLabel(sources.type, filters.type)}`,
    });
  }
  if (filters.genre) {
    chips.push({
      id: 'genre',
      key: 'genre',
      label: `Gatunek: ${optionLabel(sources.genre, filters.genre)}`,
    });
  }
  if (filters.platform) {
    chips.push({
      id: 'platform',
      key: 'platform',
      label: `Platforma: ${optionLabel(sources.platform, filters.platform)}`,
    });
  }
  if (filters.rating !== undefined) {
    const rating = filters.rating >= 10 ? '10' : `${filters.rating}+`;
    chips.push({ id: 'rating', key: 'rating', label: `Ocena: ${rating}` });
  }
  if (filters.isBorrowed !== undefined) {
    chips.push({
      id: 'isBorrowed',
      key: 'isBorrowed',
      label: filters.isBorrowed ? 'Pożyczona komuś' : 'Nie pożyczona komuś',
    });
  }
  if (filters.isBorrowedFrom !== undefined) {
    chips.push({
      id: 'isBorrowedFrom',
      key: 'isBorrowedFrom',
      label: filters.isBorrowedFrom ? 'Pożyczona od kogoś' : 'Własna (nie pożyczona)',
    });
  }
  if (filters.status) {
    chips.push({
      id: 'status',
      key: 'status',
      label: `Status: ${optionLabel(sources.status, filters.status)}`,
    });
  }
  for (const tag of filters.tags ?? []) {
    chips.push({ id: `tag:${tag}`, key: 'tags', tag, label: `#${tag}` });
  }

  return chips;
}

/** Filtry po wyłączeniu jednego chipa */
export function removeFilterChip(filters: GamesFilters, chip: ActiveFilterChip): GamesFilters {
  const next = { ...filters };

  if (chip.key === 'tags' && chip.tag !== undefined) {
    const tags = (filters.tags ?? []).filter((tag) => tag !== chip.tag);
    if (tags.length > 0) {
      next.tags = tags;
    } else {
      delete next.tags;
    }
    return next;
  }

  delete next[chip.key];
  return next;
}
