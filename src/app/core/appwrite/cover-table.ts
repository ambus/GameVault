import { ID, Models, Query } from 'appwrite';
import { AppwriteService } from './appwrite.service';
import { CoversService } from './covers.service';
import { DATABASE_ID, TableId, listAllRows, pickColumns, rowData } from './rows';

/** Rekord z okładką: `coverImage` to adres do wyświetlenia albo nowy obraz z formularza. */
export interface CoverRecord {
  id: string;
  coverImage?: string | null;
  coverFileId?: string | null;
  coverUrl?: string | null;
}

/** Odczyt i zapis wierszy tabeli z okładką w buckecie. */
export class CoverTable<T extends CoverRecord> {
  constructor(
    private readonly appwrite: AppwriteService,
    private readonly covers: CoversService,
    private readonly tableId: TableId,
    /** Kolumny tabeli poza `coverFileId` i `coverUrl` */
    private readonly columns: readonly string[],
  ) {}

  async listAll(queries: string[] = []): Promise<T[]> {
    const rows = await listAllRows(this.appwrite.tables, this.tableId, queries);
    return rows.map((row) => this.toModel(row));
  }

  async create(data: Omit<T, 'id'>): Promise<string> {
    const cover = await this.covers.toColumns(data.coverImage);
    const row = await this.appwrite.tables.createRow({
      databaseId: DATABASE_ID,
      tableId: this.tableId,
      rowId: ID.unique(),
      data: { ...pickColumns(data, this.columns), ...cover },
    });
    return row.$id;
  }

  async update(id: string, data: Partial<Omit<T, 'id'>>): Promise<void> {
    const changes = pickColumns(data, this.columns);
    let previousFileId: string | null = null;
    if (data.coverImage !== undefined) {
      previousFileId = await this.getCoverFileId(id);
      Object.assign(changes, await this.covers.toColumns(data.coverImage));
    }

    await this.appwrite.tables.updateRow({
      databaseId: DATABASE_ID,
      tableId: this.tableId,
      rowId: id,
      data: changes,
    });
    if (previousFileId !== null && previousFileId !== changes['coverFileId']) {
      await this.covers.release(previousFileId);
    }
  }

  async delete(id: string): Promise<void> {
    const fileId = await this.getCoverFileId(id);
    await this.appwrite.tables.deleteRow({ databaseId: DATABASE_ID, tableId: this.tableId, rowId: id });
    await this.covers.release(fileId);
  }

  private toModel(row: Models.DefaultRow): T {
    const data = rowData(row);
    return { ...data, id: row.$id, coverImage: this.covers.displayUrl(data) } as T;
  }

  private async getCoverFileId(id: string): Promise<string | null> {
    const row = await this.appwrite.tables.getRow({
      databaseId: DATABASE_ID,
      tableId: this.tableId,
      rowId: id,
      queries: [Query.select(['coverFileId'])],
    });
    return (row['coverFileId'] as string | null | undefined) ?? null;
  }
}
