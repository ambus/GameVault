import { Location } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
import { KEEP_SCROLL, RETURN_TO_LIST, RouterScrollDirective } from './router-scroll.directive';

@Component({ template: '' })
class PageComponent {}

@Component({
  imports: [RouterOutlet, RouterScrollDirective],
  template: '<div class="container" appRouterScroll><router-outlet /></div>',
})
class HostComponent {}

describe('RouterScrollDirective', () => {
  let router: Router;
  let container: HTMLElement;
  let settle: () => Promise<void>;

  async function goTo(url: string): Promise<void> {
    await router.navigateByUrl(url);
    await settle();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'games', component: PageComponent, data: KEEP_SCROLL },
          { path: 'games/:id', component: PageComponent },
          { path: 'wishlist', component: PageComponent, data: KEEP_SCROLL },
        ]),
      ],
    });
    router = TestBed.inject(Router);
    router.setUpLocationChangeListener();
    const fixture = TestBed.createComponent(HostComponent);
    settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
    };
    container = (fixture.nativeElement as HTMLElement).querySelector('.container')!;
    await goTo('/games');
    container.scrollTop = 1800;
  });

  it('otwiera grę od góry, a po powrocie przywraca miejsce na liście', async () => {
    await goTo('/games/1');
    expect(container.scrollTop).toBe(0);

    container.scrollTop = 700;
    await goTo('/games');
    expect(container.scrollTop).toBe(1800);
  });

  it('pamięta miejsce na liście także po przejściu między grami', async () => {
    await goTo('/games/1');
    container.scrollTop = 700;
    await goTo('/games/2');
    expect(container.scrollTop).toBe(0);

    await goTo('/games');
    expect(container.scrollTop).toBe(1800);
  });

  it('wraca na miejsce na liście życzeń po zamknięciu gry otwartej z tej listy', async () => {
    await goTo('/wishlist');
    container.scrollTop = 600;
    await goTo('/games/1');
    expect(container.scrollTop).toBe(0);

    await router.navigateByUrl('/wishlist', { info: RETURN_TO_LIST });
    await settle();
    expect(container.scrollTop).toBe(600);
  });

  it('po przejściu do innego działu zaczyna od góry, a „Wstecz” wraca na miejsce', async () => {
    await goTo('/wishlist');
    expect(container.scrollTop).toBe(0);
    await goTo('/games');
    expect(container.scrollTop).toBe(0);

    container.scrollTop = 900;
    await goTo('/wishlist');
    TestBed.inject(Location).back();
    await new Promise((resolve) => setTimeout(resolve));
    await settle();
    expect(router.url).toBe('/games');
    expect(container.scrollTop).toBe(900);
  });
});
