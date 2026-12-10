import { Injectable, Signal, computed, effect, inject, signal, untracked } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { WishlistService } from './wishlist.service';
import { WishlistItem } from './wishlist.types';

@Injectable({ providedIn: 'root' })
export class WishlistStore {
  private readonly api = inject(WishlistService);
  private readonly auth = inject(AuthService);

  readonly items = signal<WishlistItem[]>([]);
  readonly loading = signal(false);
  readonly selectedId = signal<string | null>(null);
  readonly query = signal('');

  readonly selectedItem: Signal<WishlistItem | null> = computed(() => {
    const id = this.selectedId();
    return this.items().find((item) => item.id === id) ?? null;
  });

  readonly filteredItems: Signal<WishlistItem[]> = computed(() => {
    const q = this.query().toLowerCase();

    const filtered = this.items().filter((item) => {
      const name = (item.name ?? '').toLowerCase();
      const comment = (item.comment ?? '').toLowerCase();

      return !q || name.includes(q) || comment.includes(q);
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

  setQuery(query: string): void {
    this.query.set(query);
  }

  select(id: string | null): void {
    this.selectedId.set(id);
  }

  upsert(item: WishlistItem): void {
    if (item.id) {
      const { id, ...itemData } = item;
      this.api.update(id, itemData).subscribe(() => this.loadItems());
    } else {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { id: _id, ...itemData } = item;
      this.api.create(itemData).subscribe(() => this.loadItems());
    }
  }

  remove(id: string): void {
    this.api.delete(id).subscribe(() => this.loadItems());
  }
}
