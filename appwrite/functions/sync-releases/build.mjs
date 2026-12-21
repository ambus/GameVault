// Build funkcji synchronizujących premiery: każda to jeden samowystarczalny plik
// `dist/<funkcja>/main.cjs` (z `node-appwrite` w środku), więc wdrażana paczka
// nie potrzebuje `node_modules`.
import { rm } from 'node:fs/promises';
import { build } from 'esbuild';

const root = new URL('./', import.meta.url);
await rm(new URL('dist', root), { recursive: true, force: true });

const entries = {
  'sync-nintendo-releases': 'src/nintendo.ts',
  'sync-store-releases': 'src/stores.ts',
  'check-switch-ports': 'src/ports.ts',
  'sync-game-info': 'src/game-info.ts',
};

await Promise.all(
  Object.entries(entries).map(([functionId, entryPoint]) =>
    build({
      absWorkingDir: new URL('.', root).pathname,
      entryPoints: [entryPoint],
      outfile: `dist/${functionId}/main.cjs`,
      bundle: true,
      platform: 'node',
      target: 'node24',
      format: 'cjs',
      legalComments: 'eof',
      logLevel: 'info',
    }),
  ),
);
