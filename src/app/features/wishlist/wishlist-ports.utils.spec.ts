import { PortCheck, PortWatchEntry, WishlistItem } from './wishlist.types';
import { comparePortEntries, getPortStatus, toMoveToWishlistDraft } from './wishlist-ports.utils';

const TODAY = '2026-12-10';

function watched(name: string, extra: Partial<WishlistItem> = {}): WishlistItem {
  return { id: `id-${name}`, name, platform: '', awaitingPort: true, ...extra };
}

function checked(name: string, releases: PortCheck['releases'] = []): PortCheck {
  return { wishlistId: `id-${name}`, name, checkedAt: '2026-12-10T12:00:00.000Z', releases };
}

describe('getPortStatus', () => {
  it('jest niesprawdzona przed pierwszym sprawdzeniem', () => {
    expect(getPortStatus(watched('Balatro'), undefined, TODAY)).toEqual({ kind: 'unchecked' });
  });

  it('pomija wynik sprawdzenia poprzedniej nazwy gry', () => {
    const status = getPortStatus(watched('Hades II'), checked('Hades'), TODAY);

    expect(status).toEqual({ kind: 'unchecked' });
  });

  it('przyjmuje wynik dla nazwy różniącej się tylko interpunkcją', () => {
    const status = getPortStatus(watched('Hollow Knight Silksong'), checked('Hollow Knight: Silksong'), TODAY);

    expect(status.kind).toBe('missing');
  });

  it('nie ma portu, gdy eShop nie ma wersji na Switcha', () => {
    expect(getPortStatus(watched('Disco Elysium'), checked('Disco Elysium'), TODAY)).toEqual({
      kind: 'missing',
      checkedAt: '2026-12-10T12:00:00.000Z',
    });
  });

  it('ma wydany port, gdy wersja na Switcha już wyszła', () => {
    const check = checked('Balatro', [
      { title: 'Balatro', platform: 'switch2', releaseDate: '2026-02-25', url: 'https://eshop/b2' },
      { title: 'Balatro', platform: 'switch', releaseDate: '2024-02-20', url: 'https://eshop/b1' },
    ]);

    const status = getPortStatus(watched('Balatro'), check, TODAY);

    expect(status.kind).toBe('found');
    if (status.kind === 'found') {
      expect(status.isReleased).toBe(true);
      expect(status.releases.map((release) => release.platformLabel)).toEqual(['Switch', 'Switch 2']);
      expect(status.releases[0].url).toBe('https://eshop/b1');
      expect(status.releases[0].dateLabel).toMatch(/^od 20 .+ 2024$/);
    }
  });

  it('ma zapowiedziany port z czytelnym terminem', () => {
    const check = checked('Elden Ring', [
      { title: 'ELDEN RING Tarnished Edition', platform: 'switch2', releaseDate: '2027-12-31' },
      { title: 'ELDEN RING', platform: 'switch', releaseDate: '2050-12-31' },
    ]);

    const status = getPortStatus(watched('Elden Ring'), check, TODAY);

    expect(status.kind).toBe('found');
    if (status.kind === 'found') {
      expect(status.isReleased).toBe(false);
      expect(status.releases.map((release) => release.dateLabel)).toEqual([
        'premiera w 2027 r.',
        'termin nieznany',
      ]);
    }
  });

  it('traktuje port wydany dziś jako dostępny', () => {
    const check = checked('Hades', [{ title: 'Hades', platform: 'switch', releaseDate: TODAY }]);

    const status = getPortStatus(watched('Hades'), check, TODAY);

    expect(status.kind === 'found' && status.isReleased).toBe(true);
  });
});

describe('comparePortEntries', () => {
  it('pokazuje najpierw wydane porty, potem zapowiedziane, a resztę po nazwie', () => {
    const entry = (name: string, status: PortWatchEntry['status']): PortWatchEntry => ({
      item: watched(name),
      status,
    });
    const entries = [
      entry('Zeta', { kind: 'unchecked' }),
      entry('Alpha', { kind: 'missing', checkedAt: '' }),
      entry('Announced', { kind: 'found', checkedAt: '', isReleased: false, releases: [] }),
      entry('Released', { kind: 'found', checkedAt: '', isReleased: true, releases: [] }),
    ];

    const names = [...entries].sort(comparePortEntries).map((e) => e.item.name);

    expect(names).toEqual(['Released', 'Announced', 'Alpha', 'Zeta']);
  });
});

describe('toMoveToWishlistDraft', () => {
  it('wybiera wydaną wersję, a z wydanych wersję na Switcha 2', () => {
    const check = checked('Hollow Knight', [
      { title: 'Hollow Knight', platform: 'switch', releaseDate: '2018-06-12', url: 'https://eshop/hk1' },
      { title: 'Hollow Knight', platform: 'switch2', releaseDate: '2026-02-05', url: 'https://eshop/hk2' },
      { title: 'Hollow Knight', platform: 'switch2', releaseDate: '2027-03-01', url: 'https://eshop/hk3' },
    ]);

    const draft = toMoveToWishlistDraft(watched('Hollow Knight'), check, TODAY);

    expect(draft).toEqual({
      platform: 'Nintendo Switch 2',
      releaseDate: '2026-02-05',
      link: 'https://eshop/hk2',
    });
  });

  it('pomija nieznaną datę i zostawia własny link, gdy eShop go nie podaje', () => {
    const check = checked('Elden Ring', [
      { title: 'ELDEN RING', platform: 'switch', releaseDate: '2050-12-31' },
    ]);
    const item = watched('Elden Ring', { link: 'https://store.steampowered.com/app/1245620' });

    expect(toMoveToWishlistDraft(item, check, TODAY)).toEqual({
      platform: 'Nintendo Switch',
      releaseDate: undefined,
      link: 'https://store.steampowered.com/app/1245620',
    });
  });

  it('jest pusty bez portu i przy nieaktualnym sprawdzeniu', () => {
    expect(toMoveToWishlistDraft(watched('Disco Elysium'), undefined, TODAY)).toEqual({});
    const staleCheck = checked('Hades', [{ title: 'Hades', platform: 'switch', releaseDate: '2020-09-17' }]);
    expect(toMoveToWishlistDraft(watched('Hades II'), staleCheck, TODAY)).toEqual({});
  });
});
