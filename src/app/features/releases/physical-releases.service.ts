import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
} from '@angular/fire/firestore';
import { PhysicalRelease, PhysicalReleaseDraft } from './releases.types';

@Injectable({ providedIn: 'root' })
export class PhysicalReleasesService {
  private readonly firestore = inject(Firestore);
  private readonly collectionName = 'physicalReleases';

  async list(): Promise<PhysicalRelease[]> {
    const snapshot = await getDocs(collection(this.firestore, this.collectionName));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as PhysicalRelease);
  }

  async create(draft: PhysicalReleaseDraft): Promise<string> {
    const ref = await addDoc(collection(this.firestore, this.collectionName), this.clean(draft));
    return ref.id;
  }

  async update(id: string, draft: PhysicalReleaseDraft): Promise<void> {
    // setDoc nadpisuje cały dokument, więc wyczyszczone pola zostają usunięte
    await setDoc(doc(this.firestore, `${this.collectionName}/${id}`), this.clean(draft));
  }

  async delete(id: string): Promise<void> {
    await deleteDoc(doc(this.firestore, `${this.collectionName}/${id}`));
  }

  // Firestore nie przyjmuje `undefined`; puste pola tekstowe też pomijamy
  private clean(draft: PhysicalReleaseDraft): Record<string, string> {
    return Object.fromEntries(
      Object.entries(draft).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === 'string' && entry[1].trim().length > 0,
      ),
    );
  }
}
