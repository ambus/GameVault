import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { resolveImageUrl } from '../../core/utils/image.utils';
import { GamesStore } from '../games/games.store';
import { isDlc } from '../games/games.types';
import { GAME_FORM_FIELDS } from '../games/schema/games-form.schema';
import { getGenreLabel } from '../games/schema/genres';
import {
  RankedGame,
  RankingDateField,
  RankingFilters,
  RankingPeriodMode,
  buildRanking,
  getAvailableYears,
  getDefaultYear,
  getUniqueValues,
} from './ranking.utils';

interface Option<T> {
  label: string;
  value: T;
}

interface RankingRow extends RankedGame {
  coverUrl: string;
  genreLabel: string;
  statusLabel: string;
  playtimeLabel: string;
}

const PODIUM_SIZE = 3;

const MISSING_DATE_LABELS: Record<RankingDateField, string> = {
  completionDate: 'bez daty ukończenia',
  purchaseDate: 'bez daty zakupu',
  releaseDate: 'bez daty premiery',
};

@Component({
  selector: 'app-ranking',
  imports: [FormsModule, ButtonModule, DatePickerModule, SelectModule, SelectButtonModule, TableModule],
  templateUrl: './ranking.component.html',
  styleUrl: './ranking.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankingComponent {
  private readonly store = inject(GamesStore);
  // Ranking obejmuje tylko gry — DLC są pomijane
  private readonly games = computed(() => this.store.games().filter((game) => !isDlc(game)));

  readonly loading = this.store.loading;

  readonly periodModeOptions: Option<RankingPeriodMode>[] = [
    { label: 'W danym roku', value: 'year' },
    { label: 'W okresie', value: 'range' },
    { label: 'Cały czas', value: 'all-time' },
  ];

  readonly dateFieldOptions: Option<RankingDateField>[] = [
    { label: 'Data ukończenia', value: 'completionDate' },
    { label: 'Data zakupu', value: 'purchaseDate' },
    { label: 'Data premiery', value: 'releaseDate' },
  ];

  private readonly statusLabels = new Map<string, string>(
    (GAME_FORM_FIELDS.find((field) => field.name === 'status')?.options ?? []).map((option) => [
      String(option.value),
      option.label,
    ]),
  );

  readonly periodMode = signal<RankingPeriodMode>('year');
  readonly dateField = signal<RankingDateField>('completionDate');
  private readonly selectedYear = signal<number | null>(null);
  readonly dateRange = signal<Date[] | null>(null);
  readonly platform = signal<string | null>(null);
  readonly genre = signal<string | null>(null);

  readonly availableYears = computed(() =>
    getAvailableYears(this.games(), this.dateField()),
  );

  readonly yearOptions = computed<Option<number>[]>(() =>
    this.availableYears().map((year) => ({ label: String(year), value: year })),
  );

  // Wybrany rok, a gdy nie istnieje w danych dla wybranego pola daty – domyślny
  readonly year = computed(() => {
    const selected = this.selectedYear();
    return selected !== null && this.availableYears().includes(selected)
      ? selected
      : getDefaultYear(this.games(), this.dateField());
  });

  readonly platformOptions = computed<Option<string | null>[]>(() => [
    { label: 'Wszystkie platformy', value: null },
    ...getUniqueValues(this.games(), 'platforms').map((value) => ({ label: value, value })),
  ]);

  readonly genreOptions = computed<Option<string | null>[]>(() => [
    { label: 'Wszystkie gatunki', value: null },
    ...getUniqueValues(this.games(), 'genre')
      .map((value) => ({ label: getGenreLabel(value), value }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pl')),
  ]);

  readonly filters = computed<RankingFilters>(() => {
    const range = this.dateRange();
    return {
      dateField: this.dateField(),
      periodMode: this.periodMode(),
      year: this.year(),
      rangeStart: range?.[0] ?? null,
      rangeEnd: range?.[1] ?? null,
      platform: this.platform(),
      genre: this.genre(),
    };
  });

  readonly ranking = computed(() => buildRanking(this.games(), this.filters()));

  readonly rows = computed<RankingRow[]>(() =>
    this.ranking().ranked.map((entry) => {
      const playtime = entry.game['playtime'];
      return {
        ...entry,
        coverUrl: resolveImageUrl(entry.game['coverImage']),
        genreLabel: getGenreLabel(entry.game['genre']) || '-',
        statusLabel: this.statusLabels.get(String(entry.game['status'] ?? '')) ?? '-',
        playtimeLabel: typeof playtime === 'number' && playtime > 0 ? `${playtime} h` : '-',
      };
    }),
  );

  readonly podium = computed(() => this.rows().slice(0, PODIUM_SIZE));

  // Wyszukiwarka z nagłówka zawęża tabelę, ale nie zmienia miejsc w rankingu
  readonly tableRows = computed(() => {
    const query = this.store.query().trim().toLowerCase();
    const rows = this.rows();
    return query
      ? rows.filter((row) => String(row.game['name'] ?? '').toLowerCase().includes(query))
      : rows;
  });

  readonly summary = computed(() => {
    const ranked = this.ranking().ranked;
    const total = ranked.length;
    const average = total ? ranked.reduce((sum, entry) => sum + entry.rating, 0) / total : null;
    return {
      total,
      averageText: average === null ? '-' : average.toFixed(1),
      bestRating: total ? ranked[0].rating : null,
      perfectCount: ranked.filter((entry) => entry.rating === 10).length,
    };
  });

  readonly dateColumnLabel = computed(
    () => this.dateFieldOptions.find((option) => option.value === this.dateField())?.label ?? 'Data',
  );

  readonly missingDateLabel = computed(() => MISSING_DATE_LABELS[this.dateField()]);

  readonly periodLabel = computed(() => {
    const { periodMode, year, rangeStart, rangeEnd } = this.filters();
    if (periodMode === 'all-time') {
      return 'cały czas';
    }
    if (periodMode === 'year') {
      return year === null ? 'brak danych' : `rok ${year}`;
    }
    if (!rangeStart && !rangeEnd) {
      return 'dowolny okres';
    }
    const format = (date: Date | null) => date?.toLocaleDateString('pl-PL') ?? '…';
    return `${format(rangeStart)} – ${format(rangeEnd)}`;
  });

  readonly hasActiveFilters = computed(
    () =>
      this.periodMode() !== 'year' ||
      this.dateField() !== 'completionDate' ||
      this.selectedYear() !== null ||
      this.dateRange() !== null ||
      this.platform() !== null ||
      this.genre() !== null,
  );

  setPeriodMode(mode: RankingPeriodMode | null): void {
    // SelectButton zwraca null przy ponownym kliknięciu aktywnej opcji – ignorujemy
    if (mode) {
      this.periodMode.set(mode);
    }
  }

  setYear(year: number | null): void {
    this.selectedYear.set(year);
  }

  resetFilters(): void {
    this.periodMode.set('year');
    this.dateField.set('completionDate');
    this.selectedYear.set(null);
    this.dateRange.set(null);
    this.platform.set(null);
    this.genre.set(null);
  }
}
