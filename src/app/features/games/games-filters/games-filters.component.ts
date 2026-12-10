import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { GamesStore } from '../games.store';
import { GameType } from '../games.types';
import { GAME_FORM_FIELDS } from '../schema/games-form.schema';
import {
  ActiveFilterChip,
  buildActiveFilterChips,
  FilterOption,
  removeFilterChip,
} from './games-filters.utils';

/**
 * Pobiera opcje dla danego pola z schema
 */
function getOptionsFromSchema(fieldName: string): FilterOption[] {
  const field = GAME_FORM_FIELDS.find((f) => f.name === fieldName);
  if (!field || !field.options) {
    return [];
  }
  return field.options.map((opt) => ({
    label: opt.label,
    value: opt.value as string | number | boolean | null,
  }));
}

/**
 * Tworzy opcje dla filtra rating (5+, 6+, 7+, 8+, 9+, 10)
 */
function getRatingOptions(): FilterOption[] {
  return [
    { label: 'Wszystkie oceny', value: null },
    { label: '5+', value: 5 },
    { label: '6+', value: 6 },
    { label: '7+', value: 7 },
    { label: '8+', value: 8 },
    { label: '9+', value: 9 },
    { label: '10', value: 10 },
  ];
}

/**
 * Tworzy opcje dla filtra isBorrowed
 */
function getIsBorrowedOptions(): FilterOption[] {
  return [
    { label: 'Wszystkie', value: null },
    { label: 'Pożyczona komuś', value: true },
    { label: 'Nie pożyczona komuś', value: false },
  ];
}

/**
 * Tworzy opcje dla filtra isBorrowedFrom
 */
function getIsBorrowedFromOptions(): FilterOption[] {
  return [
    { label: 'Wszystkie', value: null },
    { label: 'Pożyczona od kogoś', value: true },
    { label: 'Własna (nie pożyczona)', value: false },
  ];
}

/**
 * Dodaje opcję "Wszystkie" na początku listy opcji
 */
function addAllOption(options: FilterOption[], allLabel: string): FilterOption[] {
  return [{ label: allLabel, value: null }, ...options];
}

