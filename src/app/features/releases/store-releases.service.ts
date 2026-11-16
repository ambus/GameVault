import { Injectable, inject } from '@angular/core';
import { Firestore, doc, getDoc } from '@angular/fire/firestore';
import { StoreReleasesSnapshot } from './releases.types';

/**
 * Wydania pudełkowe z kalendarzy sklepów (Perfect Blue, Ultima).
 * Dokument `storeReleases/latest` aktualizuje raz dziennie funkcja `syncStoreReleases`.
 */
@Injectable({ providedIn: 'root' })
export class StoreReleasesService {
  private readonly firestore = inject(Firestore);

  async getLatest(): Promise<StoreReleasesSnapshot | null> {
    const snapshot = await getDoc(doc(this.firestore, 'storeReleases/latest'));
    if (!snapshot.exists()) {
      return null;
    }
    const data = snapshot.data() as Partial<StoreReleasesSnapshot>;
    return {
      fetchedAt: data.fetchedAt ?? '',
      items: Array.isArray(data.items) ? data.items : [],
    };
  }
}
