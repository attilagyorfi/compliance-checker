# Production deploy — Vercel + TiDB Cloud + Cloudflare R2 + Resend + Claude/OpenAI

> **Verzió:** V11.13 (Manus-leválasztás után). Ez a guide vezet végig egy nulláról-kezdéses prod-deploy-on, ami **havi ~$0-15-be kerül** kezdetben (mindenki free tieren elindul).

---

## ⚡ GYORS DEMO-DEPLOY (V11.18) — bemutatóhoz

Ez a rövid út a megrendelői bemutatóhoz. **A TiDB-oldal már kész:** a séma fent
van, és be van töltve a 20 szabvány + 5693 chunk-embedding, a DB-oldali
vektor-kereséshez használt `embedding_vec` oszloppal együtt.

### Amit a Vercelen be kell állítani (Environment Variables)

| Változó | Érték / megjegyzés |
|---|---|
| `DATABASE_URL` | **a TiDB connection string** (a `?ssl=` rész nem kell — a kód automatikusan TLS-t használ távoli hosztnál). A végén a **saját adatbázis** neve legyen, ne `/sys`! |
| `ANTHROPIC_API_KEY` | a Claude-kulcs. Ha megvan, a válaszokat Claude írja (lásd „AI-szolgáltatók” lent) |
| `OPENAI_API_KEY` | az OpenAI-kulcs. Ez adja a keresés embeddingjeit, és Claude-kulcs nélkül a válaszokat is |
| `BETTER_AUTH_SECRET` | hosszú véletlen string (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | a deploy URL-je, pl. `https://<projekt>.vercel.app` |
| `DEMO_PASSWORD` | **a bemutató jelszava** — ettől jelenik meg a „Demo belépés" a login oldalon |
| `NODE_ENV` | `production` |

A két AI-kulcsból legalább egy kell. A `.env.example` mostani beállítása csak
Claude. Az OpenAI-kulcs akkor kell, ha szemantikus (jelentés szerinti) keresést
is szeretnél.

Opcionális: `ANTHROPIC_MODEL`, `LLM_PROVIDER`, `LLM_MODEL`, `EMBEDDING_MODEL`,
`LLM_MAX_TOKENS` (lásd „AI-szolgáltatók”), `DEMO_USER_EMAIL`, valamint az
R2/Resend változók (a demóhoz nem szükségesek).

### Vercel csomag: a Hobby is elég

A keresés egy kérdésre **5–12 másodperc** (ebből a DB-keresés csak ~0,5 mp, a
többi az AI-hívás + önellenőrzés).

A fluid compute alapértelmezetté válása óta a függvény-időkorlát **Hobby
csomagon is 300 másodperc** (a régi 10 mp-es korlát megszűnt), Pro/Enterprise
esetén 800 mp-ig emelhető. A `vercel.json`-ban beállított **60 mp** tehát
bőséges tartalékkal fér bele — nem kell fizetős csomag a bemutatóhoz.

> Ellenőrizd, hogy a projektnél a **fluid compute be van kapcsolva**
> (Settings → Functions). Új projekteknél ez az alapértelmezés; ha ki lenne
> kapcsolva, a régi, jóval szűkebb korlátok élnek.

### Deploy

```bash
npx vercel login          # egyszer
npx vercel link           # projekt összekötése
npx vercel --prod         # deploy
```

Vagy egyszerűbben: a Vercel felületén **Import Git Repository** →
`attilagyorfi/compliance-checker` → a fenti env-változók megadása → Deploy.
Ezután minden `git push` automatikusan új deployt indít.

### Ellenőrzés a deploy után

1. `https://<projekt>.vercel.app/login` → **Demo belépés** a `DEMO_PASSWORD`-del
2. Szabványkereső → az egyik beégetett gyorskérdés → jöjjön válasz hivatkozásokkal
3. Jogszabályok oldal → látszik a 20 szabvány, mindegyiknél a chunk-szám

---

## Mit fogunk felépíteni

```
   ┌─────────────────────────────────────────────────┐
   │  https://yourapp.vercel.app  (vagy custom domain) │
   └────────────────────┬────────────────────────────┘
                        │
         ┌──────────────┴────────────────┐
         ▼                               ▼
   Vercel CDN                    Vercel serverless
   (statikus React)             (Express app /api/*)
                                       │
              ┌────────────┬───────────┼──────────┬──────────┐
              ▼            ▼           ▼          ▼          ▼
         TiDB Cloud   Cloudflare   Claude /   Resend    Better-auth
         (MySQL)         R2        OpenAI     (email)    sessions
                       (storage)    (AI)    (magic-link)
```

## Költségek (induló pilot — 1 cég, ~20 user)

| Szolgáltatás | Free tier | Várható havi költség |
|---|---|---|
| **Vercel** | Hobby plan: ingyenes | 0 USD (Pro: $20/hó ha SSE-stream gond, vagy ha >10s function) |
| **TiDB Cloud Serverless** | 5GB storage, 250M RUs/hó | 0 USD pilot-on bőven elég |
| **Cloudflare R2** | 10GB storage, no egress fee | 0 USD pilot-on, 0.015 USD/GB efelett |
| **Anthropic (Claude)** | nincs free, pay-as-you-go | a választott modelltől függ (a Haiku a legolcsóbb) |
| **OpenAI** | nincs free, pay-as-you-go | embeddingre pár dollár/hó; ha a chat is OpenAI-on fut, $5-20/hó (gpt-4o-mini) |
| **Resend** | 100 e-mail/nap, 3000/hó | 0 USD pilot-on |
| **Custom domain** (opcionális) | Magyar .hu domain ~3000 Ft/év | ~250 Ft/hó |

**Összesen havi ~$5-25** a pilot-fázisban.

---

## 1. TiDB Cloud Serverless (DB)

1. Regisztrálj: https://tidbcloud.com → "Sign up" (Google/GitHub login)
2. Bal felső sarokban: "Create Cluster" → "Serverless" → **válaszd ki a régiót** (EU: Frankfurt javasolt)
3. Cluster név: `compliance-checker-prod`
4. "Create" — pár perc múlva elkészül
5. A cluster oldalán: **"Connect"** gomb
6. Connection method: **"Public Endpoint"**, Connect with: **"General"**
7. Másold ki a `DATABASE_URL`-t (formátum: `mysql://USER.root:PASSWORD@HOST:4000/test?ssl={"rejectUnauthorized":true}`)
8. **Fontos**: A connection string-ben cseréld a végén a `test` adatbázis-nevet `compliance_checker`-re. A TiDB ezt automatikusan létrehozza az első migration-nél.

A migration-t (`pnpm db:push`) ráérünk az 5. lépésben futtatni.

---

## 2. Cloudflare R2 (object storage)

1. Regisztrálj / lépj be: https://dash.cloudflare.com
2. Bal sávban: **R2 Object Storage** → "Create bucket"
3. Bucket név: `compliance-checker-prod`
4. Régió: **EU** (Eastern Europe / Western Europe közül)
5. **Account ID** kimásolása: jobb felső sarokban (Cloudflare dashboard fő oldalán is látszik)
6. Bal sávban: **R2** → "Manage R2 API tokens" → "Create API token"
   - Name: `compliance-checker-prod`
   - Permissions: **Object Read & Write**
   - TTL: Forever (vagy 1 év, lejárat előtt rotálva)
7. Mentsd el: `Access Key ID` + `Secret Access Key` (csak most látod a secret-et!)

Env-változók később (a Vercel project setup-nél):
```
R2_ACCOUNT_ID=<a 6-os lépés Account ID-je>
R2_ACCESS_KEY_ID=<7-es lépés Access Key ID>
R2_SECRET_ACCESS_KEY=<7-es lépés Secret Access Key>
R2_BUCKET=compliance-checker-prod
```

---

## 3. AI-szolgáltatók: Claude (chat) és OpenAI (embedding)

Két külön feladat van, és a kettő más szolgáltatón fut:

- **Chat**: ez írja a választ, fogalmazza át a kérdést, rendezi újra a találatokat, és ez végzi a megfelelőség-elemzést. Claude-dal vagy OpenAI-jal megy.
- **Embedding**: a szöveget számsorrá alakítja, így a kereső jelentés szerint is talál, nem csak kulcsszóra. Ez mindig OpenAI (`text-embedding-3-small`), mert az Anthropicnak nincs embedding-API-ja. A betöltött vektorok 1536 hosszúak, ezért a modellt ne cseréld le.

**Melyik szolgáltató írja a választ?** Ezt a `server/_core/env.ts` → `getChatProvider()` dönti el:

1. Ha be van állítva az `LLM_PROVIDER` (`anthropic`, `openai` vagy `forge`), az nyer. Csak akkor állítsd be, ha a hozzá tartozó kulcs is megvan.
2. Különben: ha van `ANTHROPIC_API_KEY`, Claude. Ha nincs, de van `OPENAI_API_KEY`, OpenAI.

**Mi történik, ha egy kulcs hiányzik?**

| Beállított kulcsok | Chat | Embedding / szemantikus keresés |
|---|---|---|
| Claude + OpenAI (ajánlott) | Claude | OpenAI |
| csak Claude | Claude | nincs, a kereső kulcsszóval és Claude-os újrarendezéssel megy |
| csak OpenAI | OpenAI | OpenAI |
| egyik sem | nincs, az AI-s funkciók (pl. compliance-elemzés, régi kereső) hibát adnak | a v2 kereső csak kulcsszóra keres, újrarendezés nélkül |

Deploy után a `https://<projekt>.vercel.app/api/health` megmutatja, mi él: `hasAnthropicKey`, `hasOpenAiKey` és `chatProvider`. Titkot nem ad vissza.

### 3/a. Anthropic (Claude) – chat

1. https://console.anthropic.com → bejelentkezés
2. **Settings → API keys** → „Create Key”, név: `compliance-checker-prod`
3. **Billing**: tölts fel kreditet, és állíts be havi limitet

Env-változók:
```
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-haiku-4-5   # opcionális; ha nincs megadva, claude-opus-5-5
```

Modellválasztás: a kereső minden kérdésnél újrarendezi a találatokat, ezért a modell sebessége és ára sokat számít. A `claude-haiku-4-5` gyors és olcsó. A `claude-sonnet-5-5` erősebb, a `claude-opus-5-5` a legerősebb, de lassabb és drágább. Ha nem veszed fel az `ANTHROPIC_MODEL`-t, a kód a `claude-opus-5-5`-öt használja. Üres értékkel ne vedd fel, mert akkor a Claude-hívások hibát adnak.

### 3/b. OpenAI – embedding (és ha kell, chat)

1. https://platform.openai.com → bejelentkezés
2. Bal sávban: **API keys** → "Create new secret key"
3. Name: `compliance-checker-prod`
4. Permission: **All** (vagy szigorúbban: `Models: read`, `Chat completions: write`, `Embeddings: write`)
5. Mentsd el: `sk-proj-...` formátumú kulcs
6. **Billing**: ha még nincs feltöltve, **Settings → Billing → Add credit balance** (kezdésnek $5-10 elég)
7. Usage limits beállítása ajánlott: **Settings → Limits → Monthly budget** $20-30 a nyugalom kedvéért

Env-változók:
```
OPENAI_API_KEY=sk-proj-...
EMBEDDING_MODEL=text-embedding-3-small  # alapértelmezés, ne változtasd (1536 dimenzió)
LLM_MODEL=gpt-4o-mini                   # csak akkor számít, ha a chat OpenAI-on fut
# OPENAI_BASE_URL=https://api.openai.com  # OpenRouter vagy Azure OpenAI esetén írd át
```

Ha Claude-kulcs mellett is OpenAI-jal akarod a chatet: `LLM_PROVIDER=openai`.
A válasz hosszának felső korlátja mindkét szolgáltatónál `LLM_MAX_TOKENS` (alap: 8192).

### 3/c. Kereső: v2 és a régi motor

A fő kereső (`/search`) a v2, hivatkozás-központú motor: szakaszt, oldalszámot és idézhető hivatkozást ad a `v2_*` táblákból. A régi motor a `/search-legacy` címen él tovább összevetésre, a menüben nem látszik.

A tervben szereplő `SEARCH_ENGINE=v2` kapcsolót a kód nem olvassa. A v2 kereső mindig be van kapcsolva, ezt az env-változót nem kell beállítani. A régi motorra a `client/src/App.tsx` útvonalainak átírásával lehet visszaállni.

A v2 kereső OpenAI-kulccsal szemantikus és kulcsszavas ágat is futtat. OpenAI-kulcs nélkül csak a kulcsszavas ág fut, magyar szótövezéssel és szinonimákkal. Ha van chat-kulcs, a találatokat a chat-modell rendezi újra. Ha nincs, a kereső akkor is ad találatot, csak újrarendezés nélkül.

---

## 4. Resend (magic-link e-mail)

1. https://resend.com → "Sign up"
2. Dashboard → **API Keys** → "Create API Key"
3. Name: `compliance-checker-prod`
4. Permission: **Sending access only**
5. Mentsd el: `re_...` kulcs

A "From" cím (most tesztre):
```
RESEND_API_KEY=re_...
RESEND_FROM_EMAIL=onboarding@resend.dev
```

Saját domainen később:
1. Resend dashboard → **Domains** → "Add Domain"
2. Add hozzá pl. `tervmegfeleloseg.hu`
3. A megadott SPF/DKIM/DMARC rekordokat add hozzá a domain DNS-éhez
4. Verify után állítsd: `RESEND_FROM_EMAIL=Compliance Checker <noreply@tervmegfeleloseg.hu>`

---

## 5. Vercel (app hosting)

1. https://vercel.com → "Sign up" / login (GitHub-bal a legegyszerűbb)
2. **New Project** → importáld a `attilagyorfi/compliance-checker` repót
3. Framework Preset: **Other** (a `vercel.json` van a repóban már).
4. Build settings: `vercel.json` adja meg, a Vercel ezt automatikusan átveszi.
5. **Environment Variables** — másold be ezeket (Settings → Environment Variables, mindegyiket "Production" + "Preview" + "Development" envre):

```
# Kötelező
DATABASE_URL=mysql://...        # 1. lépésből (TiDB)
JWT_SECRET=<minimum 32 random karakter>
BETTER_AUTH_SECRET=<másik 32 random karakter>
BETTER_AUTH_URL=https://yourapp.vercel.app  # 6. lépés után pontosítható
NODE_ENV=production

# Cloudflare R2 (2. lépésből)
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=compliance-checker-prod

# AI (3. lépésből) – legalább az egyik kulcs kell; OpenAI csak a szemantikus kereséshez
ANTHROPIC_API_KEY=sk-ant-...        # chat (Claude)
ANTHROPIC_MODEL=claude-haiku-4-5    # opcionális, alap: claude-opus-5-5
OPENAI_API_KEY=sk-proj-...          # embedding (és Claude-kulcs nélkül a chat is)
EMBEDDING_MODEL=text-embedding-3-small
# LLM_PROVIDER=openai               # csak ha Claude-kulcs mellett is OpenAI-chat kell
# LLM_MODEL=gpt-4o-mini             # OpenAI-chat modellje

# Resend (4. lépésből)
RESEND_API_KEY=re_...
RESEND_FROM_EMAIL=onboarding@resend.dev
```

> Tipp: `openssl rand -base64 32` parancs egy biztonságos JWT_SECRET-et ad. Két különböző secret-et használj a JWT_SECRET és BETTER_AUTH_SECRET-nek.

6. **Deploy** gomb. Az első build ~2-3 perc.
7. A deploy után a Vercel kiír egy URL-t (pl. `compliance-checker-xyz.vercel.app`) — másold a `BETTER_AUTH_URL`-be, és redeploy (vagy Vercel CLI-vel `vercel --prod`).

### Schema migráció (TiDB-re)

A TiDB-ben még üres a séma. Lokálisan futtasd:

```powershell
# A .env-ben átmenetileg pointoltatd a DATABASE_URL-t a TiDB connection string-re
# (vagy használj egy temporary .env.prod-migration fájlt)
$env:DATABASE_URL = "mysql://USER:PASS@HOST:4000/compliance_checker?ssl={...}"
pnpm db:push
```

Ez létrehozza mind a 15 táblát + az aktuális séma-állapotot.

Utána az első admin user létrehozása (TiDB-n):

```sql
-- TiDB Cloud SQL editor-ben (vagy bármi MySQL klienssel a connection string-en)
INSERT INTO users (email, name, role, emailVerified) VALUES
  ('te@pelda.hu', 'Saját Neved', 'admin', true);
```

Ezután a `/login` oldalon a `te@pelda.hu` e-mailre kérsz magic-link-et, Resend kiküldi, kattintasz, belépsz adminként.

**Regisztráció nincs:** belépni csak az tud, akinek van sora a `users` táblában. Az első admint ezért a fenti SQL-lel kell felvenni (enélkül senki sem tud belépni), a többi felhasználót már az **Admin** oldalon, a „Felhasználó hozzáadása” űrlappal. Az e-mail-cím **csupa kisbetűvel** szerepeljen, mert a belépés így keresi. Ha a felhasználó már létezik, csak admin kellene legyen:

```sql
UPDATE users SET role = 'admin' WHERE email = 'te@pelda.hu';
```

Ellenőrzés (legalább egy olyan adminnak kell lennie, akinek a postafiókját eléred):

```sql
SELECT id, email, role FROM users WHERE role = 'admin' OR BINARY email <> LOWER(email);
```

---

## 5/b. Szabvány-PDF-ek a nézegetőhöz (helyi szerver)

Attila döntése (2026-12-19): a szabvány-PDF-ek a saját szerveren maradnak, felhőbe nem kerülnek. A `/api/v2/pdf/:chunkId` a helyi könyvtárból olvas: `STANDARDS_PDF_DIR`, ha üres, `data/standards-pdf/<slug>.pdf` (gitignore-olt).

- **Helyi szerveren** (`pnpm build && pnpm start`, production módban): futtasd a `node ingestion/copy-local-pdfs.mjs` parancsot, és a nézegető innen kapja a PDF-et. Ne `pnpm dev`-vel szolgáld ki a PDF-eket a hálózatra.
- **Vercelen** nincs tartós helyi fájlrendszer, és a függvényválasz mérete is korlátos (~4,5 MB). Ott a helyi forrás nem érhető el: a nézegető csak a korábban R2-be feltöltött (`pdf_r2_key`) dokumentumokat nyitja meg, a többinél „A PDF nem tölthető be” üzenetet mutat. Új R2-feltöltés nincs.

## 6. Custom domain (opcionális)

1. Domain regisztráció: domain.hu / dotroll.hu / namecheap.com (pl. `tervmegfeleloseg.hu`)
2. Vercel project → **Settings → Domains** → "Add" → add meg a domained
3. A Vercel kiír egy DNS-rekordot (A vagy CNAME), amit a domain DNS-felületén kell beállítani
4. Pár perc múlva HTTPS automatikusan kiosztva (Let's Encrypt via Vercel)
5. Frissítsd a Vercel env-eket:
   ```
   BETTER_AUTH_URL=https://tervmegfeleloseg.hu
   ```
6. Resend domain-verify (4. lépés végén leírtak)
7. Redeploy

---

## 7. Smoke-test prod-on

Belépés után:

1. **`/projects`** → "Új projekt" → "Tesztprojekt" — sikeres?
2. **`/knowledge-base`** → drag-drop egy kis PDF-et — sikeres feltöltés? (R2 tesztelés)
3. **`/regulations`** → "Új jogszabály" → URL-alapú forrás. "Letöltés" gomb működik?
4. **`/search`** → "Mik a tűzállósági követelmények?" — jönnek találatok hivatkozással? A kulcsokat ez nem teszteli, mert találat kulcs nélkül is jön. Azt a `/api/health` mutatja: `chatProvider` (melyik szolgáltató írja a választ) és `hasOpenAiKey`.
5. **`/admin`** → 1 user látszódik (te), stats grid mutatja az 1 projektet, 0/1/0 stb. számokat.
6. **Bell-ikon** → 0 értesítés (vagy 1, ha egy projekt-tagot adtál hozzá magadnak).
7. **`/settings`** → "Megjelenés" → Sötét téma kapcsoló működik?

Ha bármi furcsa: **Vercel dashboard → Deployments → legutóbbi → Logs** mutatja a function-okból érkező console output-ot.

---

## CI/CD (auto-deploy git push-ra)

A Vercel-nél automatikus: ha a `main` ágra push-olsz GitHub-ra, ~2 perc múlva új deploy fut. Preview branch-ekre is külön deploy-okat ad.

A jelenlegi setup-hoz `.github/workflows/` nem szükséges — Vercel-integráció átveszi.

---

## Hibakeresés

**"Database connection error" prod-on**: a `DATABASE_URL` rossz. A TiDB-knél a `ssl={"rejectUnauthorized":true}` paraméter kötelező, hiánya esetén connection refused.

**"better-auth: invalid signature"** logout után: a `BETTER_AUTH_SECRET` env változott a deploy-ok között → összes user kijelentkezett (várt viselkedés, ha frissítetted a secretet).

**Magic-link e-mail nem érkezik**: Resend dashboard → Logs — ott látszik küldés státusz. Lehet hogy spam-folderbe ment.

**Function timeout** (`504` az `/api/trpc/compliance.startAnalysis`-en): a compliance-elemzés >60s. Vercel Pro plan ($20/hó) szükséges, vagy migráció Railway-re ahol nincs ilyen limit.

**SSE-stream szakad** (`/api/trpc/compliance.statusStream` middle-of-stream cut): Vercel Hobby-n 10s timeout. Pro-n 60s. A frontend úgy van implementálva, hogy "reload" a kész állapotot mutatja, így ez nem blokkoló — csak a real-time progress vész el.

---

## Migráció Vercel-ről máshová (későbbi)

Amikor a Vercel-friction túlnő (SSE-cut, function-timeout, cold-start), a kód már platform-független. Áttelepítés Railway/Render/Fly.io-ra:

1. Új projekt az új platformon, ugyanazok az env-változók
2. A `pnpm start` parancs futtatja az Express-t (`dist/index.js` a `pnpm build` után)
3. Az új URL-re átkötés a Vercel-ről (DNS-szintű)

A DB (TiDB) és R2 ugyanazok maradnak, csak a hosting cserélődik.
