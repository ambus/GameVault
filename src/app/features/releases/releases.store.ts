import { Injectable, computed, inject, signal } from '@angular/core';
import { PhysicalReleasesService } from './physical-releases.service';
import { ReleasesApiError, ReleasesApiService } from './releases-api.service';
import {
  CalendarEntry,
  NintendoReleaseItem,
  PhysicalRelease,
  PhysicalReleaseDraft,
  StoreReleaseItem,
  WatchedRelease,
} from './releases.types';
import { StoreReleasesService } from './store-releases.service';
import { WatchedReleasesService } from './watched-releases.service';

@Injectable({ providedIn: 'root' })
export class ReleasesStore {
  private readonly api = inject(ReleasesApiService);
  private readonly physicalApi = inject(PhysicalReleasesService);
  private readonly watchedApi = inject(WatchedReleasesService);
  private readonly storeApi = inject(StoreReleasesService);

  readonly nintendoItems = signal<NintendoReleaseItem[]>([]);
  readonly physicalReleases = signal<PhysicalRelease[]>([]);
  readonly storeItems = signal<StoreReleaseItem[]>([]);
  readonly storeFetchedAt = signal<string | null>(null);
  readonly watched = signal<WatchedRelease[]>([]);
  readonly watchedKeys = computed(() => new Set(this.watched().map((item) => item.watchKey)));
  readonly fetchedAt = signal<string | null>(null);
  readonly loading = signal(false);
  readonly nintendoError = signal<string | null>(null);
  readonly physicalError = signal<string | null>(null);
  readonly watchedError = signal<string | null>(null);
  readonly storeError = signal<string | null>(null);

  private loaded = false;

  async load(force = false): Promise<void> {
    if ((this.loaded && !force) || this.loading()) {
      return;
    }
    this.loading.set(true);
    await Promise.all([this.loadNintendo(), this.loadPhysical(), this.loadWatched(), this.loadStores()]);
    this.loaded = true;
    this.loading.set(false);
  }

  async savePhysical(draft: PhysicalReleaseDraft, id?: string): Promise<void> {
    if (id) {
      await this.physicalApi.update(id, draft);
    } else {
      await this.physicalApi.create(draft);
    }
    await this.loadPhysical();
  }

  async removePhysical(id: string): Promise<void> {
    await this.physicalApi.delete(id);
    await this.loadPhysical();
  }

  /**
   * Przełącza obserwowanie gry. Interfejs zmienia się od razu,
   * a przy błędzie zapisu stan jest przywracany i błąd przekazywany dalej.
   */
  async toggleWatch(entry: CalendarEntry): Promise<boolean> {
    const previous = this.watched();
    const wasWatched = this.watchedKeys().has(entry.watchKey);

    try {
      if (wasWatched) {
        this.watched.set(previous.filter((item) => item.watchKey !== entry.watchKey));
        await this.watchedApi.unwatch(entry.watchKey);
      } else {
        const release: WatchedRelease = {
          watchKey: entry.watchKey,
          title: entry.title,
          platform: entry.platform,
          createdAt: new Date().toISOString(),
        };
        this.watched.set([...previous, release]);
        await this.watchedApi.watch(release);
      }
      return !wasWatched;
    } catch (error) {
      this.watched.set(previous);
      throw error;
    }
  }

  private async loadWatched(): Promise<void> {
    try {
      this.watched.set(await this.watchedApi.list());
      this.watchedError.set(null);
    } catch {
      this.watchedError.set('Nie udało się wczytać obserwowanych gier z bazy.');
    }
  }

  private async loadNintendo(): Promise<void> {
    try {
      const payload = await this.api.fetchUpcoming();
      this.nintendoItems.set(payload.items);
      this.fetchedAt.set(payload.fetchedAt);
      this.nintendoError.set(null);
    } catch (error) {
      this.nintendoError.set(
        error instanceof ReleasesApiError ? error.message : 'Nie udało się pobrać premier gier.',
      );
    }
  }

  private async loadStores(): Promise<void> {
    try {
      const snapshot = await this.storeApi.getLatest();
      this.storeItems.set(snapshot?.items ?? []);
      this.storeFetchedAt.set(snapshot?.fetchedAt || null);
      this.storeError.set(null);
    } catch {
      this.storeError.set('Nie udało się wczytać premier ze sklepów (Perfect Blue, Ultima).');
    }
  }

  private async loadPhysical(): Promise<void> {
    try {
      this.physicalReleases.set(await this.physicalApi.list());
      this.physicalError.set(null);
    } catch {
      this.physicalError.set('Nie udało się wczytać wydań pudełkowych z bazy.');
    }
  }
}
