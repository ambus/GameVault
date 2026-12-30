import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CardModule } from 'primeng/card';
import { SkeletonModule } from 'primeng/skeleton';
import { Tooltip } from 'primeng/tooltip';
import { formatDisplayDate } from '../../../core/utils/date.utils';
import { resolveImageUrl } from '../../../core/utils/image.utils';
import { GameInfoSummaryComponent } from '../../game-info/game-info-summary.component';
import { GameInfo } from '../../game-info/game-info.types';
import { PlatformIconComponent } from '../../shared/platform-icon/platform-icon.component';
import { Game, isDlc } from '../games.types';
import { getStatusLabel, getVersionLabel, isCompleted } from '../games.utils';

@Component({
  selector: 'app-game-card',
  imports: [CardModule, SkeletonModule, Tooltip, GameInfoSummaryComponent, PlatformIconComponent],
  templateUrl: './game-card.component.html',
  styleUrl: './game-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameCardComponent {
  game = input<Game | null>(null);
  /** Nazwa gry głównej (tylko dla DLC) */
  parentGameName = input<string | null>(null);
  /** Liczba DLC podpiętych do gry */
  dlcCount = input(0);
  /** Oceny i czas przejścia z IGDB */
  info = input<GameInfo | null>(null);
  cardClick = output<Game>();

  readonly isDlc = computed(() => isDlc(this.game()));

  readonly dlcCountLabel = computed(() => {
    const count = this.dlcCount();
    return count === 1 ? '1 DLC' : `${count} DLC`;
  });

  readonly isCompleted = computed(() => {
    const game = this.game();
    return game !== null && isCompleted(game);
  });

  readonly cardClasses = computed(() => {
    const game = this.game();
    const classes = ['game-card'];
    if (this.isDlc()) {
      classes.push('dlc');
    }
    if (game?.isBorrowedFrom) {
      classes.push('borrowed-from');
    }
    if (this.isCompleted()) {
      classes.push('completed');
    }
    if (game?.isBorrowedFrom && this.isCompleted()) {
      classes.push('has-both-badges');
    } else if (game?.isBorrowedFrom || this.isCompleted()) {
      classes.push('has-top-badge');
    }
    return classes.join(' ');
  });

  readonly getStatusLabel = getStatusLabel;
  readonly getVersionLabel = getVersionLabel;

  onCardClick(): void {
    const game = this.game();
    if (game) {
      this.cardClick.emit(game);
    }
  }

  getVersionIcon(version: unknown): string {
    const versionStr = String(version || '').toLowerCase();
    const iconMap: Record<string, string> = {
      box_disc: 'pi pi-circle',
      box_cartridge: 'pi pi-box',
      box_code: 'pi pi-ticket',
      digital: 'pi pi-cloud',
    };
    return iconMap[versionStr] || 'pi pi-circle';
  }

  formatDate(date: unknown): string {
    return formatDisplayDate(date);
  }

  getImageUrl(value: unknown): string {
    return resolveImageUrl(value);
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    // Ukryj obraz i pokaż placeholder lub komunikat błędu
    img.style.display = 'none';
    // Opcjonalnie: można dodać placeholder
    const parent = img.parentElement;
    if (parent && !parent.querySelector('.image-error-placeholder')) {
      const placeholder = document.createElement('div');
      placeholder.className = 'image-error-placeholder';
      placeholder.textContent = 'Błąd ładowania obrazu';
      placeholder.style.cssText =
        'display: flex; align-items: center; justify-content: center; height: 100%; color: rgba(255, 255, 255, 0.5); font-size: 0.875rem;';
      parent.appendChild(placeholder);
    }
  }

  getTags(tags: unknown): string[] {
    if (!tags) {
      return [];
    }
    return Array.isArray(tags) ? tags : [tags as string];
  }

  formatPlaytime(playtime: unknown): string {
    if (playtime === null || playtime === undefined) {
      return '';
    }
    const hours = typeof playtime === 'number' ? playtime : Number(playtime);
    if (isNaN(hours) || hours < 0) {
      return '';
    }

    // Zaokrąglij do 1 miejsca po przecinku jeśli nie jest całkowitą liczbą
    const roundedHours = hours % 1 === 0 ? hours : Math.round(hours * 10) / 10;

    if (roundedHours === 1) {
      return '1 godzina';
    } else if (roundedHours < 5) {
      return `${roundedHours} godziny`;
    } else {
      return `${roundedHours} godzin`;
    }
  }
}
