# Lokális fejlesztői környezet

Ez az útmutató bemutatja, hogyan futtasd a Compliance Checker alkalmazást a saját gépeden. **Csak fejlesztésre / tesztelésre** — az éles deploy Vercelen fut, lásd `DEPLOY.md`.

## Mit fogsz kapni

- MySQL DB lokálisan (Docker containerben, izolált a rendszertől)
- Express + Vite dev szerver futtatva `localhost:3000`-en
- Egy admin szerepkörű dev-user, akinek a nevében minden protected endpoint elérhető
- Hot-reload — fájlmódosításra a kód újratöltődik
- 74/74 vitest még mindig zöld lokálisan is

## Mit NEM kapsz lokálisan alapból

- **AI**: a compliance-elemzés és a régi kereső (`/search-legacy`) csak AI-kulccsal megy. A Szabványkereső kulcs nélkül is ad találatot, de csak kulcsszóra keres, újrarendezés nélkül. A chat Claude-dal (`ANTHROPIC_API_KEY`) vagy OpenAI-jal (`OPENAI_API_KEY`) fut, az embedding mindig OpenAI. Részletek lent, az „AI-kulcsok lokálisan” részben. A UI kulcs nélkül is körbenézhető.
- **Object storage**: dokumentum-feltöltés csak `R2_*` env-ekkel (Cloudflare R2) vagy legacy `BUILT_IN_FORGE_*`-szal.
- **Email-küldés**: a magic-link e-mail jelenleg csak a szerver console-ra logolódik (a linket onnan kell kimásolni). M5+ tartalmaz majd valódi SMTP/Resend integrációt.

A core UI-funkciók (Projektek, Tudástár-lista, /audit, /admin, /settings, dark mode, soft-delete, bulk-műveletek, projekt-export/import) viszont **mind működnek** a `LOCAL_DEV_USER_ID` env-bypassal.

## Auth a lokál dev-ben (V11.13 M4 után)

Két út a belépéshez:

**(A) Dev-bypass (gyors):**
- A `seed-dev-user.mjs` által létrehozott userre mutat a `LOCAL_DEV_USER_ID` env.
- Restart után a backend minden requestre azt az usert látja autentikáltnak.
- Nincs login-flow, közvetlenül használhatod az appot.

**(B) Magic-link (igazi auth-tesztelés):**
- Hagyd üresen a `LOCAL_DEV_USER_ID`-t a .env-ben.
- Indítsd újra a `pnpm dev`-et.
- Menj a `http://localhost:3000/login` oldalra.
- Írd be egy már felvett felhasználó e-mail címét (regisztráció nincs; ismeretlen címre nem készül link). Az első felhasználót MySQL-ben vedd fel, kisbetűs címmel: `INSERT INTO users (email, name, role, emailVerified) VALUES ('te@pelda.hu', 'Saját Neved', 'admin', true);`
- A magic-link a **szerver console-jára** logolódik valami ilyenért:
  ```
  [auth] Magic link to te@pelda.hu:
    http://localhost:3000/api/auth/magic-link/verify?token=...
  ```
- A linkre kattintva (vagy URL-be másolva) bejelentkezel.

A további felhasználókat az Admin oldalon lehet felvenni. Ha egy meglévő usernek admin szerepkört akarsz, MySQL-ben: `UPDATE users SET role='admin' WHERE email='te@pelda.hu';`

---

## 1. Előfeltételek

- **Node.js 22+** és **pnpm** — már kéne hogy legyen, ha a CI eddig is futott.
- **Docker Desktop** Windows-ra (legegyszerűbb MySQL setup-hoz). Alternatív: natív MySQL Server install — akkor a Docker lépést kihagyod, és a `.env`-ben a saját connection-string-edet adod meg.

## 2. MySQL elindítása Docker-rel

A repo gyökerében:

```bash
docker compose up -d
```

Ez egy MySQL 8.4 containert indít a 127.0.0.1:3306 porton, az alábbi credential-ekkel:
- DB: `compliance_checker`
- User: `compliance` / `compliance_dev_pw`
- Root: `root` / `root_dev_pw`

Ellenőrzés: `docker compose ps` — a státusznak `(healthy)`-nek kell lennie 10-15 másodperc után.

**Megállítás (adatok megmaradnak):** `docker compose down`
**Tisztítás (mindent töröl):** `docker compose down -v`

## 3. `.env` fájl

Másold át a sablont:

```bash
cp .env.example .env
```

A default értékek illeszkednek a Docker-compose-hoz. **De a `LOCAL_DEV_USER_ID` mezőt egyelőre hagyd üresen** — az 5. lépésben fogjuk kitölteni.

### AI-kulcsok lokálisan

A `.env`-ben ezek számítanak:

| Változó | Mire jó |
|---|---|
| `ANTHROPIC_API_KEY` | Claude-kulcs. Ha megvan, a chat (válasz, átfogalmazás, újrarendezés, elemzés) Claude-dal fut. |
| `ANTHROPIC_MODEL` | Claude-modell. A `.env.example` a gyors és olcsó `claude-haiku-4-5`-öt adja; ha a sort törlöd vagy kikommenteled, a kód a `claude-opus-5-5`-öt használja. Üres értékkel (`ANTHROPIC_MODEL=`) ne hagyd, mert akkor a Claude-hívások hibát adnak. |
| `OPENAI_API_KEY` | OpenAI-kulcs. Ez adja az embeddinget (szemantikus keresés), és Claude-kulcs nélkül a chatet is. |
| `LLM_PROVIDER` | Opcionális kényszerítés: `anthropic` vagy `openai`. Csak a hozzá tartozó kulccsal együtt állítsd be. |
| `LLM_MODEL` | OpenAI chat-modell (alap: `gpt-4o-mini`), csak OpenAI-chatnél számít. |
| `EMBEDDING_MODEL` | Alap: `text-embedding-3-small`. Ne változtasd, a betöltött vektorok ehhez kötöttek (1536 dimenzió). |
| `LLM_MAX_TOKENS` | A válasz hosszának felső korlátja (alap: 8192). |