@Component({
  standalone: true,
  selector: 'app-games-filters',
  imports: [SelectModule, ButtonModule, FormsModule, AutoCompleteModule],
  templateUrl: './games-filters.component.html',
  styleUrl: './games-filters.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GamesFiltersComponent {
  private readonly store = inject(GamesStore);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly currentFilters = computed(() => this.store.filters());
  readonly currentSortBy = computed(() => this.store.sortBy());

  // Pobieramy opcje ze schema i dodajemy opcję "Wszystkie"
  readonly typeOptions = addAllOption(getOptionsFromSchema('type'), 'Gry i DLC');

  readonly genreOptions = addAllOption(getOptionsFromSchema('genre'), 'Wszystkie gatunki');

  readonly platformOptions = addAllOption(getOptionsFromSchema('platform'), 'Wszystkie platformy');

  readonly statusOptions = addAllOption(getOptionsFromSchema('status'), 'Wszystkie statusy');

  // Rating i isBorrowed nie mają opcji w schema, więc tworzymy je programatycznie
  readonly ratingOptions = getRatingOptions();
  readonly isBorrowedOptions = getIsBorrowedOptions();
  readonly isBorrowedFromOptions = getIsBorrowedFromOptions();

  // Pobieramy dostępne tagi z store
  readonly availableTags = computed(() => this.store.allTags());
  private readonly tagSuggestionsSignal = signal<string[]>([]);

  // Wartości dla ngModel z p-select (nie signals, bo ngModel wymaga zwykłych właściwości)
  selectedTypeValue: GameType | null = null;
  selectedGenreValue: string | null = null;
  selectedPlatformValue: string | null = null;
  selectedRatingValue: number | null = null;
  selectedIsBorrowedValue: boolean | null = null;
  selectedIsBorrowedFromValue: boolean | null = null;
  selectedStatusValue: string | null = null;
  selectedTagsValue: string[] = [];
  selectedSortByValue: string = 'purchaseDate';
  selectedSortDirectionValue: 'asc' | 'desc' = 'desc';

  readonly sortByOptions = [
    { label: 'Nazwa', value: 'name' },
    { label: 'Data zakupu', value: 'purchaseDate' },
    { label: 'Data ukończenia', value: 'completionDate' },
    { label: 'Data premiery', value: 'releaseDate' },
    { label: 'Ocena', value: 'rating' },
    { label: 'Status', value: 'status' },
    { label: 'Platforma', value: 'platform' },
  ];

  readonly sortDirectionOptions = [
    { label: 'Rosnąco', value: 'asc' },
    { label: 'Malejąco', value: 'desc' },
  ];

  /** Panel z polami filtrów i sortowania jest domyślnie schowany */
  readonly panelOpen = signal(false);

  readonly activeFilterChips = computed<ActiveFilterChip[]>(() =>
    buildActiveFilterChips(this.currentFilters(), {
      type: this.typeOptions,
      genre: this.genreOptions,
      platform: this.platformOptions,
      status: this.statusOptions,
    }),
  );

  readonly sortSummary = computed(() => {
    const { field, direction } = this.currentSortBy();
    const label = this.sortByOptions.find((option) => option.value === field)?.label ?? field;
    return {
      label,
      directionLabel: direction === 'asc' ? 'rosnąco' : 'malejąco',
      icon: direction === 'asc' ? 'pi pi-sort-amount-up-alt' : 'pi pi-sort-amount-down',
    };
  });

  constructor() {
    // Synchronizacja wartości z store do właściwości (tylko w jedną stronę)
    effect(() => {
      const type = this.currentFilters().type;
      if (this.selectedTypeValue !== (type ?? null)) {
        this.selectedTypeValue = type ?? null;
        this.cdr.markForCheck();
      }
    });

    effect(() => {
      const genre = this.currentFilters().genre;
      const currentValue = this.selectedGenreValue;
      if (currentValue !== (genre || null)) {
        this.selectedGenreValue = genre || null;
        this.cdr.markForCheck();
      }
    });

    effect(() => {
      const platform = this.currentFilters().platform;
      const currentValue = this.selectedPlatformValue;
      if (currentValue !== (platform || null)) {
        this.selectedPlatformValue = platform || null;
        this.cdr.markForCheck();
      }
    });

    effect(() => {
      const rating = this.currentFilters().rating;
      const currentValue = this.selectedRatingValue;
      if (currentValue !== (rating ?? null)) {
        this.selectedRatingValue = rating ?? null;
        this.cdr.markForCheck();
      }
    });

    effect(() => {
      const isBorrowed = this.currentFilters().isBorrowed;
      const currentValue = this.selectedIsBorrowedValue;
      if (currentValue !== (isBorrowed ?? null)) {
        this.selectedIsBorrowedValue = isBorrowed ?? null;
        this.cdr.markForCheck();
      }
    });

    effect(() => {
      const isBorrowedFrom = this.currentFilters().isBorrowedFrom;
      const currentValue = this.selectedIsBorrowedFromValue;
      if (currentValue !== (isBorrowedFrom ?? null)) {
        this.selectedIsBorrowedFromValue = isBorrowedFrom ?? null;
        this.cdr.markForCheck();
      }
    });

    effect(() => {
      const status = this.currentFilters().status;
      const currentValue = this.selectedStatusValue;
      if (currentValue !== (status || null)) {
        this.selectedStatusValue = status || null;
        this.cdr.markForCheck();
      }
    });

    effect(() => {
      const tags = this.currentFilters().tags;
      const currentValue = this.selectedTagsValue;
      const tagsArray = tags || [];
      if (JSON.stringify(currentValue.sort()) !== JSON.stringify(tagsArray.sort())) {
        this.selectedTagsValue = [...tagsArray];
        this.cdr.markForCheck();
      }
    });

    effect(() => {
      const sortBy = this.currentSortBy();
      if (sortBy.field !== this.selectedSortByValue) {
        this.selectedSortByValue = sortBy.field;
        this.cdr.markForCheck();
      }
      if (sortBy.direction !== this.selectedSortDirectionValue) {
        this.selectedSortDirectionValue = sortBy.direction;
        this.cdr.markForCheck();
      }
    });
  }

  onTypeChange(type: unknown): void {
    const typeValue = type as GameType | null | undefined;
    const newFilters = { ...this.store.filters() };

    if (typeValue === null || typeValue === undefined) {
      delete newFilters.type;
    } else {
      newFilters.type = typeValue;
    }

    this.store.setFilters(newFilters);
    this.cdr.markForCheck();
  }

  onGenreChange(genre: unknown): void {
    const genreValue = genre as string | null | undefined;
    const currentFilters = this.store.filters();
    const newFilters = { ...currentFilters };

    if (genreValue === null || genreValue === undefined) {
      delete newFilters.genre;
    } else {
      newFilters.genre = genreValue;
    }

    this.store.setFilters(newFilters);
    this.cdr.markForCheck();
  }

  onPlatformChange(platform: unknown): void {
    const platformValue = platform as string | null | undefined;
    const currentFilters = this.store.filters();
    const newFilters = { ...currentFilters };

    if (platformValue === null || platformValue === undefined) {
      delete newFilters.platform;
    } else {
      newFilters.platform = platformValue;
    }

    this.store.setFilters(newFilters);
    this.cdr.markForCheck();
  }

  onRatingChange(rating: unknown): void {
    const ratingValue = rating as number | null | undefined;
    const currentFilters = this.store.filters();
    const newFilters = { ...currentFilters };

    if (ratingValue === null || ratingValue === undefined) {
      delete newFilters.rating;
    } else {
      newFilters.rating = ratingValue;
    }

    this.store.setFilters(newFilters);
    this.cdr.markForCheck();
  }

  onIsBorrowedChange(isBorrowed: unknown): void {
    const isBorrowedValue = isBorrowed as boolean | null | undefined;
    const currentFilters = this.store.filters();
    const newFilters = { ...currentFilters };

    if (isBorrowedValue === null || isBorrowedValue === undefined) {
      delete newFilters.isBorrowed;
    } else {
      newFilters.isBorrowed = isBorrowedValue;
    }

    this.store.setFilters(newFilters);
    this.cdr.markForCheck();
  }

  onIsBorrowedFromChange(isBorrowedFrom: unknown): void {
    const isBorrowedFromValue = isBorrowedFrom as boolean | null | undefined;
    const currentFilters = this.store.filters();
    const newFilters = { ...currentFilters };

    if (isBorrowedFromValue === null || isBorrowedFromValue === undefined) {
      delete newFilters.isBorrowedFrom;
    } else {
      newFilters.isBorrowedFrom = isBorrowedFromValue;
    }

    this.store.setFilters(newFilters);
    this.cdr.markForCheck();
  }

  onStatusChange(status: unknown): void {
    const statusValue = status as string | null | undefined;
    const currentFilters = this.store.filters();
    const newFilters = { ...currentFilters };

    if (statusValue === null || statusValue === undefined) {
      delete newFilters.status;
    } else {
      newFilters.status = statusValue;
    }

    this.store.setFilters(newFilters);
    this.cdr.markForCheck();
  }

  onTagsChange(tags: string[]): void {
    const currentFilters = this.store.filters();
    const newFilters = { ...currentFilters };

    if (!tags || tags.length === 0) {
      delete newFilters.tags;
    } else {
      newFilters.tags = tags;
    }

    this.store.setFilters(newFilters);
    this.cdr.markForCheck();
  }

  onTagSearch(event: { query: string }): void {
    const query = event.query?.toLowerCase() || '';
    const allTags = this.availableTags();
    const currentTags = this.selectedTagsValue || [];
    const existingTags = currentTags.map((tag) => tag.toLowerCase());

    // Filtruj tagi na podstawie zapytania i wyklucz już wybrane
    const suggestions = allTags
      .filter(
        (tag) => tag.toLowerCase().includes(query) && !existingTags.includes(tag.toLowerCase()),
      )
      .slice(0, 10);

    this.tagSuggestionsSignal.set(suggestions);
    this.cdr.markForCheck();
  }

  get tagSuggestions(): string[] {
    return this.tagSuggestionsSignal();
  }

  onSortByChange(sortBy: unknown): void {
    const sortByValue = sortBy as string;
    this.store.setSortBy(sortByValue, this.selectedSortDirectionValue);
    this.cdr.markForCheck();
  }

  onSortDirectionChange(direction: unknown): void {
    const directionValue = direction as 'asc' | 'desc';
    this.store.setSortBy(this.selectedSortByValue, directionValue);
    this.cdr.markForCheck();
  }

  togglePanel(): void {
    this.panelOpen.update((open) => !open);
  }

  removeChip(chip: ActiveFilterChip): void {
    this.store.setFilters(removeFilterChip(this.store.filters(), chip));
  }

  clearFilters(): void {
    this.store.setFilters({});
  }

  readonly hasActiveFilters = computed(() => this.activeFilterChips().length > 0);
}
