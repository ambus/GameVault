import { Injectable, inject } from '@angular/core';
import { ID } from 'appwrite';
import { AppwriteService } from '../../core/appwrite/appwrite.service';
import { DATABASE_ID, listAllRows, rowData } from '../../core/appwrite/rows';
import { PhysicalRelease, PhysicalReleaseDraft } from './releases.types';

const TABLE_ID = 'physicalReleases';
const OPTIONAL_COLUMNS = ['edition', 'store', 'link', 'note', 'nintendoId'] as const;

@Injectable({ providedIn: 'root' })
export class PhysicalReleasesService {
  private readonly tables = inject(AppwriteService).tables;

  async list(): Promise<PhysicalRelease[]> {
    const rows = await listAllRows(this.tables, TABLE_ID);
    return rows.map((row) => ({ ...withoutNulls(rowData(row)), id: row.$id }) as PhysicalRelease);
  }

  async create(draft: PhysicalReleaseDraft): Promise<string> {
    const row = await this.tables.createRow({
      databaseId: DATABASE_ID,
      tableId: TABLE_ID,
      rowId: ID.unique(),
      data: toRowData(draft),
    });
    return row.$id;
  }

  async update(id: string, draft: PhysicalReleaseDraft): Promise<void> {
    await this.tables.updateRow({
      databaseId: DATABASE_ID,
      tableId: TABLE_ID,
      rowId: id,
      data: toRowData(draft),
    });
  }

  async delete(id: string): Promise<void> {
    await this.tables.deleteRow({ databaseId: DATABASE_ID, tableId: TABLE_ID, rowId: id });
  }
}

// Puste pola opcjonalne zapisujemy jako null, żeby edycja czyściła stare wartości
function toRowData(draft: PhysicalReleaseDraft): Record<string, unknown> {
  const optional = Object.fromEntries(
    OPTIONAL_COLUMNS.map((column) => [column, draft[column]?.trim() || null]),
  );
  return {
    title: draft.title,
    platform: draft.platform,
    releaseDate: draft.releaseDate,
    ...optional,
  };
}

function withoutNulls(data: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(data).filter(([, value]) => value !== null));
}
