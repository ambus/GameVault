import { Location } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MessageService } from 'primeng/api';
import { Observable, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { PricePrivacyService } from '../../../core/privacy/price-privacy.service';
import { GameInfoStore } from '../../game-info/game-info.store';
import { WishlistStore } from '../../wishlist/wishlist.store';
import { GameFormComponent } from '../game-form/game-form.component';
import { GAMES_ROUTES } from '../games.routes';
import { GamesService } from '../games.service';
import { Game } from '../games.types';
import { GameDetailsComponent } from './game-details.component';

const GAMES: Game[] = [
  {
    id: 'g1',
    name: 'Wiedźmin 3',
    genre: 'RPG',
    platforms: ['PC', 'Nintendo Switch'],
    status: 'completed',
    rating: 9,
    purchasePrice: 120,
    platformPrices: { PC: 90, 'Nintendo Switch': 30 },
  },
  { id: 'd1', name: 'Krew i wino', type: 'dlc', parentGameId: 'g1', platforms: ['PC'] },
];

describe('Podgląd gry', () => {
  let harness: RouterTestingHarness;
  let router: Router;
  const update = vi.fn<(id: string, game: Partial<Game>) => Observable<void>>(() => of(undefined));

  const page = (): HTMLElement => harness.routeNativeElement!;
  const text = (selector: string): string[] =>
    [...page().querySelectorAll(selector)].map((element) => element.textContent?.trim() ?? '');
  const click = async (selector: string): Promise<void> => {
    page().querySelector<HTMLElement>(selector)!.click();
    await settle();
  };

  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  beforeEach(async () => {
    localStorage.clear();
    update.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'games', children: GAMES_ROUTES },
          { path: 'wishlist', children: [] },
        ]),
        MessageService,
        { provide: AuthService, useValue: { isAuthenticated: signal(true) } },
        {
          provide: GamesService,
          useValue: { watchAll: () => of(GAMES), update, delete: () => of(undefined) },
        },
        {
          provide: GameInfoStore,
          useValue: { entriesById: signal(new Map()), sync: () => Promise.resolve() },
        },
        { provide: WishlistStore, useValue: { remove: vi.fn() } },
      ],
    });
    router = TestBed.inject(Router);
    router.setUpLocationChangeListener();
    harness = await RouterTestingHarness.create('/games');
  });

  it('otwiera podgląd zamiast formularza i pokazuje wszystkie platformy', async () => {
    await harness.navigateByUrl('/games/g1', GameDetailsComponent);

    expect(text('.title')).toEqual(['Wiedźmin 3']);
    expect(text('.platform')).toEqual(['PC', 'Nintendo Switch']);
    expect(text('.dlc-name')).toEqual(['Krew i wino']);
    expect(page().querySelector('app-dynamic-form')).toBeNull();
  });

  it('nie zdradza ukrytej ceny', async () => {
    await harness.navigateByUrl('/games/g1', GameDetailsComponent);

    expect(page().textContent).toMatch(/0,00\szł/);
    expect(page().textContent).not.toMatch(/120|90/);
  });

  it('przechodzi do DLC, a z niego do gry głównej', async () => {
    await harness.navigateByUrl('/games/g1', GameDetailsComponent);

    await click('.dlc-item');
    expect(text('.title')).toEqual(['Krew i wino']);
    expect(page().querySelector('.dlc-section')).toBeNull();

    await click('.parent-game-link');
    expect(text('.title')).toEqual(['Wiedźmin 3']);
  });

  it('po zapisie wraca do podglądu z nowymi danymi, platformy w stałej kolejności', async () => {
    await harness.navigateByUrl('/games/g1', GameDetailsComponent);
    await click('.edit-link');
    expect(router.url).toBe('/games/g1/edit');

    const form = harness.routeDebugElement!.componentInstance as GameFormComponent;
    form.dynamicForm()!.form.get('platforms')!.setValue(['Nintendo Switch 2', 'PC']);
    form.onSave();
    await settle();

    expect(router.url).toBe('/games/g1');
    expect(text('.platform')).toEqual(['PC', 'Nintendo Switch 2']);
    // Cena PC była ukryta w formularzu, więc zostaje prawdziwa, a nie 0 zł; cena odznaczonej znika
    expect(update).toHaveBeenCalledWith(
      'g1',
      expect.objectContaining({
        platforms: ['PC', 'Nintendo Switch 2'],
        platformPrices: { PC: 90 },
        purchasePrice: 90,
      }),
    );

    // Jedno cofnięcie prowadzi na listę, bez powrotu do zamkniętego formularza
    TestBed.inject(Location).back();
    await settle();
    expect(router.url).toBe('/games');
  });

  it('przy ukrytych cenach zmienia tylko cenę wpisaną dla jednej platformy', async () => {
    const form = await harness.navigateByUrl('/games/g1/edit', GameFormComponent);
    const labels = text('.field-label').filter((label) => label.startsWith('Cena'));
    const control = form.dynamicForm()!.form.get('purchasePrice_Nintendo-Switch')!;
    expect(labels).toEqual(['Cena zakupu (PC)', 'Cena zakupu (Nintendo Switch)']);
    expect(control.value).toBe(0);

    control.setValue(45.5);
    control.markAsDirty();
    form.onSave();
    await settle();

    const [, saved] = update.mock.calls[0];
    expect(saved.platformPrices).toEqual({ PC: 90, 'Nintendo Switch': 45.5 });
    expect(saved.purchasePrice).toBe(135.5);
    expect(Object.keys(saved).filter((key) => key.startsWith('purchasePrice_'))).toEqual([]);
  });

  it('pokazuje ceny w formularzu po odsłonięciu i czyści je dla abonamentu', async () => {
    const form = await harness.navigateByUrl('/games/g1/edit', GameFormComponent);
    TestBed.inject(PricePrivacyService).toggle();
    harness.detectChanges();
    const controls = form.dynamicForm()!.form;
    expect(controls.get('purchasePrice_PC')!.value).toBe(90);

    controls.get('version')!.setValue('subscription');
    controls.get('version')!.markAsDirty();
    form.onSave();
    await settle();

    expect(update).toHaveBeenCalledWith(
      'g1',
      expect.objectContaining({ platformPrices: null, purchasePrice: null }),
    );
  });

  it('po anulowaniu edycji preorderu nadal wraca na listę życzeń', async () => {
    await router.navigate(['/games', 'g1'], { state: { returnToWishlist: true } });
    await settle();
    await click('.edit-link');

    (harness.routeDebugElement!.componentInstance as GameFormComponent).onCancel();
    await settle();
    expect(router.url).toBe('/games/g1');

    await click('.back-link');
    expect(router.url).toBe('/wishlist');
  });

  it('formularz otwarty z adresu zamyka się w podglądzie, a usunięcie gry prowadzi na listę', async () => {
    const form = await harness.navigateByUrl('/games/g1/edit', GameFormComponent);
    form.onCancel();
    await settle();
    expect(router.url).toBe('/games/g1');

    await click('.edit-link');
    const reopened = harness.routeDebugElement!.componentInstance as GameFormComponent;
    reopened.openDeleteDialog();
    reopened.deleteForm.setValue({ confirmName: 'Wiedźmin 3' });
    reopened.onDelete();
    await settle();
    expect(router.url).toBe('/games');
  });

  it('mówi, że gry nie ma, zamiast pokazywać pusty widok', async () => {
    await harness.navigateByUrl('/games/usunieta', GameDetailsComponent);

    expect(text('.state')).toEqual(['Nie ma takiej gry. Mogła zostać usunięta.']);
  });
});
