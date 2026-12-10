import { formatDisplayDate } from '../../core/utils/date.utils';
import { PLATFORM_LABELS } from '../releases/releases.types';
import { getDatePrecision, normalizeTitle } from '../releases/releases.utils';
import {
  MoveToWishlistDraft,
  PortCheck,
  PortPlatform,
  PortRelease,
  PortReleaseView,
  PortStatus,
  PortWatchEntry,
  WishlistItem,
} from './wishlist.types';

/** Wartości pola „Platforma” formularza listy życzeń. */
const WISHLIST_PLATFORMS: Record<PortPlatform, string> = {
  switch: 'Nintendo Switch',
  switch2: 'Nintendo Switch 2',
};

function isReleased(release: PortRelease, today: string): boolean {
  const date = release.releaseDate ?? '';
  return getDatePrecision(date) !== 'tba' && date <= today;
}

function formatReleaseDate(releaseDate: string | undefined, released: boolean): string {
  const date = releaseDate ?? '';
  switch (getDatePrecision(date)) {
    case 'tba':
      return 'termin nieznany';
    case 'year':
      return released ? `od ${date.slice(0, 4)} r.` : `premiera w ${date.slice(0, 4)} r.`;
    default:
      return released ? `od ${formatDisplayDate(date)}` : `premiera ${formatDisplayDate(date)}`;
  }
}

function toReleaseView(release: PortRelease, today: string): PortReleaseView {
  const released = isReleased(release, today);
  return {
    platform: release.platform,
    platformLabel: PLATFORM_LABELS[release.platform],
    isReleased: released,
    dateLabel: formatReleaseDate(release.releaseDate, released),
    url: release.url,
  };
}

/** Data i godzina sprawdzenia, np. „10 gru 2026, 14:05”. */
export function formatCheckedAt(isoDateTime: string): string {
  return new Date(isoDateTime).toLocaleString('pl-PL', { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * Status portu gry. Wynik sprawdzenia innego tytułu (gra zmieniła nazwę) się nie liczy,
 * dopóki funkcja nie sprawdzi gry ponownie.
 */
export function getPortStatus(
  item: WishlistItem,
  check: PortCheck | undefined,
  today: string,
): PortStatus {
  if (!check || normalizeTitle(check.name) !== normalizeTitle(item.name ?? '')) {
    return { kind: 'unchecked' };
  }
  if (check.releases.length === 0) {
    return { kind: 'missing', checkedAt: check.checkedAt };
  }

  const releases = [...check.releases]
    .sort((a, b) => (a.releaseDate ?? '9999').localeCompare(b.releaseDate ?? '9999'))
    .map((release) => toReleaseView(release, today));
  return {
    kind: 'found',
    checkedAt: check.checkedAt,
    isReleased: releases.some((release) => release.isReleased),
    releases,
  };
}

function getStatusRank(status: PortStatus): number {
  if (status.kind !== 'found') {
    return 2;
  }
  return status.isReleased ? 0 : 1;
}

/** Najpierw gry już dostępne na Switchu, potem zapowiedziane, na końcu pozostałe; w grupie po nazwie. */
export function comparePortEntries(a: PortWatchEntry, b: PortWatchEntry): number {
  return (
    getStatusRank(a.status) - getStatusRank(b.status) ||
    (a.item.name ?? '').localeCompare(b.item.name ?? '')
  );
}

/**
 * Wartości dla formularza listy życzeń: z wydanej wersji (przed zapowiedzianą),
 * a przy obu dostępnych z wersji na Switcha 2.
 */
export function toMoveToWishlistDraft(
  item: WishlistItem,
  check: PortCheck | undefined,
  today: string,
): MoveToWishlistDraft {
  const releases = check && getPortStatus(item, check, today).kind === 'found' ? check.releases : [];
  const [release] = [...releases].sort(
    (a, b) =>
      Number(isReleased(b, today)) - Number(isReleased(a, today)) ||
      Number(b.platform === 'switch2') - Number(a.platform === 'switch2'),
  );
  if (!release) {
    return {};
  }

  const hasDate = getDatePrecision(release.releaseDate ?? '') !== 'tba';
  return {
    platform: WISHLIST_PLATFORMS[release.platform],
    releaseDate: hasDate ? release.releaseDate : undefined,
    link: release.url ?? item.link,
  };
}
