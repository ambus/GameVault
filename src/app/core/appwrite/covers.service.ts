import { Injectable, inject } from '@angular/core';
import { ID, ImageFormat, Query } from 'appwrite';
import { environment } from '../../../environments/environment';
import { resolveImageUrl } from '../utils/image.utils';
import { AppwriteService } from './appwrite.service';
import { DATABASE_ID, TableId, isAppwriteError } from './rows';

const BUCKET_ID = environment.appwrite.coversBucketId;
const FILE_URL_PREFIX = `${environment.appwrite.endpoint}/storage/buckets/${BUCKET_ID}/files/`;
/** Tabele, których wiersze mogą wskazywać plik okładki (wspólny po przeniesieniu z listy życzeń). */
const TABLES_WITH_COVERS: readonly TableId[] = ['games', 'wishlist'];
/** Karta ma 200 px wysokości — 480 px szerokości wystarcza na ekrany o dużej gęstości. */
const PREVIEW_WIDTH_PX = 480;

export interface CoverColumns {
  coverFileId: string | null;
  coverUrl: string | null;
}

/** Okładki w buckecie Appwrite; w wierszu tylko ID pliku albo zewnętrzny adres. */
@Injectable({ providedIn: 'root' })
export class CoversService {
  private readonly appwrite = inject(AppwriteService);

  displayUrl(columns: Partial<CoverColumns>): string | null {
    if (columns.coverFileId) {
      return this.appwrite.storage.getFilePreview({
        bucketId: BUCKET_ID,
        fileId: columns.coverFileId,
        width: PREVIEW_WIDTH_PX,
        quality: 80,
        output: ImageFormat.Webp,
      });
    }
    return columns.coverUrl || null;
  }

  /**
   * Zamienia wartość pola okładki z formularza na kolumny wiersza.
   * Nowy obraz (data URL) trafia do bucketu, a adres pliku z bucketu wskazuje ten sam plik.
   */
  async toColumns(value: unknown): Promise<CoverColumns> {
    const text = typeof value === 'string' ? value.trim() : '';
    if (text.startsWith(FILE_URL_PREFIX)) {
      const fileId = text.slice(FILE_URL_PREFIX.length).split(/[/?]/)[0];
      return { coverFileId: fileId, coverUrl: null };
    }
    if (/^(https?:)?\/\//.test(text)) {
      return { coverFileId: null, coverUrl: text };
    }

    const dataUrl = resolveImageUrl(text);
    if (!dataUrl.startsWith('data:image')) {
      return { coverFileId: null, coverUrl: null };
    }
    const file = await this.appwrite.storage.createFile({
      bucketId: BUCKET_ID,
      fileId: ID.unique(),
      file: dataUrlToFile(dataUrl),
    });
    return { coverFileId: file.$id, coverUrl: null };
  }

  /** Usuwa plik okładki, gdy żaden wiersz już go nie wskazuje. */
  async release(fileId: string | null | undefined): Promise<void> {
    if (!fileId) {
      return;
    }
    for (const tableId of TABLES_WITH_COVERS) {
      const { rows } = await this.appwrite.tables.listRows({
        databaseId: DATABASE_ID,
        tableId,
        queries: [Query.equal('coverFileId', fileId), Query.select(['$id']), Query.limit(1)],
        total: false,
      });
      if (rows.length) {
        return;
      }
    }

    try {
      await this.appwrite.storage.deleteFile({ bucketId: BUCKET_ID, fileId });
    } catch (error) {
      if (!isAppwriteError(error, 404)) {
        throw error;
      }
    }
  }
}

function dataUrlToFile(dataUrl: string): File {
  const [header, base64 = ''] = dataUrl.split(',');
  const mimeType = /^data:([^;]+)/.exec(header)?.[1] ?? 'image/jpeg';
  const extension = (mimeType.split('/')[1] ?? 'jpg').replace('jpeg', 'jpg');
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  return new File([bytes], `cover.${extension}`, { type: mimeType });
}
