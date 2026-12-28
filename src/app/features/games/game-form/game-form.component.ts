import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { RETURN_TO_LIST } from '../../../core/layout/router-scroll.directive';
import { PricePrivacyService } from '../../../core/privacy/price-privacy.service';
import { formatDisplayDate } from '../../../core/utils/date.utils';
import { resolveImageUrl } from '../../../core/utils/image.utils';
import { GameInfoPanelComponent } from '../../game-info/game-info-panel.component';
import { GameInfoStore } from '../../game-info/game-info.store';
import { DynamicFormComponent } from '../../shared/dynamic-form/dynamic-form.component';
import { DynamicFieldConfig } from '../../shared/dynamic-form/dynamic-form.types';
import { GamesStore } from '../games.store';
import { Game, isDlc } from '../games.types';
import { GAME_FORM_FIELDS, PARENT_GAME_FIELD_NAME } from '../schema/games-form.schema';
import { WishlistStore } from '../../wishlist/wishlist.store';

const STATUS_LABELS = new Map(
  (GAME_FORM_FIELDS.find((field) => field.name === 'status')?.options ?? []).map((option) => [
    String(option.value),
    option.label,
  ]),
);

/** Dane przekazane przy przejściu do formularza (z listy życzeń albo z gry głównej) */
interface GameFormNavigationState {
  gameData?: Record<string, unknown>;
  fromWishlistId?: string;
  returnToGameId?: string;
  returnToWishlist?: boolean;
}

