import { Injectable, inject, signal } from '@angular/core';
import { PhysicalReleasesService } from './physical-releases.service';
import { ReleasesApiError, ReleasesApiService } from './releases-api.service';
import { NintendoReleaseItem, PhysicalRelease, PhysicalReleaseDraft } from './releases.types';

@Injectable({ providedIn: 'root' })
export class ReleasesStore {
  private readonly api = inject(ReleasesApiService);
  private readonly physicalApi = inject(PhysicalReleasesService);

  readonly nintendoItems = signal<NintendoReleaseItem[]>([]);
  readonly physicalReleases = signal<PhysicalRelease[]>([]);
  readonly fetchedAt = signal<string | null>(null);
  readonly loading = signal(false);
  readonly nintendoError = signal<string | null>(null);
  readonly physicalError = signal<string | null>(null);

  private loaded = false;

  async load(force = false): Promise<void> {
    if ((this.loaded && !force) || this.loading()) {
      return;
    }
    this.loading.set(true);
    await Promise.all([this.loadNintendo(), this.loadPhysical()]);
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

  private async loadPhysical(): Promise<void> {
    try {
      this.physicalReleases.set(await this.physicalApi.list());
      this.physicalError.set(null);
    } catch {
      this.physicalError.set('Nie udało się wczytać wydań pudełkowych z bazy.');
    }
  }
}
