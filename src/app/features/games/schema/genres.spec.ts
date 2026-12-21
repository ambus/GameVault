import { GENRE_OPTIONS, getGenreLabel } from './genres';

describe('genres', () => {
  it('nie powinny się powtarzać ani wartości, ani nazwy', () => {
    const values = GENRE_OPTIONS.map((option) => option.value);
    const labels = GENRE_OPTIONS.map((option) => option.label.toLowerCase());

    expect(new Set(values).size).toBe(values.length);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('powinny być ułożone alfabetycznie, z „Inny” na końcu', () => {
    const labels = GENRE_OPTIONS.map((option) => option.label);

    expect(labels.at(-1)).toBe('Inny');
    expect(labels.slice(0, -1)).toEqual(
      [...labels.slice(0, -1)].sort((a, b) => a.localeCompare(b, 'pl')),
    );
  });

  it('getGenreLabel zwraca polską nazwę, a nieznaną wartość bez zmian', () => {
    expect(getGenreLabel('Walking Simulator')).toBe('Symulator chodzenia');
    expect(getGenreLabel('Coś własnego')).toBe('Coś własnego');
    expect(getGenreLabel(null)).toBe('');
  });
});
