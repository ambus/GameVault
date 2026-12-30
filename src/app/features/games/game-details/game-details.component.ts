import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { map } from 'rxjs';
import { RETURN_TO_LIST } from '../../../core/layout/router-scroll.directive';
import { PricePrivacyService } from '../../../core/privacy/price-privacy.service';
import { formatDisplayDate } from '../../../core/utils/date.utils';
import { resolveImageUrl } from '../../../core/utils/image.utils';
import { GameInfoPanelComponent } from '../../game-info/game-info-panel.component';
import { PlatformIconComponent } from '../../shared/platform-icon/platform-icon.component';
import { GamesStore } from '../games.store';
import { Game, isDlc } from '../games.types';
import { getStatusLabel, isCompleted } from '../games.utils';
import { getGameDetails } from './game-details.utils';

/** Podgląd gry po kliknięciu na liście; edycja jest osobnym widokiem (`/games/:id/edit`). */
@Component({
  selector: 'app-game-details',
  imports: [
    ButtonModule,
    CardModule,
    GameInfoPanelComponent,
    PlatformIconComponent,
    RouterLink,
    SkeletonModule,
    TagModule,
  ],
  templateUrl: './game-details.component.html',
  styleUrl: './game-details.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameDetailsComponent {
  private readonly store = inject(GamesStore);
  private readonly pricePrivacy = inject(PricePrivacyService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  // Strumień zamiast snapshotu: przejście między grą a jej DLC używa tego samego komponentu
  private readonly params = inject(ActivatedRoute).paramMap;

  readonly gameId = toSignal(this.params.pipe(map((params) => params.get('id') ?? '')), {
    requireSync: true,
  });
  /** Preorder otwarty z listy życzeń: wracamy na nią, a nie do gier */
  readonly openedFromWishlist = toSignal(
    this.params.pipe(
      map(() => {
        const state = this.location.getState() as { returnToWishlist?: boolean } | null;
        return state?.returnToWishlist ?? false;
      }),
    ),
    { requireSync: true },
  );

  readonly game = computed<Game | null>(() => this.store.gamesById().get(this.gameId()) ?? null);
  readonly loading = this.store.loading;
  readonly loadFailed = this.store.loadFailed;

  readonly isDlc = computed(() => isDlc(this.game()));

  /** Gra główna oglądanego DLC */
  readonly parentGame = computed<Game | null>(() => {
    const parentId = this.game()?.parentGameId;
    return this.isDlc() && parentId ? (this.store.gamesById().get(parentId) ?? null) : null;
  });

  readonly dlcs = computed<Game[]>(() => this.store.dlcsByParentId().get(this.gameId()) ?? []);

  readonly details = computed(() => {
    const game = this.game();
    return game ? getGameDetails(game, this.pricePrivacy.mask(game.purchasePrice)) : [];
  });

  private readonly failedCoverUrl = signal('');
  readonly coverUrl = computed(() => {
    const url = resolveImageUrl(this.game()?.coverImage);
    return url === this.failedCoverUrl() ? '' : url;
  });

  readonly returnToList = RETURN_TO_LIST;
  readonly getStatusLabel = getStatusLabel;
  readonly isCompleted = isCompleted;
  readonly formatDate = formatDisplayDate;
  readonly getImageUrl = resolveImageUrl;

  onCoverError(): void {
    this.failedCoverUrl.set(this.coverUrl());
  }

  retry(): void {
    this.store.reload();
  }

  /** Otwiera formularz nowego DLC z podpiętą grą i jej podstawowymi danymi */
  onAddDlc(parent: Game): void {
    this.router.navigate(['/games/new'], {
      state: {
        gameData: {
          type: 'dlc',
          parentGameId: parent.id,
          genre: parent.genre,
          platforms: parent.platforms,
          version: parent.version,
          digitalStore: parent.digitalStore,
        },
        returnToGameId: parent.id,
      },
    });
  }
}
