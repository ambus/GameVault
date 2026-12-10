#!/usr/bin/env node
/**
 * Jednorazowa migracja danych GameVault z Firestore do Appwrite.
 *
 *   node scripts/migrate-to-appwrite.mjs            # próba: raport, nic nie zapisuje
 *   node scripts/migrate-to-appwrite.mjs --apply    # zapis (wymaga APPWRITE_KEY)
 *
 * - Odczyt Firestore: poświadczenia gcloud (Application Default Credentials).
 * - Zapis Appwrite: klucz z zakresami rows.read, rows.write, files.read, files.write
 *   tylko w zmiennej APPWRITE_KEY (skrypt go nie wypisuje).
 * - Można uruchamiać wielokrotnie: wiersze przez upsert z ID z Firestore,
 *   pliki okładek ze stałym ID (`games-<id>`, `wishlist-<id>`) wgrywane tylko raz.
 * - Kolumny i ich typy pochodzą z appwrite/appwrite.config.json.
 * - Przed zapisem eksport Firestore trafia do scripts/backups/ (poza gitem).
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import admin from 'firebase-admin';
import { Client, Query, Storage, TablesDB } from 'node-appwrite';
import { InputFile } from 'node-appwrite/file';

const FIREBASE_PROJECT_ID = 'game-vault-66ad9';
const DATABASE_ID = 'main';
const COVERS_BUCKET_ID = 'covers';
const ROW_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/;
const IMAGE_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  // Bez AVIF: serwer nie robi z niego miniatur. 8 takich okładek przekonwertowano na JPEG
  // (pliki `<tabela>-<id>-jpg`); przy ponownym uruchomieniu trzeba je pominąć lub przekonwertować.
};

const APPLY = process.argv.includes('--apply');
const config = JSON.parse(
  readFileSync(fileURLToPath(new URL('../appwrite/appwrite.config.json', import.meta.url)), 'utf8'),
);

const report = { warnings: [], errors: [], written: {}, files: { uploaded: 0, existing: 0 } };
const warn = (message) => report.warnings.push(message);
const fail = (message) => report.errors.push(message);

// ---------- Firestore ----------

admin.initializeApp({
  credential: admin.credential.applicationDefault(),
  projectId: FIREBASE_PROJECT_ID,
});
const firestore = admin.firestore();

async function readCollection(name) {
  const snapshot = await firestore.collection(name).get();
  return snapshot.docs.map((doc) => ({ id: doc.id, data: doc.data() }));
}

// ---------- Konwersja wartości ----------

function columnsOf(tableId) {
  const table = config.tables.find((candidate) => candidate.$id === tableId);
  if (!table) throw new Error(`Brak tabeli ${tableId} w appwrite.config.json`);
  return new Map(table.columns.map((column) => [column.key, column]));
}

function toDateString(value) {
  // Firestore Timestamp → data kalendarzowa w Polsce
  return value.toDate().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' });
}

function convertValue(value, column, where) {
  if (value === null || value === undefined) return null;

  if (column.array) {
    const list = Array.isArray(value) ? value : String(value).split(',');
    return list.map((item) => String(item).trim()).filter(Boolean);
  }

  switch (column.type) {
    case 'boolean':
      return Boolean(value);
    case 'double':
    case 'integer': {
      const number = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
      if (Number.isNaN(number)) {
        warn(`${where}: „${value}” nie jest liczbą — pomijam`);
        return null;
      }
      return number;
    }
    default: {
      let text = value;
      if (typeof value?.toDate === 'function') {
        text = toDateString(value);
        warn(`${where}: Timestamp zamieniony na ${text}`);
      } else if (typeof value !== 'string') {
        text = String(value);
      }
      if (column.format === 'enum' && !column.elements.includes(text)) {
        warn(`${where}: wartość „${text}” spoza listy ${column.elements.join('/')} — pomijam`);
        return null;
      }
      if (column.size && text.length > column.size) {
        fail(`${where}: tekst dłuższy niż ${column.size} znaków (${text.length})`);
      }
      return text;
    }
  }
}

function convertRow(tableId, docId, data, skipKeys = []) {
  const columns = columnsOf(tableId);
  const row = {};
  for (const [key, value] of Object.entries(data)) {
    if (skipKeys.includes(key)) continue;
    const column = columns.get(key);
    if (!column) {
      warn(`${tableId}/${docId}: pole „${key}” nie ma kolumny — pomijam`);
      continue;
    }
    row[key] = convertValue(value, column, `${tableId}/${docId}.${key}`);
  }
  return row;
}

/** Okładka: base64 → plik w buckecie, adres http → coverUrl. */
function parseCover(value, where) {
  if (!value || typeof value !== 'string') return null;
  const text = value.trim();
  if (/^(https?:)?\/\//.test(text)) return { kind: 'url', url: text };

  let mimeType;
  let base64;
  const dataUrl = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/is.exec(text);
  if (dataUrl) {
    [, mimeType, base64] = dataUrl;
  } else if (text.startsWith('/9j/')) {
    [mimeType, base64] = ['image/jpeg', text];
  } else if (text.startsWith('iVBORw0KGgo')) {
    [mimeType, base64] = ['image/png', text];
  } else {
    warn(`${where}: nierozpoznana okładka — pomijam`);
    return null;
  }

  const extension = IMAGE_EXTENSIONS[mimeType.toLowerCase()];
  if (!extension) {
    fail(`${where}: format okładki ${mimeType} nie daje miniatur — przekonwertuj go na JPEG`);
    return null;
  }
  return { kind: 'file', buffer: Buffer.from(base64, 'base64'), extension };
}

// ---------- Appwrite ----------

function createAppwrite() {
  const apiKey = process.env.APPWRITE_KEY;
  if (!apiKey) {
    throw new Error('Brak klucza w zmiennej APPWRITE_KEY');
  }
  const client = new Client()
    .setEndpoint(config.endpoint)
    .setProject(config.projectId)
    .setKey(apiKey);
  return { tables: new TablesDB(client), storage: new Storage(client) };
}

async function ensureCoverFile(appwrite, fileId, cover) {
  try {
    await appwrite.storage.getFile({ bucketId: COVERS_BUCKET_ID, fileId });
    report.files.existing++;
    return;
  } catch (error) {
    if (error.code !== 404) throw error;
  }
  await appwrite.storage.createFile({
    bucketId: COVERS_BUCKET_ID,
    fileId,
    file: InputFile.fromBuffer(cover.buffer, `${fileId}.${cover.extension}`),
  });
  report.files.uploaded++;
}

// ---------- Plan migracji ----------

function planCoveredTable(tableId, docs) {
  return docs.map(({ id, data }) => {
    if (!ROW_ID_PATTERN.test(id)) fail(`${tableId}/${id}: ID nie pasuje do reguł Appwrite`);
    const row = convertRow(tableId, id, data, ['coverImage', 'id']);
    const cover = parseCover(data.coverImage, `${tableId}/${id}.coverImage`);
    const coverFileId = `${tableId}-${id}`;
    row.coverFileId = cover?.kind === 'file' ? coverFileId : null;
    row.coverUrl = cover?.kind === 'url' ? cover.url : null;
    return { tableId, rowId: id, row, cover: cover?.kind === 'file' ? { fileId: coverFileId, ...cover } : null };
  });
}

function planWatched(docs) {
  // ID dokumentu to watchKey; bywa za długi na ID wiersza, więc ID = skrót klucza
  return docs.map(({ id, data }) => ({
    tableId: 'watchedReleases',
    rowId: `wr-${createHash('sha1').update(id).digest('hex').slice(0, 32)}`,
    row: convertRow('watchedReleases', id, { ...data, watchKey: id }),
    cover: null,
  }));
}

function planPhysical(docs) {
  return docs.map(({ id, data }) => ({
    tableId: 'physicalReleases',
    rowId: id,
    row: convertRow('physicalReleases', id, data),
    cover: null,
  }));
}

function planStoreFeed(docs) {
  const latest = docs.find((doc) => doc.id === 'latest');
  if (!latest) return [];
  return [
    {
      tableId: 'releaseFeeds',
      rowId: 'stores',
      row: {
        fetchedAt: String(latest.data.fetchedAt ?? ''),
        items: JSON.stringify(latest.data.items ?? []),
        sources: latest.data.sources ? JSON.stringify(latest.data.sources) : null,
      },
      cover: null,
    },
  ];
}

// ---------- Uruchomienie ----------

const source = {
  games: await readCollection('games'),
  wishlist: await readCollection('wishlist'),
  watchedReleases: await readCollection('watchedReleases'),
  physicalReleases: await readCollection('physicalReleases'),
  storeReleases: await readCollection('storeReleases'),
};

const plan = [
  ...planCoveredTable('games', source.games),
  ...planCoveredTable('wishlist', source.wishlist),
  ...planWatched(source.watchedReleases),
  ...planPhysical(source.physicalReleases),
  ...planStoreFeed(source.storeReleases),
];

console.log(`Tryb: ${APPLY ? 'ZAPIS' : 'próba (bez zapisu)'}`);
for (const [name, docs] of Object.entries(source)) {
  console.log(`Firestore ${name}: ${docs.length}`);
}
const covers = plan.filter((item) => item.cover);
const coverBytes = covers.reduce((sum, item) => sum + item.cover.buffer.length, 0);
console.log(`Okładki do bucketu: ${covers.length} (${Math.round(coverBytes / 1024)} KB)`);
console.log(`Okładki jako adres URL: ${plan.filter((item) => item.row.coverUrl).length}`);

if (report.errors.length) {
  console.log(`\nBłędy (${report.errors.length}) — nic nie zapisuję:`);
  report.errors.forEach((message) => console.log(`  ✗ ${message}`));
  process.exit(1);
}

if (APPLY) {
  const exportDir = fileURLToPath(new URL('./backups/', import.meta.url));
  mkdirSync(exportDir, { recursive: true });
  const exportFile = `${exportDir}firestore-export-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  writeFileSync(exportFile, JSON.stringify(source));
  console.log(`Eksport Firestore: ${exportFile}`);

  const appwrite = createAppwrite();
  for (const item of plan) {
    try {
      if (item.cover) {
        await ensureCoverFile(appwrite, item.cover.fileId, item.cover);
      }
      await appwrite.tables.upsertRow({
        databaseId: DATABASE_ID,
        tableId: item.tableId,
        rowId: item.rowId,
        data: item.row,
      });
      report.written[item.tableId] = (report.written[item.tableId] ?? 0) + 1;
    } catch (error) {
      fail(`${item.tableId}/${item.rowId}: ${error.message}`);
    }
  }

  console.log('\nZapisane wiersze:', report.written);
  console.log('Pliki okładek:', report.files);
  console.log('\nWeryfikacja (wiersze w Appwrite):');
  for (const tableId of ['games', 'wishlist', 'watchedReleases', 'physicalReleases', 'releaseFeeds']) {
    const { total } = await appwrite.tables.listRows({
      databaseId: DATABASE_ID,
      tableId,
      queries: [Query.limit(1)],
    });
    console.log(`  ${tableId}: ${total}`);
  }
}

if (report.warnings.length) {
  console.log(`\nOstrzeżenia (${report.warnings.length}):`);
  report.warnings.forEach((message) => console.log(`  ! ${message}`));
}
if (report.errors.length) {
  console.log(`\nBłędy zapisu (${report.errors.length}):`);
  report.errors.forEach((message) => console.log(`  ✗ ${message}`));
  process.exit(1);
}
