import { Client, TablesDB } from 'node-appwrite';

/** Kontekst wywołania funkcji Appwrite (tylko używane pola). */
export interface FunctionContext {
  req: { headers: Record<string, string | undefined>; bodyText?: string };
  res: { json: (body: unknown, status?: number) => unknown };
  log: (message: string) => void;
  error: (message: string) => void;
}

export type ReleaseFeedId = 'nintendo' | 'stores' | 'ports' | 'gameInfo';

export interface ReleaseFeed<Item, Sources = unknown> {
  fetchedAt: string;
  items: Item[];
  sources?: Sources;
}

export const DATABASE_ID = 'main';
const TABLE_ID = 'releaseFeeds';

/** TablesDB z kluczem wykonania funkcji (`x-appwrite-key`, zakresy z `scopes`). */
export function createTables(context: FunctionContext): TablesDB {
  const apiKey = context.req.headers['x-appwrite-key'];
  const endpoint = process.env['APPWRITE_FUNCTION_API_ENDPOINT'];
  const projectId = process.env['APPWRITE_FUNCTION_PROJECT_ID'];
  if (!apiKey || !endpoint || !projectId) {
    throw new Error('Brak klucza, adresu API lub ID projektu w środowisku funkcji');
  }
  return new TablesDB(new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey));
}

export async function readFeed<Item, Sources>(
  tables: TablesDB,
  feedId: ReleaseFeedId,
): Promise<ReleaseFeed<Item, Sources> | null> {
  try {
    const row = await tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE_ID, rowId: feedId });
    return {
      fetchedAt: String(row['fetchedAt'] ?? ''),
      items: JSON.parse(String(row['items'] ?? '[]')) as Item[],
      sources: row['sources'] ? (JSON.parse(String(row['sources'])) as Sources) : undefined,
    };
  } catch (error) {
    if ((error as { code?: number }).code === 404) {
      return null;
    }
    throw error;
  }
}

export async function saveFeed(
  tables: TablesDB,
  feedId: ReleaseFeedId,
  feed: ReleaseFeed<unknown>,
): Promise<void> {
  await tables.upsertRow({
    databaseId: DATABASE_ID,
    tableId: TABLE_ID,
    rowId: feedId,
    data: {
      fetchedAt: feed.fetchedAt,
      items: JSON.stringify(feed.items),
      sources: feed.sources === undefined ? null : JSON.stringify(feed.sources),
    },
  });
}
