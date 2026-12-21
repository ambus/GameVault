import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { BadgeModule } from 'primeng/badge';
import { ButtonModule } from 'primeng/button';
import { filter, map } from 'rxjs';
import { WishlistStore } from '../../features/wishlist/wishlist.store';
import { HeaderComponent } from '../ui/header/header.component';
import { RouterScrollDirective } from './router-scroll.directive';

@Component({
  standalone: true,
  selector: 'app-layout',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    RouterScrollDirective,
    HeaderComponent,
    ButtonModule,
    BadgeModule,
  ],
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LayoutComponent {
  private readonly router = inject(Router);

  sidebarVisible = signal(false);
  /** Gry czekające na port, które mają już wersję na Switcha */
  readonly foundPortsCount = inject(WishlistStore).foundPortsCount;

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(event => (event as NavigationEnd).urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  );

  readonly showAddButton = computed(() => {
    const url = this.currentUrl();
    // Przycisk widoczny tylko na stronie głównej listy gier i obu zakładkach listy życzeń
    return ['/games', '/wishlist', '/wishlist/ports'].includes(url.replace(/\/$/, ''));
  });

  readonly addLink = computed(() => {
    const url = this.currentUrl();
    if (url.startsWith('/wishlist/ports')) {
      return ['/wishlist', 'ports', 'new'];
    }
    return url.startsWith('/wishlist') ? ['/wishlist', 'new'] : ['/games', 'new'];
  });

  toggleSidebar(): void {
    this.sidebarVisible.update((v) => !v);
  }
}

