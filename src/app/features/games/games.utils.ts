import { Game } from './games.types';
import { GAME_FORM_FIELDS } from './schema/games-form.schema';

/** Czytelne nazwy wartości pola z formularza gry; nieznaną wartość zwraca bez zmian. */
function createLabelLookup(fieldName: string): (value: unknown) => string {
  const options = GAME_FORM_FIELDS.find((field) => field.name === fieldName)?.options ?? [];
  const labels = new Map(options.map(({ label, value }) => [String(value), label]));
  return (value) => {
    const key = String(value ?? '');
    return labels.get(key) ?? key;
  };
}

export const getStatusLabel = createLabelLookup('status');
export const getVersionLabel = createLabelLookup('version');
export const getStoreLabel = createLabelLookup('digitalStore');

/** Brak statusu = dane sprzed statusów, wtedy o ukończeniu mówi data. */
export function isCompleted(game: Pick<Game, 'status' | 'completionDate'>): boolean {
  return game.status === 'completed' || (!game.status && Boolean(game.completionDate));
}

/**
 * Gry zapisane przed wprowadzeniem kilku platform mają tylko kolumnę `platform`.
 * Przy najbliższym zapisie gra dostaje listę `platforms`, a stara kolumna przestaje się liczyć.
 */
export function withPlatforms(game: Game & { platform?: string | null }): Game {
  const { platform, ...rest } = game;
  return { ...rest, platforms: rest.platforms?.length ? rest.platforms : platform ? [platform] : [] };
}
