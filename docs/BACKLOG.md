# Backlog – éjszakai fejlesztés

Ezt a listát az éjszakai felhős fejlesztő agent olvassa. Mindig a legfelső nyitott (`- [ ]`) tételt veszi elő, amely nincs `[BLOKKOLT]` jelöléssel. A sorrendet és a tételeket Attila bármikor átírhatja.

Jelölések:
- `[JÓVÁHAGYÁS]` – a PR nem mergelődik automatikusan, Attila hagyja jóvá (migráció, fizetés, jogosultság, törlés, éles környezeti változó).
- `[BLOKKOLT: ok]` – külső feltételre vár, az agent kihagyja.
- Kész tételnél az agent `- [x]`-re állítja, és mögé írja a PR számát és a dátumot.

## Nyitott

Ez a projekt karbantartási sávon van: hibajavítás és csiszolás, új funkció csak Attila kérésére.

- [ ] Az `agent/hiba-es-ures-allapotok` ág állapotának tisztázása: ha a hiba- és üres állapotok javítása nincs a `main`-ben, fejezd be és hozd be.
- [ ] Függőségek biztonsági frissítése (`pnpm audit`): csak patch- és minor-verziók, zöld tesztekkel.
- [ ] A `DEPLOY.md` és a `LOCAL_DEV.md` frissítése: a chat Claude-dal vagy OpenAI-jal fut, az embedding OpenAI; a v2 kereső kapcsolója (`SEARCH_ENGINE=v2`).
- [ ] [BLOKKOLT: MMI jogi döntés a szabvány-PDF-ek tárolásáról] v2: oldalszámos mélylink és PDF-nézegető; a feldolgozás átköltöztetése helyi mappából privát R2-tárolóba.
