import { Injectable, inject } from '@angular/core';
import { Firestore, collection, deleteDoc, doc, getDocs, setDoc } from '@angular/fire/firestore';
import { WatchedRelease } from './releases.types';

@Injectable({ providedIn: 'root' })
export class WatchedReleasesService {
  private readonly firestore = inject(Firestore);
  private readonly collectionName = 'watchedReleases';

  async list(): Promise<WatchedRelease[]> {
    const snapshot = await getDocs(collection(this.firestore, this.collectionName));
    return snapshot.docs.map((item) => ({ ...item.data(), watchKey: item.id }) as WatchedRelease);
  }

  // ID dokumentu = watchKey, więc ponowne oznaczenie jest idempotentne
  async watch(release: WatchedRelease): Promise<void> {
    const { watchKey, ...data } = release;
    await setDoc(doc(this.firestore, `${this.collectionName}/${watchKey}`), data);
  }

  async unwatch(watchKey: string): Promise<void> {
    await deleteDoc(doc(this.firestore, `${this.collectionName}/${watchKey}`));
  }
}
