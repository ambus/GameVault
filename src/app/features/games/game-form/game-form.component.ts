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
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { RETURN_TO_LIST } from '../../../core/layout/router-scroll.directive';
import { PricePrivacyService } from '../../../core/privacy/price-privacy.service';
import { GameInfoStore } from '../../game-info/game-info.store';
import { DynamicFormComponent } from '../../shared/dynamic-form/dynamic-form.component';
import { DynamicFieldConfig } from '../../shared/dynamic-form/dynamic-form.types';
import { GamesStore } from '../games.store';
import { Game, isDlc } from '../games.types';
import {
  GAME_FORM_FIELDS,
  PARENT_GAME_FIELD_NAME,
  PLATFORMS_FIELD_NAME,
  PURCHASE_DATE_FIELD_NAME,
  PURCHASE_FIELDS,
} from '../schema/games-form.schema';
import {
  PlatformDates,
  PlatformPrices,
  createPurchaseFields,
  getFirstDate,
  getPriceFieldName,
  getPurchaseDateFieldName,
  omitPurchaseFields,
  sumPrices,
} from '../schema/platform-purchases';
import { getPlatformOptions, sortPlatforms } from '../schema/platforms';
import { WishlistStore } from '../../wishlist/wishlist.store';

/** Dane przekazane przy przejściu do formularza (z listy życzeń albo z podglądu gry) */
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
    ButtonModule,
    DialogModule,
    InputTextModule,
    ReactiveFormsModule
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
  private readonly location = inject(Location);
  private readonly fb = inject(FormBuilder);
  private readonly pricePrivacy = inject(PricePrivacyService);

  readonly editingId = signal<string | null>(null);

  /** Pola formularza z listą gier głównych (bez edytowanej gry), platformami spoza stałej listy i zakupem na każdej z nich */
  readonly fields = computed<DynamicFieldConfig[]>(() => {
    const editingId = this.editingId();
    const parentOptions = this.store
      .parentGameOptions()
      .filter((option) => option.value !== editingId);
    const platforms = this.initialValue()[PLATFORMS_FIELD_NAME] as string[] | null | undefined;
    const platformOptions = getPlatformOptions(platforms ?? []);
    return GAME_FORM_FIELDS.flatMap((field) => {
      if (field === PURCHASE_FIELDS[0]) {
        return createPurchaseFields(platformOptions);
      }
      if (PURCHASE_FIELDS.some((purchaseField) => purchaseField === field)) {
        return [];
      }
      switch (field.name) {
        case PARENT_GAME_FIELD_NAME:
          return { ...field, options: parentOptions };
        case PLATFORMS_FIELD_NAME:
          return { ...field, options: platformOptions };
        default:
          return field;
      }
    });
  });
  readonly dynamicForm = viewChild(DynamicFormComponent);
  readonly showDeleteDialog = signal(false);
  readonly deleteForm: FormGroup;

  readonly prefilledData = signal<Record<string, unknown> | null>(null);
  readonly wishlistIdToRemove = signal<string | null>(null);
  /** Podgląd gry, z którego otwarto formularz (edycja albo nowe DLC) i na który wracamy */
  readonly returnToGameId = signal<string | null>(null);

  /** Preorder otwarty z listy życzeń: po usunięciu wracamy na nią, a nie do gier */
  private readonly returnToWishlist = signal(false);

  /** Nowe DLC i gra z listy życzeń mają szkice osobne od zwykłej nowej gry */
  readonly draftKey = computed(() => {
    const id = this.editingId();
    if (id) return `game_${id}`;
    const sourceId = this.wishlistIdToRemove() ?? this.returnToGameId();
    return sourceId ? `game_new_${sourceId}` : 'game_new';
  });

  readonly initialValue = computed<Record<string, unknown>>(() => {
    const id = this.editingId();
    if (id) {
      const game = this.store.selectedGame();
      if (!game) return {};
      // Maskowanie tylko przy ładowaniu — późniejsze przełączenia obsługuje efekt w konstruktorze,
      // żeby nie nadpisywać pozostałych edytowanych pól formularza
      const prices = untracked(() =>
        (game.platforms ?? []).map((platform) => [
          getPriceFieldName(platform),
          this.pricePrivacy.mask(game.platformPrices?.[platform]),
        ]),
      );
      const dates = (game.platforms ?? []).map((platform) => [
        getPurchaseDateFieldName(platform),
        game.platformPurchaseDates?.[platform],
      ]);
      return {
        ...game,
        type: game.type ?? 'game',
        ...Object.fromEntries(prices),
        ...Object.fromEntries(dates),
      };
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
    const state = this.location.getState() as GameFormNavigationState | null;
    this.prefilledData.set(state?.gameData ?? null);
    this.wishlistIdToRemove.set(state?.fromWishlistId ?? null);
    this.returnToGameId.set(state?.returnToGameId ?? null);
    this.returnToWishlist.set(state?.returnToWishlist ?? false);

    this.deleteForm = this.fb.group({
      confirmName: ['', [Validators.required]]
    });

    // Subskrypcja zamiast snapshotu: przejście między formularzami dwóch gier reużywa ten sam komponent
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const id = params.get('id');
      this.editingId.set(id);
      // Wyczyść selectedId gdy dodajemy nową grę
      this.store.select(id);
      this.showDeleteDialog.set(false);
    });

    // Odsłonięcie / ukrycie cen w otwartym formularzu, poza tymi, które użytkownik zmienił
    effect(() => {
      const revealed = this.pricePrivacy.pricesRevealed();
      const form = this.dynamicForm()?.form;
      const originalPrices = untracked(() => this.store.selectedGame())?.platformPrices ?? {};
      if (!this.editingId() || !form) return;
      for (const [platform, price] of Object.entries(originalPrices)) {
        const control = form.get(getPriceFieldName(platform));
        if (control && !control.dirty) {
          control.setValue(revealed ? price : 0);
        }
      }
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
    const platforms = sortPlatforms((value[PLATFORMS_FIELD_NAME] as string[] | null) ?? []);
    const platformPrices = this.getSubmittedPrices(value, platforms);
    const purchasePrice = sumPrices(platformPrices);
    const platformDates = this.getSubmittedDates(value, platforms);
    const firstDate = getFirstDate(platformDates);
    const game: Game = {
      ...omitPurchaseFields(value),
      id: id || '',
      platforms,
      platformPrices: purchasePrice === null ? null : platformPrices,
      purchasePrice,
      platformPurchaseDates: firstDate === null ? null : platformDates,
      // Gra pożyczona od kogoś ma w tym polu datę pożyczenia
      purchaseDate: value['isBorrowedFrom']
        ? (value[PURCHASE_DATE_FIELD_NAME] as string | null)
        : firstDate
    };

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

    this.closeForm();
  }

  /**
   * Ceny wybranych platform. Zamaskowana (0 zł) cena nie może nadpisać prawdziwej, jeśli użytkownik
   * jej nie zmienił. `null` = brak ceny albo pole ukryte przez zmianę wersji, pożyczenia lub platform.
   */
  private getSubmittedPrices(value: Record<string, unknown>, platforms: string[]): PlatformPrices {
    const originalPrices = this.store.selectedGame()?.platformPrices ?? {};
    const prices: PlatformPrices = {};
    for (const platform of platforms) {
      const fieldName = getPriceFieldName(platform);
      const isUnchanged = this.isEditing() && !this.dynamicForm()?.isFieldDirty(fieldName);
      const price =
        isUnchanged && value[fieldName] !== null ? originalPrices[platform] : value[fieldName];
      if (typeof price === 'number') {
        prices[platform] = price;
      }
    }
    return prices;
  }

  /** Daty zakupu wybranych platform; gra pożyczona od kogoś ich nie ma. */
  private getSubmittedDates(value: Record<string, unknown>, platforms: string[]): PlatformDates {
    const dates: PlatformDates = {};
    if (value['isBorrowedFrom']) {
      return dates;
    }
    for (const platform of platforms) {
      const date = value[getPurchaseDateFieldName(platform)];
      if (typeof date === 'string' && date) {
        dates[platform] = date;
      }
    }
    return dates;
  }

  onCancel(): void {
    this.dynamicForm()?.discardDraft();
    this.closeForm();
  }

  private closeForm(): void {
    if (this.returnToGameId()) {
      // Podgląd to poprzedni wpis w historii; nowy wpis kazałby potem cofać się przez formularz
      this.location.back();
      return;
    }
    const id = this.editingId();
    this.router.navigate(id ? ['/games', id] : ['/games'], { replaceUrl: id !== null });
  }

  /** Po usunięciu nie ma podglądu, na który można wrócić: DLC prowadzi do gry głównej, gra na listę */
  private leaveDeletedGame(parentId: string | undefined): void {
    if (this.returnToWishlist()) {
      this.router.navigate(['/wishlist'], { info: RETURN_TO_LIST, replaceUrl: true });
      return;
    }
    this.router.navigate(parentId ? ['/games', parentId] : ['/games'], { replaceUrl: true });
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
      this.leaveDeletedGame(this.parentGame()?.id);
    }
  }
}


