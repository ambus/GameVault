import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PricePrivacyService } from '../../../core/privacy/price-privacy.service';
import { GamesStore } from '../../games/games.store';
import { Game } from '../../games/games.types';
import { AnalysisExpensesComponent } from './analysis-expenses.component';

const GAMES: Game[] = [
  {
    id: '1',
    name: 'Wiedźmin 3',
    platforms: ['PC', 'Nintendo Switch 2'],
    platformPrices: { PC: 100, 'Nintendo Switch 2': 50 },
    purchasePrice: 150,
    platformPurchaseDates: { PC: '2024-05-01', 'Nintendo Switch 2': '2026-08-10' },
    purchaseDate: '2024-05-01',
  },
  {
    id: '2',
    name: 'Hades',
    platforms: ['PC'],
    platformPrices: { PC: 30 },
    purchasePrice: 30,
    platformPurchaseDates: { PC: '2026-08-20' },
    purchaseDate: '2026-08-20',
  },
];

describe('AnalysisExpensesComponent', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [AnalysisExpensesComponent],
      providers: [
        { provide: GamesStore, useValue: { games: signal(GAMES) } },
        { provide: PricePrivacyService, useValue: { mask: (price: unknown) => price } },
      ],
    });
    return TestBed.createComponent(AnalysisExpensesComponent);
  }

  it('liczy zakup na każdej platformie w jego własnym miesiącu', () => {
    const { data } = setup().componentInstance;

    expect(data().labels).toEqual(['2024-05', '2026-08']);
    expect(data().datasets[0].data).toEqual([100, 80]);
  });

  it('w szczegółach miesiąca pokazuje tylko zakupy z tego miesiąca', () => {
    const component = setup().componentInstance;
    component.selectedMonth.set('2026-08');

    expect(
      component.selectedMonthExpenses().map(({ name, platform, price }) => [name, platform, price]),
    ).toEqual([
      ['Hades', 'PC', 30],
      ['Wiedźmin 3', 'Nintendo Switch 2', 50],
    ]);
  });

  it('pokazuje dzień zakupu bez przesunięcia o strefę czasową', () => {
    const fixture = setup();
    fixture.componentInstance.selectedMonth.set('2024-05');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('td')?.textContent).toBe('01.05.2024');
  });
});
