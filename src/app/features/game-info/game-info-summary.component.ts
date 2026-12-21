import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Tooltip } from 'primeng/tooltip';
import { GameInfo } from './game-info.types';
import { getDetails, getSummaryParts } from './game-info.utils';

/** Oceny z recenzji i od graczy oraz czas przejścia w jednej linii na karcie gry. */
@Component({
  selector: 'app-game-info-summary',
  imports: [Tooltip],
  template: `
    @if (parts().length) {
      <ul class="summary" [pTooltip]="tooltip()" tooltipPosition="top" aria-label="Dane z IGDB">
        @for (part of parts(); track part) {
          <li>{{ part }}</li>
        }
      </ul>
    }
  `,
  styles: `
    .summary {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 0.8125rem;
      color: var(--color-text-secondary);
    }

    li:not(:last-child)::after {
      content: '·';
      margin-left: 0.5rem;
    }
  `,
  // Bez danych element nie zajmuje miejsca na karcie
  host: { '[hidden]': '!parts().length' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameInfoSummaryComponent {
  readonly info = input<GameInfo | null | undefined>(null);

  readonly parts = computed(() => getSummaryParts(this.info()));

  readonly tooltip = computed(() => {
    const info = this.info();
    return info
      ? getDetails(info)
          .map(({ label, value, note }) => `${label}: ${value}${note ? ` (${note})` : ''}`)
          .join('\n')
      : '';
  });
}
