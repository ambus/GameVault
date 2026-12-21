import { CommonModule, Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { GameInfoPanelComponent } from '../game-info/game-info-panel.component';
import { GameInfoStore } from '../game-info/game-info.store';
import { DynamicFormComponent } from '../shared/dynamic-form/dynamic-form.component';
import { PORT_WATCH_FORM_FIELDS, WISHLIST_FORM_FIELDS } from './schema/wishlist-form.schema';
import { WishlistStore } from './wishlist.store';
import { MoveToWishlistDraft, WishlistItem } from './wishlist.types';

/** Gra na liście życzeń, gra czekająca na port albo przenoszenie jej na listę życzeń */
type WishlistFormMode = 'wishlist' | 'port' | 'moveToWishlist';

const FORM_TITLES: Record<WishlistFormMode, { add: string; edit: string }> = {
  wishlist: { add: 'Dodaj do listy życzeń', edit: 'Edytuj grę na liście życzeń' },
  port: { add: 'Dodaj grę czekającą na port', edit: 'Edytuj grę czekającą na port' },
  moveToWishlist: { add: 'Przenieś na listę życzeń', edit: 'Przenieś na listę życzeń' },
};

@Component({
  standalone: true,
  selector: 'app-wishlist-form',
  imports: [
    CommonModule,
    DynamicFormComponent,
    GameInfoPanelComponent,
    ProgressSpinnerModule,
    ButtonModule,
  ],
  template: `
    <div class="form-container">
      <div class="form-header">
        <h2>{{ title() }}</h2>
        <p-button
          icon="pi pi-times"
          [text]="true"
          severity="secondary"
          ariaLabel="Zamknij"
          (click)="onCancel()"
        ></p-button>
      </div>

      @if (mode() === 'port') {
        <p class="form-hint">
          Aplikacja szuka tej gry w eShopie Nintendo (Europa) i pokaże, gdy pojawi się jej wersja
          na Switcha lub Switcha 2.
        </p>
      } @else if (mode() === 'moveToWishlist') {
        <p class="form-hint">
          Platforma, data premiery i link pochodzą z eShopu. Sprawdź je przed zapisaniem.
        </p>
      }

      @if (loading()) {
        <div class="loading-overlay">
          <p-progressSpinner />
        </div>
      }

      <app-dynamic-form
        [fields]="fields()"
        [initialValue]="$any(initialData())"
        [draftKey]="draftKey"
        (submitted)="onSubmit($event)"
        (formCancel)="onCancel()"
      />

      @if (selectedItem(); as item) {
        <app-game-info-panel [recordId]="item.id" [title]="item.name" />
      }

      <div class="form-actions">
        <p-button
          label="Zapisz"
          icon="pi pi-save"
          (click)="onSave()"
        ></p-button>
        <p-button
          label="Anuluj"
          icon="pi pi-times"
          severity="secondary"
          (click)="onCancel()"
        ></p-button>
      </div>
    </div>
  `,
  styles: [
    `
      .form-container {
        max-width: 600px;
        margin: 0 auto;
        padding: 1.5rem;
        border-radius: 12px;
        box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);
      }
      .form-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 2rem;
      }
      .form-header h2 {
        margin: 0;
        font-size: 1.5rem;
        color: var(--color-dark-text);
      }
      .form-hint {
        margin: -1.25rem 0 1.5rem;
        font-size: 0.875rem;
        color: var(--color-text-secondary);
      }
      .loading-overlay {
        display: flex;
        justify-content: center;
        padding: 2rem;
      }
      .form-actions {
        display: flex;
        gap: 1rem;
        justify-content: flex-end;
        margin-top: 2rem;
        padding-top: 1rem;
        border-top: 1px solid var(--color-card-border);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WishlistFormComponent {
  private readonly store = inject(WishlistStore);
  private readonly gameInfoStore = inject(GameInfoStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly messageService = inject(MessageService);

  dynamicForm = viewChild.required(DynamicFormComponent);

  private readonly id: string | undefined = this.route.snapshot.params['id'];
  // Z historii przeglądarki, bo po przeładowaniu strony formularz powstaje już po nawigacji routera
  private readonly navigationState = inject(Location).getState() as {
    moveToWishlist?: MoveToWishlistDraft;
  } | null;
  /** Wartości z eShopu, gdy gra czekająca na port przechodzi na listę życzeń */
  private readonly moveDraft: MoveToWishlistDraft | null = this.id
    ? (this.navigationState?.moveToWishlist ?? null)
    : null;

  readonly isEdit = !!this.id;
  readonly draftKey = this.id
    ? `wishlist_${this.id}${this.moveDraft ? '_move' : ''}`
    : `wishlist_new${this.route.snapshot.data['awaitingPort'] === true ? '_port' : ''}`;
  loading = this.store.loading;
  readonly selectedItem = this.store.selectedItem;

  readonly mode = computed<WishlistFormMode>(() => {
    if (this.moveDraft) {
      return 'moveToWishlist';
    }
    if (this.route.snapshot.data['awaitingPort'] === true) {
      return 'port';
    }
    return this.store.selectedItem()?.awaitingPort ? 'port' : 'wishlist';
  });

  readonly fields = computed(() =>
    this.mode() === 'port' ? PORT_WATCH_FORM_FIELDS : WISHLIST_FORM_FIELDS,
  );

  readonly title = computed(() => {
    const titles = FORM_TITLES[this.mode()];
    return this.isEdit ? titles.edit : titles.add;
  });

  readonly initialData = computed(() => {
    const item = this.store.selectedItem();
    return item && this.moveDraft ? { ...item, ...this.moveDraft } : item;
  });

  constructor() {
    this.store.select(this.id ?? null);
  }

  onSave(): void {
    this.dynamicForm().submitForm();
  }

  onSubmit(data: Partial<WishlistItem>): void {
    const mode = this.mode();
    const item = { ...data, id: this.id, awaitingPort: mode === 'port' } as WishlistItem;
    const restoreDraft = this.dynamicForm().takeDraft();
    const isTitleNew = !this.id || item.name !== this.store.selectedItem()?.name;
    void this.store.upsert(item).then((isSaved) => {
      if (!isSaved) {
        restoreDraft();
        return;
      }
      if (isTitleNew) {
        void this.gameInfoStore.sync();
      }
      if (mode === 'moveToWishlist') {
        this.messageService.add({
          severity: 'success',
          summary: 'Przeniesiono',
          detail: 'Gra jest teraz na liście życzeń',
        });
      }
    });

    if (mode === 'moveToWishlist') {
      this.router.navigate(['/wishlist']);
    } else {
      this.navigateBack();
    }
  }

  onCancel(): void {
    this.dynamicForm().discardDraft();
    this.navigateBack();
  }

  private navigateBack(): void {
    this.router.navigate(this.mode() === 'wishlist' ? ['/wishlist'] : ['/wishlist', 'ports']);
  }
}
