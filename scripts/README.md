# Skrypty

## migrate-to-appwrite.mjs

Jednorazowa migracja danych z Firestore (projekt `game-vault-66ad9`) do Appwrite (projekt `gamevault`).

- Odczyt Firestore: poświadczenia gcloud (`gcloud auth application-default login`).
- Zapis Appwrite: klucz z zakresami `rows.read`, `rows.write`, `files.read`, `files.write` w zmiennej `APPWRITE_KEY`.
- Bez `--apply` tylko raportuje, co i ile zostałoby przeniesione (oraz błędy i pominięte pola).
- Można uruchamiać wielokrotnie: wiersze przez upsert z ID z Firestore, pliki okładek ze stałym ID (`games-<id>`, `wishlist-<id>`). Uwaga: ponowne uruchomienie nadpisze zmiany zrobione już w Appwrite w tych samych wierszach.
- Przed zapisem eksport Firestore trafia do `scripts/backups/` (poza gitem).

```bash
# próba
node scripts/migrate-to-appwrite.mjs

# zapis, z kluczem efemerycznym ważnym 30 minut (klucz nie trafia na ekran ani do historii)
export APPWRITE_KEY=$(cd appwrite && npx appwrite organization create-ephemeral-project-key \
  --organization-id 6b05710f002a86e6dab7 --project-id gamevault --duration 1800 \
  --scopes rows.read --scopes rows.write --scopes files.read --scopes files.write \
  --show-secrets --raw | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).secret))')
node scripts/migrate-to-appwrite.mjs --apply
unset APPWRITE_KEY
```
