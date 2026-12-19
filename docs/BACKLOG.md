# Backlog – éjszakai fejlesztés

Ezt a listát az éjszakai felhős fejlesztő agent olvassa. Mindig a legfelső nyitott (`- [ ]`) tételt veszi elő, amely nincs `[BLOKKOLT]` jelöléssel. A sorrendet és a tételeket Attila bármikor átírhatja.

Jelölések:
- `[JÓVÁHAGYÁS]` – a PR nem mergelődik automatikusan, Attila hagyja jóvá (migráció, fizetés, jogosultság, törlés, éles környezeti változó).
- `[BLOKKOLT: ok]` – külső feltételre vár, az agent kihagyja.
- Kész tételnél az agent `- [x]`-re állítja, és mögé írja a PR számát és a dátumot.

## Nyitott

Ez a projekt karbantartási sávon van: hibajavítás és csiszolás, új funkció csak Attila kérésére.

- [x] Az `agent/hiba-es-ures-allapotok` ág állapotának tisztázása: ha a hiba- és üres állapotok javítása nincs a `main`-ben, fejezd be és hozd be. – Kész (#5, 2026-12-18), nem kellett kódváltozás: az ág (`agent/hiba-es-ures-allapotok-0cbd2a`) a #1 PR-ral 2026-11-08-án teljesen bekerült a `main`-be, minden elfogadási feltétel teljesült (ellenőrizve: 2026-12-18).
- [x] Függőségek biztonsági frissítése (`pnpm audit`): csak patch- és minor-verziók, zöld tesztekkel. – Kész (#6, 2026-12-19): 254 → 31 sérülékenység. A maradék major-frissítést igényel (pl. `vitest` 3+), az `xlsx`-hez nincs javítás, a `better-auth` külön tétel. A `better-auth` alatti `jose` és `zod` is frissült (minoron belül), ezért a PR Attila jóváhagyásával mergelhető.
- [x] A `DEPLOY.md` és a `LOCAL_DEV.md` frissítése: a chat Claude-dal vagy OpenAI-jal fut, az embedding OpenAI; a v2 kereső kapcsolója (`SEARCH_ENGINE=v2`). – Kész (#7, 2026-12-19). A `SEARCH_ENGINE` kapcsolót a kód nem olvassa: a v2 kereső mindig be van kapcsolva (`/search`), a régi a `/search-legacy`-n; ezt a doksi most így írja le.
- [x] [JÓVÁHAGYÁS] A `better-auth` frissítése 1.7.7+ verzióra (critical/high audit-találatok). Hitelesítési könyvtár, ezért Attila hagyja jóvá; a belépés, kilépés és admin-felhasználó-létrehozás kézi ellenőrzésével. – Kész (#8, 2026-12-19): `better-auth` 1.6.11 → 1.7.31, sémaváltozás nélkül. Az 1.7-es drizzle-adapter miatt a `generateId` `false` helyett `"serial"` lett, különben MySQL-en a belépési link kérése 500-as hibát ad. A belépést, a kilépést és az admin által felvett felhasználó belépését automata teszt ellenőrzi, valódi MySQL-en is (`server/auth.mysql.integration.test.ts`, `AUTH_MYSQL_TEST_URL`-lel fut). Élesítés után egy kézi belépés–kilépés próba ajánlott. Audit: 31 → 26 sérülékenység, a `better-auth` saját találatai megszűntek.
- [x] v2: oldalszámos mélylink és PDF-nézegető. A szabvány-PDF-ek a helyi szerveren tárolódnak (Attila döntése, 2026-12-19): nincs átköltöztetés R2-be vagy más felhős tárolóba, a nézegető a saját szerverről kapja a fájlt. – Kész (2026-12-19): a `/api/v2/pdf/:chunkId` a helyi `STANDARDS_PDF_DIR` (alapból `data/standards-pdf/<slug>.pdf`) könyvtárból szolgál ki, feltöltés: `node ingestion/copy-local-pdfs.mjs`; régi R2-kulcsra csak visszaesésként nyúl. A `/viewer?chunk=…&slug=…&page=N[&q=…]` mélylink a megadott oldalon nyit, görgetéskor az URL követi az oldalt, keresés nélkül is megnyílik. Vercelen nincs helyi fájlrendszer, ott csak a régi R2-kulcsos PDF-ek nyílnak meg (DEPLOY.md 5/b); a helyi forrás a saját szerveren (`pnpm start`) él.
