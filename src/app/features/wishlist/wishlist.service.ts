import { Injectable, inject } from '@angular/core';
import { Query } from 'appwrite';
import { Observable, defer } from 'rxjs';
import { AppwriteService } from '../../core/appwrite/appwrite.service';
import { CoverTable } from '../../core/appwrite/cover-table';
import { CoversService } from '../../core/appwrite/covers.service';
import { WishlistItem } from './wishlist.types';

const WISHLIST_COLUMNS = [
  'name',
  'platform',
  'distributionForm',
  'link',
  'releaseDate',
  'comment',
  'awaitingPort',
] as const;

@Injectable({ providedIn: 'root' })
export class WishlistService {
  private readonly table = new CoverTable<WishlistItem>(
    inject(AppwriteService),
    inject(CoversService),
    'wishlist',
    WISHLIST_COLUMNS,
  );

  list(): Promise<WishlistItem[]> {
    return this.table.listAll([Query.orderAsc('name')]);
  }

  create(item: Omit<WishlistItem, 'id'>): Observable<string> {
    return defer(() => this.table.create(item));
  }

  update(id: string, item: Partial<Omit<WishlistItem, 'id'>>): Observable<void> {
    return defer(() => this.table.update(id, item));
  }

  delete(id: string): Observable<void> {
    return defer(() => this.table.delete(id));
  }
}
