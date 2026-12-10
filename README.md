## GameVault – Angular 21 + PWA + PrimeNG + Appwrite

## Aplikacja w 99% wygenerowana przez AI

Projekt to szkielet aplikacji GameVault:

- Angular 21 (standalone, Signals), build statyczny (SPA)
- PWA z `@angular/service-worker` i `ngsw-config.json`
- PrimeNG + @primeuix/themes (layout: top nav + sidebar + content)
- Appwrite (self-hosted, `https://api.mtap.dev`): logowanie e-mailem i hasłem, TablesDB, Storage, Realtime, Functions, Sites
- Jedno konto (`owner`), bez rejestracji; dane dostępne tylko dla tego konta
- Architektura feature-based (`features/games`, `features/shared`)
- Dynamiczne formularze generowane z JSON-schema (`fields` array)
- Podstawowe testy (unit + e2e, szkic pod Cypress)
- ESLint, Husky pre-commit, przykładowy pipeline CI (GitHub Actions)

### Uruchomienie dev

```bash
npm install
npm run start
```

Dev-server działa na `http://localhost:4200/` i korzysta z produkcyjnego projektu Appwrite (platforma `localhost` jest dodana w projekcie). Okładki z prywatnego bucketu mogą się nie wyświetlać w przeglądarkach blokujących ciasteczka innych domen (np. Safari) — na `gamevault.sites.mtap.dev` działają, bo to ta sama domena co API.

### Build produkcyjny (PWA)

```bash
npm run build
```

Artefakty trafią do `dist/GameVault/browser`. Service Worker (`ngsw-worker.js`) jest włączony w konfiguracji produkcyjnej (`serviceWorker: true`, `ngsw-config.json`).

### Testy

Unit tests (Vitest przez Angular CLI):

```bash
npm test
```

Przykładowy test: `src/app/features/games/games.store.spec.ts`.

End-to-end (przykład Cypress – wymaga ręcznej instalacji `cypress`):

```bash
# instalacja (jeśli jeszcze nie)
npm install --save-dev cypress

# uruchomienie testów (po starcie aplikacji)
npx cypress open
```

Przykładowy scenariusz: `cypress/e2e/games.cy.ts` (dodawanie i wyszukiwanie gry).

### Lint / formatowanie / pre-commit

- Konfiguracja ESLint: `.eslintrc.cjs`
- Skrypt:

```bash
npm run lint
```

- Husky pre-commit (`.husky/pre-commit`) uruchamia:
  - `npm run lint`
  - `npm test`
  - `npm run build`

> Aby włączyć Husky:
>
> ```bash
> npx husky install
> ```

### CI/CD (GitHub Actions)

Plik `.github/workflows/ci.yml`:

- **build-test** (każdy push i PR): `npm ci`, `npm run lint`, `npm test -- --watch=false`, `npm run build`, Lighthouse PWA audit (`lhci autorun`).
- **deploy** (push do `main`, po udanym build-test): konfiguruje Appwrite CLI kluczem z sekretu `APPWRITE_DEPLOY_KEY`, wdraża funkcje (tylko gdy zmienił się kod w `appwrite/functions`) i stronę (`npm run deploy` — czeka, aż wdrożenie będzie aktywne).

Sekret `APPWRITE_DEPLOY_KEY` to klucz API projektu `gamevault` (konsola Appwrite → Overview → API keys) z zakresami `sites.read`, `sites.write`, `functions.read`, `functions.write`, `rules.read`. Schemat bazy i ustawienia (`npm run appwrite:schema`) wypycha się ręcznie.

## Appwrite

Projekt `gamevault` w organizacji „MTap & Klik”. Konfiguracja projektu jest w repo: `appwrite/appwrite.config.json` (ustawienia logowania, baza `main`, tabele, bucket `covers`, funkcje). CLI (`appwrite-cli` w devDependencies) korzysta z sesji zalogowanej przez `npx appwrite login --endpoint https://api.mtap.dev/v1`; polecenia uruchamiaj z katalogu `appwrite/` albo przez skrypty npm.

| Skrypt | Co robi |
|---|---|
| `npm run deploy` | build aplikacji i nowe wdrożenie strony `gamevault-web` (adres: `https://gamevault.sites.mtap.dev`); czeka, aż będzie aktywne |
| `npm run appwrite:schema` | wypycha ustawienia, tabele i bucket z `appwrite.config.json` |
| `npm run appwrite:functions` | buduje i wdraża funkcje synchronizujące premiery |

### Dane

- `games`, `wishlist` — okładka jako plik w buckecie `covers` (`coverFileId`) albo zewnętrzny adres (`coverUrl`). Aplikacja wyświetla miniatury 480 px (webp) generowane przez Appwrite.
- Daty (`purchaseDate` itd.) to tekst `YYYY-MM-DD`, nie typ datetime — datetime w Appwrite zapisuje czas w UTC i przesuwałby daty o dzień.
- `watchedReleases` — `watchKey` z unikalnym indeksem; `physicalReleases` — wydania pudełkowe dodane ręcznie.
- `releaseFeeds` — wiersze `nintendo` i `stores` zapisywane przez funkcje; aplikacja tylko je czyta.
- Uprawnienia tabel i bucketu: tylko `user:owner`. Limit użytkowników projektu = 1, więc rejestracja jest zablokowana.

### Funkcje (`appwrite/functions/sync-releases`)

- `sync-nintendo-releases` — co 6 godzin pobiera premiery Nintendo Europe do `releaseFeeds/nintendo`.
- `sync-store-releases` — codziennie o 04:00 UTC (05:00 zimą, 06:00 latem) pobiera kalendarze Perfect Blue i Ultima do `releaseFeeds/stores`; przy błędzie sklepu zostają jego poprzednie pozycje.

Ręczne uruchomienie: `cd appwrite && npx appwrite functions create-execution --function-id sync-nintendo-releases --async`.

### Konto

Jedyne konto ma ID `owner`. E-mail i hasło zmienia się w konsoli Appwrite (projekt GameVault → Auth → Users → owner).

### Migracja z Firebase

`scripts/migrate-to-appwrite.mjs` przeniósł dane z Firestore (projekt `game-vault-66ad9`). Opis i uruchomienie: `scripts/README.md`.