@Component({
  selector: 'app-game-form',
  imports: [
    DynamicFormComponent,
    GameInfoPanelComponent,
    ButtonModule,
    CardModule,
    DialogModule,
    InputTextModule,
    TagModule,
    ReactiveFormsModule,
    RouterLink
  ],
  templateUrl: './game-form.component.html',
  styleUrl: './game-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameFormComponent {
  private readonly store = inject(GamesStore);
  private readonly wishlistStore = inject(WishlistStore);
  private readonly gameInfoStore = inject(GameInfoStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly pricePrivacy = inject(PricePrivacyService);

  readonly editingId = signal<string | null>(null);

  /** Pola formularza z listą gier głównych do wyboru (bez edytowanej gry) */
  readonly fields = computed<DynamicFieldConfig[]>(() => {
    const editingId = this.editingId();
    const parentOptions = this.store
      .parentGameOptions()
      .filter((option) => option.value !== editingId);
    return GAME_FORM_FIELDS.map((field) =>
      field.name === PARENT_GAME_FIELD_NAME ? { ...field, options: parentOptions } : field
    );
  });
  readonly dynamicForm = viewChild(DynamicFormComponent);
  readonly showDeleteDialog = signal(false);
  readonly deleteForm: FormGroup;

  readonly prefilledData = signal<Record<string, unknown> | null>(null);
  readonly wishlistIdToRemove = signal<string | null>(null);
  /** Gra, na którą wracamy po zapisie/anulowaniu (np. po dodaniu DLC z poziomu gry głównej) */
  readonly returnToGameId = signal<string | null>(null);

  /** Preorder otwarty z listy życzeń: po zamknięciu wracamy na nią, a nie do gier */
  private readonly returnToWishlist = signal(false);

  /** Nowe DLC i gra z listy życzeń mają szkice osobne od zwykłej nowej gry */
  readonly draftKey = computed(() => {
    const id = this.editingId();
    if (id) return `game_${id}`;
    const sourceId = this.wishlistIdToRemove() ?? this.returnToGameId();
    return sourceId ? `game_new_${sourceId}` : 'game_new';
  });

  readonly initialValue = computed(() => {
    const id = this.editingId();
    if (id) {
      const game = this.store.selectedGame();
      if (!game) return {};
      // Maskowanie tylko przy ładowaniu — późniejsze przełączenia obsługuje efekt w konstruktorze,
      // żeby nie nadpisywać pozostałych edytowanych pól formularza
      const purchasePrice = untracked(() => this.pricePrivacy.mask(game.purchasePrice));
      return { ...game, type: game.type ?? 'game', purchasePrice };
    }
    return { type: 'game', ...this.prefilledData() };
  });

  readonly isEditedGameDlc = computed(() => isDlc(this.store.selectedGame()));

  /** Gra główna edytowanego DLC */
  readonly parentGame = computed<Game | null>(() => {
    const game = this.store.selectedGame();
    if (!isDlc(game) || !game?.parentGameId) return null;
    return this.store.gamesById().get(game.parentGameId) ?? null;
  });

  /** DLC edytowanej gry głównej */
  readonly dlcs = computed<Game[]>(() => {
    const id = this.editingId();
    if (!id || this.isEditedGameDlc()) return [];
    return this.store.dlcsByParentId().get(id) ?? [];
  });

  readonly isEditing = computed(() => {
    return this.editingId() !== null;
  });

  readonly gameName = computed(() => {
    const game = this.store.selectedGame();
    return game ? String(game['name'] || '') : '';
  });

  constructor() {
    // Z historii przeglądarki, bo po przeładowaniu strony formularz powstaje już po nawigacji routera
    const state = inject(Location).getState() as GameFormNavigationState | null;
    this.prefilledData.set(state?.gameData ?? null);
    this.wishlistIdToRemove.set(state?.fromWishlistId ?? null);
    this.returnToGameId.set(state?.returnToGameId ?? null);
    this.returnToWishlist.set(state?.returnToWishlist ?? false);

    this.deleteForm = this.fb.group({
      confirmName: ['', [Validators.required]]
    });

    // Subskrypcja zamiast snapshotu: przejście między grą główną a DLC (/games/:id → /games/:id)
    // reużywa ten sam komponent
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const id = params.get('id');
      this.editingId.set(id);
      // Wyczyść selectedId gdy dodajemy nową grę
      this.store.select(id);
      this.showDeleteDialog.set(false);
    });

    // Odsłonięcie / ukrycie ceny w otwartym formularzu, o ile użytkownik jej nie edytował
    effect(() => {
      const revealed = this.pricePrivacy.pricesRevealed();
      const control = this.dynamicForm()?.form?.get('purchasePrice');
      const originalPrice = untracked(() => this.store.selectedGame())?.purchasePrice;
      if (!this.editingId() || !control || control.dirty || originalPrice == null) return;
      control.setValue(revealed ? originalPrice : 0);
    });

    // Reaguj na zmiany editingId i czyszcz selectedId gdy nie ma ID
    effect(() => {
      const currentId = this.editingId();
      if (!currentId) {
        this.store.select(null);
      }
    });
  }

  onSubmitted(value: Record<string, unknown>): void {
    const id = this.editingId();
    const game: Game = {
      ...value,
      id: id || ''
    } as Game;

    // Zamaskowana (0 zł) cena nie może nadpisać prawdziwej, jeśli użytkownik jej nie zmienił.
    // `null` = pole ceny ukryte przez zmianę wersji lub pożyczenia, więc cena ma zniknąć
    if (
      id &&
      game.purchasePrice !== null &&
      !this.dynamicForm()?.isFieldDirty('purchasePrice')
    ) {
      game.purchasePrice = this.store.selectedGame()?.purchasePrice;
    }
    // Tylko DLC ma grę główną
    if (!isDlc(game)) {
      game.parentGameId = null;
    }
    const restoreDraft = this.dynamicForm()?.takeDraft();
    const wishlistId = this.wishlistIdToRemove();
    const isTitleNew = !id || game.name !== this.store.selectedGame()?.name;
    void this.store.upsert(game).then((isSaved) => {
      if (!isSaved) {
        restoreDraft?.();
        return;
      }
      if (wishlistId) {
        this.wishlistStore.remove(wishlistId);
      }
      if (isTitleNew) {
        void this.gameInfoStore.sync();
      }
    });

    this.navigateBack();
  }

  onCancel(): void {
    this.dynamicForm()?.discardDraft();
    this.navigateBack();
  }

  private navigateBack(): void {
    if (this.returnToWishlist()) {
      this.router.navigate(['/wishlist'], { info: RETURN_TO_LIST });
      return;
    }
    const returnToGameId = this.returnToGameId();
    this.router.navigate(returnToGameId ? ['/games', returnToGameId] : ['/games']);
  }

  /** Otwiera formularz nowego DLC z podpiętą edytowaną grą i jej podstawowymi danymi */
  onAddDlc(): void {
    const parent = this.store.selectedGame();
    if (!parent) return;
    this.router.navigate(['/games/new'], {
      state: {
        gameData: {
          type: 'dlc',
          parentGameId: parent.id,
          genre: parent.genre,
          platform: parent.platform,
          version: parent.version,
          digitalStore: parent.digitalStore
        },
        returnToGameId: parent.id
      }
    });
  }

  getStatusLabel(status: unknown): string {
    return STATUS_LABELS.get(String(status ?? '')) ?? String(status ?? '');
  }

  isCompleted(game: Game): boolean {
    return game.status === 'completed' || (!game.status && Boolean(game.completionDate));
  }

  formatDate(date: unknown): string {
    return formatDisplayDate(date);
  }

  getImageUrl(value: unknown): string {
    return resolveImageUrl(value);
  }

  onSave(): void {
    const form = this.dynamicForm();
    if (form) {
      form.submitForm();
    }
  }

  openDeleteDialog(): void {
    this.deleteForm.reset();
    this.showDeleteDialog.set(true);
  }

  closeDeleteDialog(): void {
    this.showDeleteDialog.set(false);
    this.deleteForm.reset();
  }

  canDelete(): boolean {
    const confirmName = this.deleteForm.get('confirmName')?.value || '';
    const gameName = this.gameName();
    return confirmName.trim() === gameName.trim();
  }

  onDelete(): void {
    if (!this.canDelete()) {
      return;
    }

    const id = this.editingId();
    if (id) {
      this.store.remove(id);
      this.dynamicForm()?.discardDraft();
      this.closeDeleteDialog();
      // Po usunięciu DLC wracamy do gry głównej, jeśli istnieje
      const parentId = this.parentGame()?.id;
      if (parentId && !this.returnToWishlist()) {
        this.router.navigate(['/games', parentId]);
      } else {
        this.navigateBack();
      }
    }
  }
}


