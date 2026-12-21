import { Injectable, Signal, computed, effect, inject, signal, untracked } from '@angular/core';
import { MessageService } from 'primeng/api';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { getSaveFailedMessage } from '../../core/drafts/form-draft';
import { formatDateToIsoDate } from '../../core/utils/date.utils';
import { PortChecksService } from './port-checks.service';
import { WishlistService } from './wishlist.service';
import { MoveToWishlistDraft, PortCheck, PortWatchEntry, WishlistItem } from './wishlist.types';
import { comparePortEntries, getPortStatus, toMoveToWishlistDraft } from './wishlist-ports.utils';

function getToday(): string {
  return formatDateToIsoDate(new Date());
}

@Injectable({ providedIn: 'root' })
export class WishlistStore {
  private readonly api = inject(WishlistService);
  private readonly portChecksApi = inject(PortChecksService);
  private readonly auth = inject(AuthService);
  private readonly messages = inject(MessageService);

  readonly items = signal<WishlistItem[]>([]);
  readonly loading = signal(false);
  readonly selectedId = signal<string | null>(null);
  readonly query = signal('');

  readonly portChecks = signal<PortCheck[]>([]);
  /** Kiedy funkcja ostatnio sprawdzała porty */
  readonly portsCheckedAt = signal<string | null>(null);
  readonly checkingPorts = signal(false);
  readonly portCheckError = signal<string | null>(null);
  // Gra dodana w trakcie sprawdzania wymaga kolejnego sprawdzenia
  private portRecheckRequested = false;

  readonly selectedItem: Signal<WishlistItem | null> = computed(() => {
    const id = this.selectedId();
    return this.items().find((item) => item.id === id) ?? null;
  });

  /** Gry do kupienia (bez czekających na port) */
  readonly filteredItems: Signal<WishlistItem[]> = computed(() => {
    const q = this.query().toLowerCase();

    const filtered = this.items().filter((item) => {
      const name = (item.name ?? '').toLowerCase();
      const comment = (item.comment ?? '').toLowerCase();

      return !item.awaitingPort && (!q || name.includes(q) || comment.includes(q));
    });

    return filtered.sort((a, b) => {
      const dateA = a.releaseDate;
      const dateB = b.releaseDate;

      // Pieces without a date first (interpreted as already released)
      if (!dateA && dateB) return -1;
      if (dateA && !dateB) return 1;

      // Both have dates, sort by earliest first
      if (dateA && dateB && dateA !== dateB) {
        return dateA.localeCompare(dateB);
      }

      // Both missing dates or dates are equal, sort by name
      return (a.name ?? '').localeCompare(b.name ?? '');
    });
  });

  private readonly portChecksById = computed(
    () => new Map(this.portChecks().map((check) => [check.wishlistId, check])),
  );

  readonly portWatchEntries: Signal<PortWatchEntry[]> = computed(() => {
    const checks = this.portChecksById();
    const today = getToday();
    return this.items()
      .filter((item) => item.awaitingPort)
      .map((item) => ({ item, status: getPortStatus(item, checks.get(item.id), today) }))
      .sort(comparePortEntries);
  });

  /** Gry czekające na port, które mają już wersję na Switcha (wydaną albo zapowiedzianą) */
  readonly foundPortsCount = computed(
    () => this.portWatchEntries().filter((entry) => entry.status.kind === 'found').length,
  );

  constructor() {
    // Wczytanie po zalogowaniu (wcześniej pusta lista wczytywała się w kółko)
    effect(() => {
      if (this.auth.isAuthenticated()) {
        untracked(() => this.loadItems());
      }
    });
  }

  loadItems(): void {
    this.loading.set(true);
    void this.loadPortChecks();
    this.api
      .list()
      .then((items) => {
        this.items.set(items);
      })
      .catch((error: unknown) => {
        console.error('Nie udało się wczytać listy życzeń', error);
      })
      .finally(() => {
        this.loading.set(false);
      });
  }

  /** Uruchamia funkcję sprawdzającą eShop i wczytuje jej wyniki. */
  async checkPorts(): Promise<void> {
    if (this.checkingPorts()) {
      this.portRecheckRequested = true;
      return;
    }
    this.checkingPorts.set(true);
    this.portCheckError.set(null);
    try {
      do {
        this.portRecheckRequested = false;
        await this.portChecksApi.runCheck();
      } while (this.portRecheckRequested);
      await this.loadPortChecks();
    } catch (error) {
      console.error('Nie udało się sprawdzić portów', error);
      this.portCheckError.set('Nie udało się sprawdzić eShopu Nintendo. Spróbuj ponownie za chwilę.');
    } finally {
      this.checkingPorts.set(false);
    }
  }

  /** Platforma, data premiery i link portu dla formularza przenoszenia na listę życzeń. */
  getMoveToWishlistDraft(item: WishlistItem): MoveToWishlistDraft {
    return toMoveToWishlistDraft(item, this.portChecksById().get(item.id), getToday());
  }

  setQuery(query: string): void {
    this.query.set(query);
  }

  select(id: string | null): void {
    this.selectedId.set(id);
  }

  /** Zapisuje pozycję; `false`, gdy się nie udało (użytkownik widzi wtedy komunikat). */
  async upsert(item: WishlistItem): Promise<boolean> {
    const previousName = this.items().find((existing) => existing.id === item.id)?.name;
    // Nowa gra lub nowy tytuł: wynik trzeba poznać od razu, nie przy następnym sprawdzeniu
    const needsPortCheck = Boolean(item.awaitingPort) && (!item.id || previousName !== item.name);
    const { id, ...itemData } = item;

    try {
      await firstValueFrom<unknown>(id ? this.api.update(id, itemData) : this.api.create(itemData));
    } catch (error) {
      console.error('Nie udało się zapisać pozycji listy życzeń', error);
      this.messages.add(getSaveFailedMessage(item.name));
      return false;
    }

    this.loadItems();
    if (needsPortCheck) {
      void this.checkPorts();
    }
    return true;
  }

  remove(id: string): void {
    this.api.delete(id).subscribe(() => this.loadItems());
  }

  private async loadPortChecks(): Promise<void> {
    try {
      const feed = await this.portChecksApi.getLatest();
      this.portChecks.set(feed?.items ?? []);
      this.portsCheckedAt.set(feed?.fetchedAt || null);
    } catch (error) {
      console.error('Nie udało się wczytać wyników sprawdzania portów', error);
    }
  }
}
