import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { GamesService } from './games.service';
import { GamesStore } from './games.store';
import { Game } from './games.types';

describe('GamesStore', () => {
  let store: GamesStore;

  const mockGames: Game[] = [
    {
      id: '1',
      name: 'Test',
      genre: 'RPG',
      platform: 'PC',
      purchaseDate: '2020-01-01',
      rating: 8
    }
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        GamesStore,
        {
          provide: GamesService,
          useValue: {
            list: () => Promise.resolve(mockGames),
            create: () => of(true),
            update: () => of(true),
            delete: () => of(true)
          }
        }
      ]
    });

    store = TestBed.inject(GamesStore);
  });

  it('powinien załadować listę gier', async () => {
    store.loadGames();
    // Czekamy na zakończenie Promise
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(store.games().length).toBe(1);
    expect(store.games()[0].name).toBe('Test');
  });
});



describe('GamesStore — DLC', () => {
  let store: GamesStore;
  const update = vi.fn(() => of(undefined));
  const remove = vi.fn(() => of(undefined));

  const games: Game[] = [
    { id: 'base', name: 'Wiedźmin 3', platform: 'PC' },
    { id: 'dlc-b', name: 'Krew i wino', type: 'dlc', parentGameId: 'base' },
    { id: 'dlc-a', name: 'Serca z kamienia', type: 'dlc', parentGameId: 'base' },
    { id: 'other', name: 'Hades', type: 'game' },
  ];

  beforeEach(() => {
    update.mockClear();
    remove.mockClear();
    TestBed.configureTestingModule({
      providers: [
        GamesStore,
        {
          provide: GamesService,
          useValue: {
            list: () => Promise.resolve(games),
            create: () => of('new-id'),
            update,
            delete: remove,
          },
        },
      ],
    });

    store = TestBed.inject(GamesStore);
    store.games.set(games);
  });

  it('powinien grupować DLC po grze głównej, posortowane po nazwie', () => {
    // Act
    const dlcs = store.dlcsByParentId().get('base') ?? [];

    // Assert
    expect(dlcs.map((dlc) => dlc.id)).toEqual(['dlc-b', 'dlc-a']);
    expect(store.dlcsByParentId().has('other')).toBe(false);
  });

  it('powinien oferować jako grę główną tylko gry (bez DLC)', () => {
    // Act
    const options = store.parentGameOptions();

    // Assert
    expect(options).toEqual([
      { label: 'Hades', value: 'other' },
      { label: 'Wiedźmin 3 (PC)', value: 'base' },
    ]);
  });

  it('powinien filtrować po rodzaju (gra / DLC)', () => {
    // Act & Assert
    store.setFilters({ type: 'dlc' });
    expect(store.filteredGames().map((g) => g.id).sort()).toEqual(['dlc-a', 'dlc-b']);

    store.setFilters({ type: 'game' });
    expect(store.filteredGames().map((g) => g.id).sort()).toEqual(['base', 'other']);
  });

  it('powinien znajdować DLC po nazwie gry głównej', () => {
    // Act
    store.setQuery('wiedźmin');

    // Assert
    expect(store.filteredGames().map((g) => g.id).sort()).toEqual(['base', 'dlc-a', 'dlc-b']);
  });

  it('powinien odpiąć DLC przed usunięciem gry głównej', () => {
    // Act
    store.remove('base');

    // Assert
    expect(update).toHaveBeenCalledWith('dlc-b', { parentGameId: null });
    expect(update).toHaveBeenCalledWith('dlc-a', { parentGameId: null });
    expect(remove).toHaveBeenCalledWith('base');
  });
});
