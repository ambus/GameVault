import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActiveElement, ChartEvent } from 'chart.js';
import { ChartModule } from 'primeng/chart';
import { TableModule } from 'primeng/table';
import { PricePrivacyService } from '../../../core/privacy/price-privacy.service';
import { getYearMonthKey, parseIsoDateToLocalDate } from '../../../core/utils/date.utils';
import { GamesStore } from '../../games/games.store';
import { Purchase, getPurchases } from '../../games/schema/platform-purchases';

/** Gra kupiona na dwóch platformach to dwa wydatki, każdy w swoim miesiącu */
interface Expense extends Purchase {
  name: string | undefined;
}

@Component({
  standalone: true,
  selector: 'app-analysis',
  imports: [ChartModule, TableModule, DatePipe, CurrencyPipe],
  template: `
    <div class="analysis-container">
      <h1>Analizy</h1>

      <div class="chart-container">
        <h2>Wydatki na gry (miesięcznie)</h2>
        <p-chart type="bar" [data]="data()" [options]="options"></p-chart>
      </div>

      @if (selectedMonth()) {
        <div class="details-container">
          <div class="header-row">
            <h2>Szczegóły dla {{ selectedMonth() }}</h2>
            <button class="btn-close" (click)="clearSelection()">Zamknij</button>
          </div>

          <p-table [value]="selectedMonthExpenses()" styleClass="p-datatable-sm">
            <ng-template pTemplate="header">
              <tr>
                <th>Data zakupu</th>
                <th>Tytuł</th>
                <th>Platforma</th>
                <th class="text-right">Cena</th>
              </tr>
            </ng-template>
            <ng-template pTemplate="body" let-expense>
              <tr>
                <td>{{ expense.date | date: 'dd.MM.yyyy' }}</td>
                <td>{{ expense.name }}</td>
                <td>{{ expense.platform }}</td>
                <td class="text-right">
                  {{ pricePrivacy.mask(expense.price) | currency: 'PLN' : 'symbol' : '1.2-2' }}
                </td>
              </tr>
            </ng-template>
          </p-table>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .analysis-container {
        padding: 2rem;
        max-width: 1200px;
        margin: 0 auto;
      }

      .chart-container {
        background-color: var(--color-panel-bg);
        padding: 1.5rem;
        border-radius: 12px;
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.03);
        margin-top: 2rem;
      }

      h2 {
        margin-top: 0;
        margin-bottom: 1.5rem;
        font-size: 1.25rem;
        color: var(--color-dark-text);
      }

      .details-container {
        background-color: var(--color-panel-bg);
        padding: 1.5rem;
        border-radius: 12px;
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.03);
        margin-top: 2rem;
        animation: fadeIn 0.3s ease-in-out;
      }

      .header-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 1rem;
      }

      .text-right {
        text-align: right;
      }

      .btn-close {
        background: transparent;
        border: 1px solid rgba(255, 255, 255, 0.2);
        color: rgba(255, 255, 255, 0.8);
        padding: 0.5rem 1rem;
        border-radius: 6px;
        cursor: pointer;
        transition: all 0.2s;
      }

      .btn-close:hover {
        background: rgba(255, 255, 255, 0.1);
        color: #fff;
      }

      @keyframes fadeIn {
        from {
          opacity: 0;
          transform: translateY(10px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalysisExpensesComponent {
  private readonly store = inject(GamesStore);
  protected readonly pricePrivacy = inject(PricePrivacyService);

  // Track selected month for details view
  readonly selectedMonth = signal<string | null>(null);

  private readonly expenses = computed<Expense[]>(() =>
    this.store
      .games()
      .flatMap((game) => getPurchases(game).map((purchase) => ({ ...purchase, name: game.name }))),
  );

  readonly data = computed(() => {
    const expensesByMonth = new Map<string, number>();

    // 1. Group expenses by month (YYYY-MM)
    this.expenses().forEach((expense) => {
      // Skip if no price or not purchased
      if (!expense.price || !expense.date) return;

      const price = Number(this.pricePrivacy.mask(expense.price));
      if (isNaN(price)) return;

      const key = getYearMonthKey(expense.date);
      if (!key) return;

      const current = expensesByMonth.get(key) || 0;
      expensesByMonth.set(key, current + price);
    });

    // 2. Sort by date
    const sortedKeys = Array.from(expensesByMonth.keys()).sort();

    // 3. Prepare data for Chart.js
    return {
      labels: sortedKeys,
      datasets: [
        {
          label: 'Wydatki (PLN)',
          data: sortedKeys.map((key) => expensesByMonth.get(key)),
          backgroundColor: '#4ade80', // green-400
          borderColor: '#22c55e', // green-500
          borderWidth: 1,
        },
      ],
    };
  });

  readonly selectedMonthExpenses = computed(() => {
    const month = this.selectedMonth();
    if (!month) return [];

    return this.expenses()
      .filter((expense) => getYearMonthKey(expense.date) === month)
      .sort((a, b) => {
        // Sort by purchase date desc
        const dateA = parseIsoDateToLocalDate(a.date)?.getTime() ?? 0;
        const dateB = parseIsoDateToLocalDate(b.date)?.getTime() ?? 0;
        return dateB - dateA;
      });
  });

  readonly options = {
    plugins: {
      legend: {
        labels: {
          color: '#ffffff',
        },
      },
      tooltip: {
        mode: 'index',
        intersect: false,
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          color: 'rgba(255, 255, 255, 0.8)',
        },
        grid: {
          color: 'rgba(255, 255, 255, 0.1)',
          drawBorder: false,
        },
      },
      x: {
        ticks: {
          color: 'rgba(255, 255, 255, 0.8)',
        },
        grid: {
          color: 'rgba(255, 255, 255, 0.1)',
          drawBorder: false,
        },
      },
    },
    onClick: (_event: ChartEvent, elements: ActiveElement[]) => {
      if (elements && elements.length > 0) {
        const index = elements[0].index;
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        if (this.data().labels && this.data().labels[index]) {
          // eslint-disable-next-line @typescript-eslint/ban-ts-comment
          // @ts-ignore
          this.selectedMonth.set(this.data().labels[index]);
        }
      }
    },
    onHover: (event: ChartEvent, elements: ActiveElement[]) => {
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore
      event.native.target.style.cursor = elements[0] ? 'pointer' : 'default';
    },
  };

  clearSelection() {
    this.selectedMonth.set(null);
  }
}
