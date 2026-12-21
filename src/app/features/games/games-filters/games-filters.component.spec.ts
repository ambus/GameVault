import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GamesFilters, GamesStore } from '../games.store';
import { GamesFiltersComponent } from './games-filters.component';

describe('GamesFiltersComponent', () => {
  let fixture: ComponentFixture<GamesFiltersComponent>;
  let filters: ReturnType<typeof signal<GamesFilters>>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const toggle = (): HTMLButtonElement => element().querySelector('.filters-toggle')!;

  beforeEach(async () => {
    filters = signal<GamesFilters>({});
    const sortBy = signal({ field: 'purchaseDate', direction: 'desc' as 'asc' | 'desc' });

    await TestBed.configureTestingModule({
      imports: [GamesFiltersComponent],
      providers: [
        {
          provide: GamesStore,
          useValue: {
            filters,
            sortBy,
            allTags: signal<string[]>([]),
            setFilters: (next: GamesFilters) => filters.set(next),
            setSortBy: (field: string, direction: 'asc' | 'desc') =>
              sortBy.set({ field, direction }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GamesFiltersComponent);
    fixture.detectChanges();
  });

  it('chowa panel filtrów po wejściu i pokazuje sam podgląd', () => {
    expect(element().querySelector('.filters-panel')).toBeNull();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(element().querySelector('.sort-summary')?.textContent).toContain('Data zakupu');
    expect(element().querySelector('.no-filters')?.textContent).toContain('Wszystkie gry');
  });

  it('otwiera i zamyka panel przyciskiem', () => {
    toggle().click();
    fixture.detectChanges();
    expect(element().querySelector('.filters-panel')).not.toBeNull();
    expect(toggle().getAttribute('aria-expanded')).toBe('true');

    toggle().click();
    fixture.detectChanges();
    expect(element().querySelector('.filters-panel')).toBeNull();
  });

  it('podpisuje każde pole, więc widać, który filtr pożyczenia jest który', () => {
    toggle().click();
    fixture.detectChanges();

    const labels = [...element().querySelectorAll<HTMLLabelElement>('.filter-field label')];
    expect(labels.map((label) => label.textContent?.trim())).toEqual([
      'Sortuj według',
      'Kolejność',
      'Rodzaj',
      'Gatunek',
      'Platforma',
      'Minimalna ocena',
      'Pożyczona komuś',
      'Pożyczona od kogoś',
      'Status',
      'Tagi',
    ]);
    for (const label of labels) {
      expect(element().querySelector(`[id="${label.htmlFor}"]`)).not.toBeNull();
    }
  });

  it('pokazuje włączone filtry i ich liczbę przy zamkniętym panelu', () => {
    filters.set({ status: 'completed', tags: ['coop'] });
    fixture.detectChanges();

    const chips = [...element().querySelectorAll('.filter-chip-label')].map((chip) =>
      chip.textContent?.trim(),
    );
    expect(chips).toEqual(['Status: Ukończona', '#coop']);
    expect(element().querySelector('.filters-count')?.textContent).toContain('2');
    expect(element().querySelector('.no-filters')).toBeNull();
  });

  it('wyłącza pojedynczy filtr z podglądu', () => {
    filters.set({ status: 'completed', rating: 8 });
    fixture.detectChanges();

    element()
      .querySelector<HTMLButtonElement>('[aria-label="Wyłącz filtr: Status: Ukończona"]')!
      .click();
    fixture.detectChanges();

    expect(filters()).toEqual({ rating: 8 });
  });

  it('czyści wszystkie filtry', () => {
    filters.set({ status: 'completed', rating: 8 });
    fixture.detectChanges();

    element().querySelector<HTMLButtonElement>('.clear-filters')!.click();
    fixture.detectChanges();

    expect(filters()).toEqual({});
    expect(element().querySelector('.clear-filters')).toBeNull();
  });
});
