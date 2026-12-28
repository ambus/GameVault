import { Directive, ElementRef, Injector, afterNextRender, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, NavigationStart, Router } from '@angular/router';

/** Znacznik tras z listami, które po powrocie z formularza mają wrócić na to samo miejsce. */
export const KEEP_SCROLL = { keepScroll: true } as const;

/** `info` nawigacji, która zamyka formularz i wraca na listę w innym dziale, niż otwarto formularz. */
export const RETURN_TO_LIST = 'return-to-list';

/**
 * Pozycja przewinięcia kontenera wspólnego dla wszystkich widoków (strona sama się nie przewija,
 * więc `withInMemoryScrolling` routera tu nie działa). Każdy widok otwiera się od góry, a lista
 * oznaczona `KEEP_SCROLL` wraca na swoje miejsce po powrocie z formularza albo przyciskiem „Wstecz”.
 */
@Directive({ selector: '[appRouterScroll]' })
export class RouterScrollDirective {
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly container = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly positions = new Map<string, number>();
  private previousPath = '';
  private isBackNavigation = false;
  private isReturnToList = false;

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.previousPath = getPath(this.router.url);
        this.positions.set(this.previousPath, this.container.scrollTop);
        this.isBackNavigation = event.navigationTrigger === 'popstate';
        this.isReturnToList = this.router.currentNavigation()?.extras.info === RETURN_TO_LIST;
      } else if (event instanceof NavigationEnd) {
        this.scrollTo(getPath(event.urlAfterRedirects));
      }
    });
  }

  private scrollTo(path: string): void {
    if (path === this.previousPath) {
      return;
    }
    const isReturn =
      this.isBackNavigation ||
      this.isReturnToList ||
      getSection(path) === getSection(this.previousPath);
    const position = isReturn && this.keepsScroll() ? (this.positions.get(path) ?? 0) : 0;
    // Dopiero po wyrenderowaniu widoku kontener ma wysokość, do której da się przewinąć
    afterNextRender(
      { write: () => (this.container.scrollTop = position) },
      { injector: this.injector },
    );
  }

  private keepsScroll(): boolean {
    let route: ActivatedRouteSnapshot = this.router.routerState.snapshot.root;
    while (route.firstChild) {
      route = route.firstChild;
    }
    return route.data['keepScroll'] === true;
  }
}

function getPath(url: string): string {
  return url.split(/[?#]/)[0].replace(/\/$/, '');
}

/** Pierwszy człon adresu, np. `games` dla `/games/new` */
function getSection(path: string): string {
  return path.split('/')[1] ?? '';
}
