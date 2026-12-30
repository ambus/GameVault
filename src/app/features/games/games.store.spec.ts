import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { GamesService } from './games.service';
import { GamesStore } from './games.store';
import { Game } from './games.types';

describe('GamesStore', () => {
  const mockGames: Game[] = [
    {
      id: '1',
      name: 'Test',
      genre: 'RPG',
      platforms: ['PC'],
      purchaseDate: '2020-01-01',
      rating: 8
    }
  ];

  const isAuthenticated = signal(true);
  let watchAll: ReturnType<typeof vi.fn<() => Observable<Game[]>>>;

  function createStore(): GamesStore {
    TestBed.configureTestingModule({
      providers: [
        GamesStore,
        MessageService,
        { provide: AuthService, useValue: { isAuthenticated } },
        {
          provide: GamesService,
          useValue: {
            watchAll,
            create: () => of('new-id'),
            update: () => of(undefined),
            delete: () => of(undefined)
          }
        }
      ]
    });
    return TestBed.inject(GamesStore);
  }

  beforeEach(() => {
    isAuthenticated.set(true);
    watchAll = vi.fn(() => of(mockGames));
  });

  it('powinien załadować listę gier po zalogowaniu', () => {
    // Arrange
    const store = createStore();

    // Act
    TestBed.tick();

    // Assert
    expect(store.games().length).toBe(1);
    expect(store.games()[0].name).toBe('Test');
    expect(store.loading()).toBe(false);
    expect(store.loadFailed()).toBe(false);
  });

  it('powinien domyślnie sortować od najnowszej premiery, a gry bez daty dawać na koniec', () => {
    // Arrange
    watchAll = vi.fn(() =>
      of<Game[]>([
        { id: 'old', name: 'A', releaseDate: '2019-10-31', purchaseDate: '2026-01-01' },
        { id: 'undated', name: 'B', purchaseDate: '2026-12-01' },
        { id: 'new', name: 'C', releaseDate: '2026-03-31', purchaseDate: '2025-01-01' },
      ]),
    );
    const store = createStore();

    // Act
    TestBed.tick();

    // Assert
    expect(store.filteredGames().map((game) => game.id)).toEqual(['new', 'old', 'undated']);
  });

  it('powinien zgłosić nieudany zapis komunikatem i zwrócić false', async () => {
    // Arrange
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const store = createStore();
    const api = TestBed.inject(GamesService);
    const addMessage = vi.spyOn(TestBed.inject(MessageService), 'add');
    vi.spyOn(api, 'create').mockReturnValue(throwError(() => new Error('offline')));

    // Act & Assert
    expect(await store.upsert({ id: '', name: 'Hades' })).toBe(false);
    expect(addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'error', summary: 'Nie zapisano: Hades' }),
    );
    expect(await store.upsert({ id: '1', name: 'Hades' })).toBe(true);
    expect(addMessage).toHaveBeenCalledTimes(1);
  });

  it('nie powinien nasłuchiwać listy gier bez zalogowania', () => {
    // Arrange
    isAuthenticated.set(false);
    const store = createStore();

    // Act
    TestBed.tick();

    // Assert
    expect(watchAll).not.toHaveBeenCalled();
    expect(store.games()).toEqual([]);
  });

  it('powinien pokazywać ładowanie, dopóki nie przyjdzie pierwsza lista', () => {
    // Arrange
    watchAll.mockReturnValue(NEVER);
    const store = createStore();

    // Act
    TestBed.tick();

    // Assert
    expect(store.loading()).toBe(true);
  });

  it('powinien zgłosić błąd i wczytać listę ponownie po reload()', () => {
    // Arrange
    watchAll.mockReturnValueOnce(throwError(() => new Error('permission-denied')));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const store = createStore();
    TestBed.tick();
    expect(store.loadFailed()).toBe(true);
    expect(store.loading()).toBe(false);

    // Act
    store.reload();
    TestBed.tick();

    // Assert
    expect(store.loadFailed()).toBe(false);
    expect(store.games().length).toBe(1);
  });
});



describe('GamesStore — DLC', () => {
  let store: GamesStore;
  const update = vi.fn(() => of(undefined));
  const remove = vi.fn(() => of(undefined));

  const games: Game[] = [
    { id: 'base', name: 'Wiedźmin 3', platforms: ['PC', 'Nintendo Switch'] },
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
        MessageService,
        { provide: AuthService, useValue: { isAuthenticated: signal(true) } },
        {
          provide: GamesService,
          useValue: {
            watchAll: () => NEVER,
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
      { label: 'Wiedźmin 3 (PC, Nintendo Switch)', value: 'base' },
    ]);
  });

  it('powinien filtrować po rodzaju (gra / DLC)', () => {
    // Act & Assert
    store.setFilters({ type: 'dlc' });
    expect(store.filteredGames().map((g) => g.id).sort()).toEqual(['dlc-a', 'dlc-b']);

    store.setFilters({ type: 'game' });
    expect(store.filteredGames().map((g) => g.id).sort()).toEqual(['base', 'other']);
  });

  it('powinien znajdować grę po każdej z jej platform', () => {
    // Act & Assert
    store.setFilters({ platform: 'PC' });
    expect(store.filteredGames().map((g) => g.id)).toEqual(['base']);

    store.setFilters({ platform: 'Nintendo Switch' });
    expect(store.filteredGames().map((g) => g.id)).toEqual(['base']);

    store.setFilters({ platform: 'Mac' });
    expect(store.filteredGames()).toEqual([]);
  });

  it('powinien pokazać zmianę od razu, a po nieudanym zapisie wrócić do poprzednich danych', async () => {
    // Arrange
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const platforms = (): string[] | undefined => store.gamesById().get('base')?.platforms;

    // Act & Assert
    const saving = store.upsert({ id: 'base', name: 'Wiedźmin 3', platforms: ['Mac'] });
    expect(platforms()).toEqual(['Mac']);
    expect(await saving).toBe(true);
    expect(platforms()).toEqual(['Mac']);

    update.mockReturnValueOnce(throwError(() => new Error('offline')));
    expect(await store.upsert({ id: 'base', name: 'Wiedźmin 3', platforms: ['PC'] })).toBe(false);
    expect(platforms()).toEqual(['Mac']);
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

  it('powinien pokazać komunikat, gdy zapis się nie uda', async () => {
    // Arrange
    update.mockReturnValueOnce(throwError(() => new Error('offline')));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const add = vi.spyOn(TestBed.inject(MessageService), 'add');

    // Act
    await store.upsert({ id: 'other', name: 'Hades' });

    // Assert
    expect(add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
  });
});
