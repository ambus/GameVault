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
  - `npm test -- --watch=false`
  - `npm run build`

> Aby włączyć Husky:
>
> ```bash
> npx husky
> ```

### CI (GitHub Actions)

Plik `.github/workflows/ci.yml` przy każdym pushu i PR uruchamia `npm ci`, `npm run lint`, `npm test -- --watch=false`, `npm run test:functions`, `npm run build` i Lighthouse PWA audit (`lhci autorun`). Nie wdraża — wdrożenie robi Appwrite (poniżej).

## Appwrite

Projekt `gamevault` w organizacji „MTap & Klik”. Konfiguracja projektu jest w repo: `appwrite/appwrite.config.json` (ustawienia logowania, baza `main`, tabele, bucket `covers`, funkcje). CLI (`appwrite-cli` w devDependencies) korzysta z sesji zalogowanej przez `npx appwrite login --endpoint https://api.mtap.dev/v1`; polecenia uruchamiaj z katalogu `appwrite/` albo przez skrypty npm.

| Skrypt | Co robi |
|---|---|
| `npm run deploy` | ręczne wdrożenie strony `gamevault-web` z bieżącego kodu (Appwrite sam robi `npm ci` i `npm run build`) |
| `npm run appwrite:schema` | wypycha ustawienia, tabele i bucket z `appwrite.config.json` |
| `npm run appwrite:functions` | buduje i wdraża wszystkie funkcje |

### Wdrożenie strony

Tak jak PRYL i Fundacja: strona `gamevault-web` jest podpięta do repozytorium GitHub przez integrację Git w Appwrite, więc każdy push na `main` buduje się na serwerze (`npm ci`, `npm run build`, wynik `dist/GameVault/browser`) i wdraża sam. Adres: `https://gamevault.sites.mtap.dev`. Ustawienia builda są w `appwrite.config.json` (`sites`), a `.npmrc` (`legacy-peer-deps`) pozwala na zwykłe `npm ci`. Funkcje i schemat wdraża się ręcznie skryptami powyżej.

### Dane

- `games`, `wishlist` — okładka jako plik w buckecie `covers` (`coverFileId`) albo zewnętrzny adres (`coverUrl`). Aplikacja wyświetla miniatury 480 px (webp) generowane przez Appwrite.
- `games.platforms` — wszystkie platformy, na których jest gra. Starsza kolumna `platform` zostaje dla gier niezapisywanych od wprowadzenia listy: aplikacja i funkcja czytają ją tylko wtedy, gdy lista jest pusta.
- `games.platformPrices` — ceny zakupu na poszczególnych platformach jako JSON (`{"PC": 129.99}`), a `purchasePrice` to ich suma. Tak samo `games.platformPurchaseDates` przechowuje daty zakupu (`{"PC": "2026-01-31"}`), a `purchaseDate` to data pierwszego zakupu (w grze pożyczonej od kogoś: data pożyczenia). Wydatki liczą się osobno dla każdej platformy, w miesiącu jej zakupu. Gra bez rozbicia ma cenę i datę przypisane do swojej pierwotnej platformy.
- Daty (`purchaseDate` itd.) to tekst `YYYY-MM-DD`, nie typ datetime — datetime w Appwrite zapisuje czas w UTC i przesuwałby daty o dzień.
- `watchedReleases` — `watchKey` z unikalnym indeksem; `physicalReleases` — wydania pudełkowe dodane ręcznie.
- `wishlist.awaitingPort` — gra z zakładki „Czekam na port”: wydana np. na PC, czeka na wersję na Switcha; po przeniesieniu na listę życzeń dostaje `false`.
- `releaseFeeds` — wiersze `nintendo`, `stores`, `ports` i `gameInfo` zapisywane przez funkcje; aplikacja tylko je czyta.
- Uprawnienia tabel i bucketu: tylko `user:owner`. Limit użytkowników projektu = 1, więc rejestracja jest zablokowana.

### Funkcje (`appwrite/functions/sync-releases`)

- `sync-nintendo-releases` — co 6 godzin pobiera premiery Nintendo Europe do `releaseFeeds/nintendo`.
- `sync-store-releases` — codziennie o 04:00 UTC (05:00 zimą, 06:00 latem) pobiera kalendarze Perfect Blue i Ultima do `releaseFeeds/stores`; przy błędzie sklepu zostają jego poprzednie pozycje.
- `check-switch-ports` — codziennie o 05:00 UTC (06:00 zimą, 07:00 latem) szuka w wyszukiwarce Nintendo Europe gier z zakładki „Czekam na port” (także wydanych już na Switcha) i zapisuje wyniki w `releaseFeeds/ports`. Za port uznaje ten sam tytuł albo tytuł z dopiskiem wydania („Ultimate Edition”, „Director's Cut”), nie kontynuacje. Może ją wywołać też konto `owner`: aplikacja robi to po dodaniu gry i przyciskiem „Sprawdź teraz”. Testy dopasowania tytułów: `npm run test:functions`.
- `sync-game-info` — codziennie o 03:00 UTC (04:00 zimą, 05:00 latem) pobiera z IGDB oceny recenzentów i graczy oraz czas przejścia gier z `games` i `wishlist` do `releaseFeeds/gameInfo`. Wymaga zmiennych projektu `IGDB_CLIENT_ID` i `IGDB_CLIENT_SECRET` (aplikacja typu „Confidential” z https://dev.twitch.tv/console). Dopasowuje tylko pewne tytuły; pozostałe wskazuje się w podglądzie gry („Wskaż grę”). Aplikacja wywołuje ją też po dodaniu gry i po zmianie nazwy.

Ręczne uruchomienie: `cd appwrite && npx appwrite functions create-execution --function-id sync-nintendo-releases --async`.

### Konto

Jedyne konto ma ID `owner`. E-mail i hasło zmienia się w konsoli Appwrite (projekt GameVault → Auth → Users → owner).

### Migracja z Firebase

Dane przeniesiono z Firestore (projekt `game-vault-66ad9`) 10 grudnia 2026. Skrypt migracji (`scripts/migrate-to-appwrite.mjs`) został usunięty po przełączeniu; jest w historii gita, w commicie `2ac152d`.
