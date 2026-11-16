import { Injectable, isDevMode } from '@angular/core';
import { ReleasesPayload } from './releases.types';

// W produkcji funkcja jest dostępna przez rewrite Firebase Hosting;
// przy `ng serve` korzystamy z wdrożonej wersji (funkcja zwraca nagłówki CORS).
const RELEASES_API_URL = isDevMode()
  ? 'https://game-vault-66ad9.web.app/api/releases'
  : '/api/releases';

export class ReleasesApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReleasesApiError';
  }
}

@Injectable({ providedIn: 'root' })
export class ReleasesApiService {
  async fetchUpcoming(): Promise<ReleasesPayload> {
    let response: Response;
    try {
      response = await fetch(RELEASES_API_URL, { headers: { Accept: 'application/json' } });
    } catch {
      throw new ReleasesApiError('Brak połączenia z serwerem premier.');
    }

    if (!response.ok) {
      throw new ReleasesApiError(`Serwer premier zwrócił błąd (HTTP ${response.status}).`);
    }

    const payload = (await response.json()) as Partial<ReleasesPayload>;
    if (!Array.isArray(payload.items)) {
      throw new ReleasesApiError('Serwer premier zwrócił nieprawidłowe dane.');
    }

    return {
      source: payload.source ?? 'nintendo-eu',
      fetchedAt: payload.fetchedAt ?? new Date().toISOString(),
      items: payload.items,
    };
  }
}
