import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { BadgeModule } from 'primeng/badge';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TabsModule } from 'primeng/tabs';
import { formatDateToIsoDate } from '../../core/utils/date.utils';
import { WishlistCardComponent } from './wishlist-card.component';
import { GameInfoStore } from '../game-info/game-info.store';
import { GamesStore } from '../games/games.store';
import { WishlistStore } from './wishlist.store';
import { WishlistEntry, WishlistItem, WishlistTab } from './wishlist.types';
import { formatCheckedAt } from './wishlist-ports.utils';
import { getWishlistSections } from './wishlist-sections.utils';

const TAB_ROUTES: Record<WishlistTab, string[]> = {
  wishlist: ['/wishlist'],
  ports: ['/wishlist', 'ports'],
};

@Component({
  standalone: true,
  selector: 'app-wishlist-list',
  imports: [
    CommonModule,
    WishlistCardComponent,
    ProgressSpinnerModule,
    TabsModule,
    BadgeModule,
    ButtonModule,
    MessageModule,
  ],
  template: `
    <div class="wishlist-container">
      <p-tabs [value]="tab" (valueChange)="onTabChange($event)" class="wishlist-tabs">
        <p-tablist>
          <p-tab value="wishlist">
            <i class="pi pi-heart" aria-hidden="true"></i>
            <span>Do kupienia</span>
            <span class="tab-count">{{ entriesCount() }}</span>
          </p-tab>
          <p-tab value="ports">
            <i class="pi pi-hourglass" aria-hidden="true"></i>
            <span>Czekam na port</span>
            <span class="tab-count">{{ portEntries().length }}</span>
            @if (foundPortsCount() > 0) {
              <p-badge
                [value]="foundPortsCount()"
                severity="success"
                [attr.aria-label]="'Gry z wersją na Switcha: ' + foundPortsCount()"
              />
            }
          </p-tab>
        </p-tablist>
      </p-tabs>

      @if (isInitialLoading()) {
        <div class="loading-container">
          <p-progressSpinner />
        </div>
      } @else if (tab === 'wishlist') {
        @if (preordersFailed()) {
          <p-message severity="warn" styleClass="ports-error">
            Nie udało się wczytać zamówionych preorderów z listy gier.
          </p-message>
        }
        @if (entriesCount() === 0) {
          <div class="empty-state">
            <i class="pi pi-heart-fill empty-icon"></i>
            <h3>Twoja lista życzeń jest pusta</h3>
            <p>Dodaj gry, które chcesz kupić w przyszłości.</p>
          </div>
        } @else {
          @for (section of sections(); track section.title) {
            <section class="wishlist-section">
              <h2 class="section-title">
                <i [class]="section.icon" aria-hidden="true"></i>
                <span>{{ section.title }}</span>
                <span class="tab-count">{{ section.entries.length }}</span>
              </h2>
              <div class="wishlist-grid">
                @for (entry of section.entries; track entry.item.id) {
                  <app-wishlist-card
                    [item]="entry.item"
                    [isPreorder]="entry.isPreorder"
                    [info]="gameInfoById().get(entry.item.id)?.igdb ?? null"
                    (cardClick)="onOpen(entry)"
                    (remove)="onRemove($event)"
                    (moveToGames)="onMoveToGames($event)"
                  />
                }
              </div>
            </section>
          }
        }
      } @else {
        <div class="ports-toolbar">
          <p class="ports-note">
            Gry, które chcesz ograć na Switchu, gdy dostaną port. eShop Nintendo jest sprawdzany
            codziennie rano
            @if (checkedAtLabel(); as label) {
              (ostatnio {{ label }})
            }
          </p>
          <p-button
            label="Sprawdź teraz"
            icon="pi pi-refresh"
            severity="secondary"
            [outlined]="true"
            size="small"
            [loading]="checkingPorts()"
            [disabled]="portEntries().length === 0"
            (onClick)="onCheckPorts()"
          />
        </div>

        @if (portCheckError(); as error) {
          <p-message severity="error" styleClass="ports-error">{{ error }}</p-message>
        }

        @if (portEntries().length === 0) {
          <div class="empty-state">
            <i class="pi pi-hourglass empty-icon"></i>
            <h3>Nie czekasz na żaden port</h3>
            <p>
              Dodaj grę z PC, którą chcesz ograć na Switchu. Gdy w eShopie pojawi się jej wersja na
              Switcha, zobaczysz to tutaj.
            </p>
          </div>
        } @else {
          <div class="wishlist-grid">
            @for (entry of portEntries(); track entry.item.id) {
              <app-wishlist-card
                [item]="entry.item"
                [info]="gameInfoById().get(entry.item.id)?.igdb ?? null"
                [portStatus]="entry.status"
                (cardClick)="onEdit(entry.item.id)"
                (remove)="onRemove($event)"
                (moveToWishlist)="onMoveToWishlist($event)"
              />
            }
          </div>
        }
      }
    </div>
  `,
  styles: [
    `
      .wishlist-container {
        padding: 1rem;
      }
      .wishlist-tabs {
        margin-bottom: 1.5rem;
      }
      .wishlist-tabs .p-tab {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
      }
      .tab-count {
        color: var(--color-text-secondary);
        font-weight: 400;
      }
      .wishlist-section + .wishlist-section {
        margin-top: 2.5rem;
      }
      .section-title {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin: 0 0 1rem;
        font-size: 1.125rem;
        font-weight: 600;
        color: var(--color-dark-text);
      }
      /* Kreska oddzielająca sekcje, od nagłówka do prawej krawędzi */
      .section-title::after {
        content: '';
        flex: 1;
        height: 1px;
        margin-left: 0.5rem;
        background-color: var(--color-section-divider);
      }
      .wishlist-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
        gap: 1.5rem;
      }
      .ports-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 1rem;
        margin-bottom: 1.5rem;
      }
      .ports-note {
        margin: 0;
        max-width: 60ch;
        color: var(--color-text-secondary);
        font-size: 0.875rem;
      }
      .ports-error {
        margin-bottom: 1.5rem;
      }
      .loading-container {
        display: flex;
        justify-content: center;
        padding: 4rem;
      }
      .empty-state {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 4rem;
        text-align: center;
        color: var(--color-text-secondary);
      }
      .empty-state p {
        max-width: 50ch;
      }
      .empty-icon {
        font-size: 4rem;
        margin-bottom: 1rem;
        opacity: 0.2;
      }
      .empty-state h3 {
        margin: 0;
        font-size: 1.5rem;
        color: var(--color-dark-text);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WishlistListComponent {
  private readonly store = inject(WishlistStore);
  private readonly gamesStore = inject(GamesStore);
  readonly gameInfoById = inject(GameInfoStore).entriesById;
  private readonly router = inject(Router);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);

  readonly tab: WishlistTab = inject(ActivatedRoute).snapshot.data['tab'] ?? 'wishlist';

  private readonly groupedEntries = computed(() =>
    getWishlistSections(
      this.store.filteredItems(),
      this.gamesStore.games(),
      formatDateToIsoDate(new Date()),
    ),
  );
  /** Tylko sekcje, w których coś jest */
  readonly sections = computed(() => {
    const { released, upcoming } = this.groupedEntries();
    return [
      { title: 'Już po premierze', icon: 'pi pi-check-circle', entries: released },
      { title: 'Przed premierą', icon: 'pi pi-calendar', entries: upcoming },
    ].filter((section) => section.entries.length > 0);
  });
  readonly entriesCount = computed(() => {
    const { released, upcoming } = this.groupedEntries();
    return released.length + upcoming.length;
  });
  readonly preordersFailed = this.gamesStore.loadFailed;
  portEntries = this.store.portWatchEntries;
  foundPortsCount = this.store.foundPortsCount;
  /** Odświeżenie po zapisie nie chowa listy, która już jest na ekranie */
  readonly isInitialLoading = computed(() => {
    if (this.tab === 'ports') {
      return this.store.loading() && this.store.items().length === 0;
    }
    return (this.store.loading() || this.gamesStore.loading()) && this.entriesCount() === 0;
  });
  checkingPorts = this.store.checkingPorts;
  portCheckError = this.store.portCheckError;

  readonly checkedAtLabel = computed(() => {
    const checkedAt = this.store.portsCheckedAt();
    return checkedAt ? formatCheckedAt(checkedAt) : null;
  });

  onTabChange(tab: string | number | undefined): void {
    if (tab === 'wishlist' || tab === 'ports') {
      this.router.navigate(TAB_ROUTES[tab]);
    }
  }

  onOpen({ item, isPreorder }: WishlistEntry): void {
    if (isPreorder) {
      this.router.navigate(['/games', item.id], { state: { returnToWishlist: true } });
    } else {
      this.onEdit(item.id);
    }
  }

  onEdit(id: string): void {
    this.router.navigate(['/wishlist', id]);
  }

  onCheckPorts(): void {
    void this.store.checkPorts();
  }

  onRemove(id: string): void {
    this.confirmationService.confirm({
      message:
        this.tab === 'ports'
          ? 'Czy na pewno nie chcesz już czekać na port tej gry?'
          : 'Czy na pewno chcesz usunąć tę grę z listy życzeń?',
      header: 'Potwierdzenie usunięcia',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Usuń',
      rejectLabel: 'Anuluj',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary' },
      accept: () => {
        this.store.remove(id);
        this.messageService.add({
          severity: 'success',
          summary: 'Usunięto',
          detail: 'Gra została usunięta z listy',
        });
      },
    });
  }

  onMoveToWishlist(item: WishlistItem): void {
    this.router.navigate(['/wishlist', item.id], {
      state: { moveToWishlist: this.store.getMoveToWishlistDraft(item) },
    });
  }

  onMoveToGames(item: WishlistItem): void {
    this.router.navigate(['/games/new'], {
      state: {
        fromWishlistId: item.id,
        gameData: {
          name: item.name,
          platforms: item.platform ? [item.platform] : [],
          coverImage: item.coverImage,
          comment: item.comment,
          // „Pudełkowa” nie mówi, czy to płyta, kartridż czy kod — to wybiera się w formularzu gry
          version: item.distributionForm === 'digital' ? 'digital' : undefined,
          releaseDate: item.releaseDate,
        },
      },
    });
  }
}
