import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Tooltip } from 'primeng/tooltip';
import { GameInfo } from './game-info.types';
import { describeInfo, getSummary } from './game-info.utils';

/** Oceny z recenzji i od graczy oraz czas przejścia w jednej linii na karcie gry. */
@Component({
  selector: 'app-game-info-summary',
  imports: [Tooltip],
  template: `
    @if (summary(); as data) {
      <ul class="summary" [pTooltip]="tooltip()" tooltipPosition="top" aria-label="Dane z IGDB">
        @for (score of data.scores; track score.label) {
          <li>
            <span class="score" [attr.data-score-tier]="score.tier">{{ score.score }}</span>
            {{ score.label }}
          </li>
        }
        @if (data.hours) {
          <li>
            <i class="pi pi-clock" aria-hidden="true"></i>
            <span class="sr-only">Czas przejścia około</span>
            {{ data.hours }}
          </li>
        }
      </ul>
    }
  `,
  styles: `
    .summary {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.375rem 0.875rem;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 0.8125rem;
      color: var(--color-text-secondary);
    }

    li {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
    }

    .score {
      min-width: 1.875rem;
      padding: 0.125rem 0.3125rem;
      border-radius: 6px;
      font-size: 0.8125rem;
      font-weight: 700;
      line-height: 1.25;
      text-align: center;
      font-variant-numeric: tabular-nums;
      color: var(--score-color);
      background-color: var(--score-bg);
    }

    .pi-clock {
      font-size: 0.8125rem;
      color: var(--color-playtime);
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
  // Bez danych element nie zajmuje miejsca na karcie
  host: { '[hidden]': '!summary()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameInfoSummaryComponent {
  readonly info = input<GameInfo | null | undefined>(null);

  readonly summary = computed(() => getSummary(this.info()));

  readonly tooltip = computed(() => {
    const info = this.info();
    return info ? describeInfo(info) : '';
  });
}
