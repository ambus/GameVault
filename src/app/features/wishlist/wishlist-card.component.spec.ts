import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WishlistCardComponent } from './wishlist-card.component';
import { PortStatus, WishlistItem } from './wishlist.types';

describe('WishlistCardComponent', () => {
  let fixture: ComponentFixture<WishlistCardComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (selector: string): string[] =>
    [...element().querySelectorAll(selector)].map((node) => node.textContent?.trim() ?? '');

  function render(item: WishlistItem, portStatus: PortStatus | null = null): void {
    fixture.componentRef.setInput('item', item);
    fixture.componentRef.setInput('portStatus', portStatus);
    fixture.detectChanges();
  }

  const portItem: WishlistItem = {
    id: 'p1',
    name: 'Balatro',
    platform: '',
    awaitingPort: true,
    link: 'https://store.steampowered.com/app/2379780',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [WishlistCardComponent] }).compileComponents();
    fixture = TestBed.createComponent(WishlistCardComponent);
  });

  it('pokazuje platformę zwykłej gry z listy życzeń, bez statusu portu', () => {
    render({ id: 'w1', name: 'Silksong', platform: 'Nintendo Switch 2', link: 'https://x' });

    expect(element().querySelector('.game-icons img')?.getAttribute('alt')).toBe('Nintendo Switch 2');
    expect(element().querySelector('.port-status')).toBeNull();
  });

  it('oznacza zamówiony preorder i nie pozwala go usunąć ani przenieść z listy życzeń', () => {
    fixture.componentRef.setInput('isPreorder', true);
    render({
      id: 'g1',
      name: 'Pokopia',
      platform: 'Nintendo Switch',
      platforms: ['Nintendo Switch', 'Nintendo Switch 2'],
    });

    expect(text('.preorder-tag .p-tag-label')).toEqual(['Zamówiony preorder']);
    expect(element().querySelector('.game-actions')).toBeNull();
    expect(
      [...element().querySelectorAll('.game-icons img')].map((img) => img.getAttribute('alt')),
    ).toEqual(['Nintendo Switch', 'Nintendo Switch 2']);
  });

  it('pokazuje wydane i zapowiedziane porty z linkiem do eShopu i wyróżnia kartę', () => {
    render(portItem, {
      kind: 'found',
      checkedAt: '2026-12-10T12:00:00.000Z',
      isReleased: true,
      releases: [
        {
          platform: 'switch',
          platformLabel: 'Switch',
          isReleased: true,
          dateLabel: 'od 20 lut 2024',
          url: 'https://eshop/b1',
        },
        { platform: 'switch2', platformLabel: 'Switch 2', isReleased: false, dateLabel: 'termin nieznany' },
      ],
    });

    expect(text('.port-release .p-tag-label')).toEqual(['Dostępna na Switch', 'Zapowiedziana na Switch 2']);
    expect(text('.port-date')).toEqual(['od 20 lut 2024', 'termin nieznany']);
    expect(element().querySelectorAll('.port-link')).toHaveLength(1);
    expect(element().querySelector('.port-link')?.getAttribute('href')).toBe('https://eshop/b1');
    expect(element().querySelector('p-card')?.classList).toContain('port-available');
    expect(element().querySelector('.game-icons')).toBeNull();
  });

  it('informuje o braku portu i niesprawdzonej grze', () => {
    render(portItem, { kind: 'missing', checkedAt: '2026-12-10T12:00:00.000Z' });
    expect(text('.port-note')[0]).toContain('Brak wersji na Switcha · sprawdzono');

    render(portItem, { kind: 'unchecked' });
    expect(text('.port-note')[0]).toContain('Czeka na sprawdzenie');
    expect(element().querySelector('p-card')?.classList).not.toContain('port-available');
  });

  it('przenosi grę czekającą na port na listę życzeń zamiast do gier', () => {
    render(portItem, { kind: 'unchecked' });
    const moved: WishlistItem[] = [];
    let clicked = false;
    fixture.componentInstance.moveToWishlist.subscribe((item) => moved.push(item));
    fixture.componentInstance.cardClick.subscribe(() => (clicked = true));

    const moveButton = element().querySelector<HTMLButtonElement>(
      'p-button[ariaLabel="Przenieś na listę życzeń"] button',
    );
    moveButton?.click();

    expect(moved).toEqual([portItem]);
    expect(clicked).toBe(false);
  });
});
