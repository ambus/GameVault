import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const IMAGE_URLS: Record<string, string> = {
  'nintendo switch':
    'https://upload.wikimedia.org/wikipedia/commons/9/9f/Nintendo-switch-icon.png',
  'nintendo switch 2':
    'https://upload.wikimedia.org/wikipedia/commons/c/c9/Nintendo_Switch_2_logo.svg',
};

const ICONS: Record<string, string> = {
  mac: 'pi pi-apple',
  ps5: 'pi pi-play',
  xbox: 'pi pi-microsoft',
  'xbox series': 'pi pi-microsoft',
};

/** Ikona jednej platformy; nazwę obok albo w podpowiedzi dodaje widok, który jej używa. */
@Component({
  selector: 'app-platform-icon',
  template: `
    @if (imageUrl(); as url) {
      <img [src]="url" [alt]="platform()" />
    } @else {
      <i [class]="icon()" role="img" [attr.aria-label]="platform()"></i>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      color: var(--color-text-secondary);
    }

    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }

    i {
      font-size: 1.2rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformIconComponent {
  readonly platform = input.required<string>();

  private readonly key = computed(() => this.platform().trim().toLowerCase());
  readonly imageUrl = computed(() => IMAGE_URLS[this.key()] ?? null);
  readonly icon = computed(() => ICONS[this.key()] ?? 'pi pi-desktop');
}
