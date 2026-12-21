import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { formatDateToIsoDate } from '../../core/utils/date.utils';
import { GamesStore } from '../games/games.store';
import {
  PhysicalReleaseDialogComponent,
  PhysicalReleaseSaveEvent,
} from './physical-release-dialog/physical-release-dialog.component';
import { ReleasesStore } from './releases.store';
import {
  CalendarEntry,
  CalendarEntryKind,
  PhysicalRelease,
  ReleasePlatform,
} from './releases.types';
import { buildCalendar, filterEntries, normalizeTitle, toCalendarEntries } from './releases.utils';

interface Option<T> {
  label: string;
  value: T;
}

@Component({
  selector: 'app-releases-calendar',
  imports: [
    NgTemplateOutlet,
    FormsModule,
    ButtonModule,
    SelectButtonModule,
    TagModule,
    ToggleSwitchModule,
    TooltipModule,
    PhysicalReleaseDialogComponent,
  ],
  templateUrl: './releases-calendar.component.html',
  styleUrl: './releases-calendar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReleasesCalendarComponent {
  private readonly store = inject(ReleasesStore);
  private readonly gamesStore = inject(GamesStore);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);

  readonly loading = this.store.loading;
  readonly nintendoError = this.store.nintendoError;
  readonly physicalError = this.store.physicalError;
  readonly watchedError = this.store.watchedError;
  readonly storeError = this.store.storeError;
  readonly watchedCount = computed(() => this.store.watched().length);
  readonly fetchedAt = this.store.fetchedAt;

  readonly platformOptions: Option<ReleasePlatform | null>[] = [
    { label: 'Wszystkie', value: null },
    { label: 'Switch', value: 'switch' },
    { label: 'Switch 2', value: 'switch2' },
  ];

  readonly kindOptions: Option<CalendarEntryKind | null>[] = [
    { label: 'Wszystko', value: null },
    { label: 'Premiery gier', value: 'game' },
    { label: 'Wydania pudełkowe', value: 'physical' },
  ];

  readonly platform = signal<ReleasePlatform | null>(null);
  readonly kind = signal<CalendarEntryKind | null>(null);
  readonly watchedOnly = signal(false);

  readonly dialogVisible = signal(false);
  readonly dialogInitial = signal<Partial<PhysicalRelease> | null>(null);
  readonly saving = signal(false);

  private readonly today = formatDateToIsoDate(new Date());

  private readonly ownedTitles = computed(
    () => new Set(this.gamesStore.games().map((game) => normalizeTitle(String(game.name ?? '')))),
  );

  private readonly entries = computed(() =>
    toCalendarEntries(
      this.store.nintendoItems(),
      this.store.physicalReleases(),
      this.ownedTitles(),
      this.store.watchedKeys(),
      this.store.storeItems(),
    ),
  );

  readonly calendar = computed(() =>
    buildCalendar(
      filterEntries(this.entries(), {
        platform: this.platform(),
        kind: this.kind(),
        watchedOnly: this.watchedOnly(),
        query: this.gamesStore.query(),
        today: this.today,
      }),
      this.today,
    ),
  );

  readonly fetchedAtLabel = computed(() => this.formatFetchedAt(this.fetchedAt()));
  readonly storeFetchedAtLabel = computed(() => this.formatFetchedAt(this.store.storeFetchedAt()));

  constructor() {
    void this.store.load();
  }

  private formatFetchedAt(fetchedAt: string | null): string | null {
    return fetchedAt
      ? new Date(fetchedAt).toLocaleString('pl-PL', { dateStyle: 'medium', timeStyle: 'short' })
      : null;
  }

  reload(): void {
    void this.store.load(true);
  }

  setPlatform(value: ReleasePlatform | null): void {
    this.platform.set(value ?? null);
  }

  setKind(value: CalendarEntryKind | null): void {
    this.kind.set(value ?? null);
  }

  async toggleWatch(entry: CalendarEntry): Promise<void> {
    try {
      const isWatched = await this.store.toggleWatch(entry);
      this.messageService.add({
        severity: 'info',
        summary: isWatched ? 'Obserwujesz' : 'Nie obserwujesz',
        detail: entry.title,
        life: 2000,
      });
    } catch {
      this.messageService.add({
        severity: 'error',
        summary: 'Błąd',
        detail: 'Nie udało się zapisać obserwowania gry.',
      });
    }
  }

  openAddDialog(entry?: CalendarEntry): void {
    this.dialogInitial.set(
      entry
        ? {
            title: entry.title,
            platform: entry.platform,
            releaseDate: entry.precision === 'day' ? entry.releaseDate : undefined,
            nintendoId: entry.nintendoId,
          }
        : null,
    );
    this.dialogVisible.set(true);
  }

  openEditDialog(entry: CalendarEntry): void {
    const release = this.store
      .physicalReleases()
      .find((item) => item.id === entry.physicalReleaseId);
    if (!release) {
      return;
    }
    this.dialogInitial.set(release);
    this.dialogVisible.set(true);
  }

  async onSave(event: PhysicalReleaseSaveEvent): Promise<void> {
    this.saving.set(true);
    try {
      await this.store.savePhysical(event.draft, event.id);
      this.dialogVisible.set(false);
      this.messageService.add({
        severity: 'success',
        summary: event.id ? 'Zapisano' : 'Dodano',
        detail: `Wydanie pudełkowe: ${event.draft.title}`,
      });
    } catch {
      this.messageService.add({
        severity: 'error',
        summary: 'Błąd',
        detail: 'Nie udało się zapisać wydania pudełkowego.',
      });
    } finally {
      this.saving.set(false);
    }
  }

  confirmRemove(entry: CalendarEntry): void {
    const id = entry.physicalReleaseId;
    if (!id) {
      return;
    }
    this.confirmationService.confirm({
      message: `Usunąć wydanie pudełkowe „${entry.title}”?`,
      header: 'Potwierdzenie usunięcia',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Usuń',
      rejectLabel: 'Anuluj',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary' },
      accept: async () => {
        try {
          await this.store.removePhysical(id);
          this.messageService.add({
            severity: 'success',
            summary: 'Usunięto',
            detail: 'Wydanie pudełkowe zostało usunięte.',
          });
        } catch {
          this.messageService.add({
            severity: 'error',
            summary: 'Błąd',
            detail: 'Nie udało się usunąć wydania pudełkowego.',
          });
        }
      },
    });
  }
}
