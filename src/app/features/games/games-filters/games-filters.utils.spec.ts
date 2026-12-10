import {
  buildActiveFilterChips,
  FilterLabelSources,
  removeFilterChip,
} from './games-filters.utils';

const sources: FilterLabelSources = {
  type: [
    { label: 'Gry i DLC', value: null },
    { label: 'DLC', value: 'dlc' },
  ],
  genre: [{ label: 'Akcja', value: 'Action' }],
  platform: [{ label: 'Nintendo Switch', value: 'Nintendo Switch' }],
  status: [{ label: 'Ukończona', value: 'completed' }],
};

describe('buildActiveFilterChips', () => {
  it('nie zwraca nic, gdy żaden filtr nie jest włączony', () => {
    expect(buildActiveFilterChips({}, sources)).toEqual([]);
  });

  it('pokazuje nazwy wartości zamiast surowych kluczy', () => {
    const labels = buildActiveFilterChips(
      { type: 'dlc', genre: 'Action', platform: 'Nintendo Switch', status: 'completed' },
      sources,
    ).map((chip) => chip.label);

    expect(labels).toEqual([
      'Rodzaj: DLC',
      'Gatunek: Akcja',
      'Platforma: Nintendo Switch',
      'Status: Ukończona',
    ]);
  });

  it('opisuje ocenę, pożyczanie i tagi', () => {
    const labels = buildActiveFilterChips(
      { rating: 7, isBorrowed: false, isBorrowedFrom: true, tags: ['coop', 'retro'] },
      sources,
    ).map((chip) => chip.label);

    expect(labels).toEqual([
      'Ocena: 7+',
      'Nie pożyczona komuś',
      'Pożyczona od kogoś',
      '#coop',
      '#retro',
    ]);
  });

  it('pokazuje ocenę 10 bez plusa', () => {
    expect(buildActiveFilterChips({ rating: 10 }, sources)[0].label).toBe('Ocena: 10');
  });

  it('pokazuje surową wartość, gdy nie ma jej w opcjach', () => {
    expect(buildActiveFilterChips({ genre: 'Roguelike' }, sources)[0].label).toBe(
      'Gatunek: Roguelike',
    );
  });
});

describe('removeFilterChip', () => {
  it('wyłącza tylko wskazany filtr', () => {
    const filters = { platform: 'PC', rating: 8 };
    const [platformChip] = buildActiveFilterChips(filters, sources);

    expect(removeFilterChip(filters, platformChip)).toEqual({ rating: 8 });
  });

  it('wyłącza filtr z wartością false', () => {
    const filters = { isBorrowed: false };
    const [chip] = buildActiveFilterChips(filters, sources);

    expect(removeFilterChip(filters, chip)).toEqual({});
  });

  it('usuwa jeden tag i zostawia pozostałe', () => {
    const filters = { tags: ['coop', 'retro'] };
    const [coop] = buildActiveFilterChips(filters, sources);

    expect(removeFilterChip(filters, coop)).toEqual({ tags: ['retro'] });
  });

  it('usuwa cały filtr tagów po zdjęciu ostatniego tagu', () => {
    const filters = { tags: ['coop'] };
    const [coop] = buildActiveFilterChips(filters, sources);

    expect(removeFilterChip(filters, coop)).toEqual({});
  });
});
