#!/usr/bin/env node
/**
 * Wdraża zbudowaną aplikację (dist/GameVault/browser) na stronę Appwrite `gamevault-web`
 * i czeka, aż wdrożenie będzie gotowe i aktywne. Uruchamiaj po `ng build` (robi to `npm run deploy`).
 *
 * Projekt i endpoint CLI bierze z appwrite/appwrite.config.json, a dostęp z sesji
 * (`npx appwrite login`) albo z klucza ustawionego przez `npx appwrite client --key` (CI).
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const SITE_ID = 'gamevault-web';
const SITE_URL = 'https://gamevault.sites.mtap.dev';
const APPWRITE_DIR = fileURLToPath(new URL('../appwrite/', import.meta.url));
const BUILD_DIR = fileURLToPath(new URL('../dist/GameVault/browser', import.meta.url));
const CLI = fileURLToPath(new URL('../node_modules/.bin/appwrite', import.meta.url));
const TIMEOUT_MS = 5 * 60_000;
const POLL_MS = 3_000;
const FINAL_STATUSES = new Set(['ready', 'failed', 'canceled']);

function cli(args) {
  const output = execFileSync(CLI, [...args, '--raw'], {
    cwd: APPWRITE_DIR,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return JSON.parse(output);
}

if (!existsSync(`${BUILD_DIR}/index.html`)) {
  console.error(`Brak builda w ${BUILD_DIR} — uruchom najpierw \`ng build\`.`);
  process.exit(1);
}

const deployment = cli([
  'sites',
  'create-deployment',
  '--site-id',
  SITE_ID,
  '--code',
  BUILD_DIR,
  '--activate',
]);
console.log(`Wdrożenie ${deployment.$id} wysłane, czekam na gotowość…`);

const deadline = Date.now() + TIMEOUT_MS;
let status = deployment.status;
while (!FINAL_STATUSES.has(status)) {
  if (Date.now() > deadline) {
    console.error(`Wdrożenie ${deployment.$id} nie skończyło się w ${TIMEOUT_MS / 60_000} min (status: ${status}).`);
    process.exit(1);
  }
  await sleep(POLL_MS);
  status = cli(['sites', 'get-deployment', '--site-id', SITE_ID, '--deployment-id', deployment.$id]).status;
}

if (status !== 'ready') {
  console.error(`Wdrożenie ${deployment.$id} zakończone statusem: ${status}.`);
  process.exit(1);
}

// `--activate` przełącza stronę po zbudowaniu — sprawdzamy, że naprawdę używa nowego wdrożenia
for (let attempt = 0; attempt < 10; attempt++) {
  const site = cli(['sites', 'get', '--site-id', SITE_ID]);
  if (site.deploymentId === deployment.$id) {
    console.log(`Gotowe: ${SITE_URL} (wdrożenie ${deployment.$id}).`);
    process.exit(0);
  }
  await sleep(POLL_MS);
}
console.error(`Wdrożenie ${deployment.$id} jest gotowe, ale strona go nie używa.`);
process.exit(1);