Csak Claude-kulccsal is működik a kereső, de embedding nélkül csak kulcsszóra keres (magyar szótövezéssel és szinonimákkal), a találatokat Claude rendezi újra. A `http://localhost:3000/api/health` megmutatja, melyik szolgáltató fut (`chatProvider`).

A fő kereső (`/search`) a v2, hivatkozás-központú motor, a régi a `/search-legacy` címen érhető el. A tervben szereplő `SEARCH_ENGINE=v2` kapcsolót a kód nem olvassa, a v2 mindig be van kapcsolva, nem kell beállítani.

## 4. Séma-migráció

```bash
pnpm install         # ha még nincs node_modules
pnpm db:push
```

Ez létrehozza az összes táblát (users, projects, projectMembers, audit_logs, analyses, regulation_sources, platform_credentials, search_queries, search_settings, knowledge_base_documents, chunk_embeddings, notifications). Interaktív kérdéseknél nyomj Entert.

## 5. Dev user létrehozása

```bash
node seed-dev-user.mjs
```

Ez kiír valami olyat:
```
[seed-dev-user] Új user létrehozva. ID: 1

A .env-be állítsd be:
  LOCAL_DEV_USER_ID=1
```

Másold be a `LOCAL_DEV_USER_ID=1` sort a `.env` fájlba.

## 6. App indítása

```bash
pnpm dev
```

Ez egy Express + Vite szervert indít a `http://localhost:3000` címen. Hot-reload aktív — a fájlokat mentve azonnal frissül a böngészőben.

A console-ban várhatóan ezt látod:
- "vite ready in XX ms"
- "Server listening on port 3000"

## 7. Tesztek lokálisan

```bash
pnpm test           # vitest run, egyszer lefut
pnpm test -- --watch # watch módban
pnpm run check      # tsc --noEmit
```

A `74/74 teszt zöld`-nek kell maradnia.

---

## Mit nézz meg a böngészőben

| URL | Mit |
|---|---|
| `http://localhost:3000/` | Landing page |
| `/dashboard` | Operatív dashboard |
| `/projects` | Projekt-lista, "Új projekt" gomb |
| `/projects/:id` | Részletes oldal 5 tabbal |
| `/knowledge-base` | Tudástár (üres lesz lokálisan) |
| `/regulations` | Jogszabálykönyvtár (üres lesz, kivéve ha seedeled — lásd `seed-regulations.mjs`) |
| `/audit` | Audit napló (lokálisan keletkező eseményekkel) |
| `/admin` | Admin dashboard — csak akkor látszik a nav-ban, ha admin role |
| `/settings` | Beállítások (theme toggle is itt) |

Header jobb oldalán: aktív-projekt selector, Bell ikon (értesítésekkel), Sun/Moon toggle, fogaskerék.

## Tipikus dev-flow

```bash
# Reggel:
docker compose up -d
pnpm dev

# Egész nap: kódolsz, böngészőből tesztelsz, fájlt mentesz, hot-reload újratölt.

# Tesztet futtatsz mielőtt commit-olnál:
pnpm test && pnpm run check

# Este:
# Ctrl+C a dev szerveren
docker compose stop    # nem törli az adatokat
```

## Production deploy különbsége

A `LOCAL_DEV_USER_ID` env változó **csak `NODE_ENV !== "production"` mellett** hat (server/_core/context.ts → `maybeLoadDevUser` → első ellenőrzés). Production build-ben a sor nullára ágazik, így a rendes belépés (better-auth magic-link) lép helyébe akkor is, ha valaki véletlenül beállítja az env-et.

Plusz prod-on a `.env` fájl nincs jelen, az env-változókat a Vercel adja (lásd `DEPLOY.md`).

## Hibakeresés

**"DATABASE_URL nincs beállítva"** → a `.env` fájlt nem találta. Ellenőrizd, hogy a repo gyökerében van, és `.env`-nek hívják (nem `.env.example`-nak).

**"Connection refused (ECONNREFUSED)" :3306** → a Docker container nem fut. `docker compose up -d`, várj 10 mp-et, próbáld újra.

**"Table 'compliance_checker.users' doesn't exist"** → a séma-migráció nem futott. `pnpm db:push`, majd `node seed-dev-user.mjs`.

**A protected endpointok 401/UNAUTHORIZED-ot adnak** → a `LOCAL_DEV_USER_ID` env nincs beállítva, vagy nem a `seed-dev-user.mjs`-szel létrehozott ID-re mutat. Restartolj `pnpm dev`-et az env-frissítés után.

**A compliance-elemzés vagy a régi kereső (`/search-legacy`) hibát ad, vagy a Szabványkereső találatai gyengén vannak sorba rendezve** → valószínűleg nincs AI-kulcs. Állítsd be az `ANTHROPIC_API_KEY`-t vagy az `OPENAI_API_KEY`-t a `.env`-ben, majd indítsd újra a `pnpm dev`-et. A `/api/health` `chatProvider` mezője ilyenkor `null`.
