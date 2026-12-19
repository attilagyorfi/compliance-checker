/**
 * Helyi PDF-könyvtár feltöltése — a viewer a saját szerverről kapja a fájlt.
 *
 * A Python parse_all.py preview JSON-jaiban tárolt forrás-PDF-eket bemásolja a
 * szerver helyi PDF-könyvtárába `<slug>.pdf` néven. Ezt olvassa a
 * `/api/v2/pdf/:chunkId` proxy (server/v2/pdfSource.ts). Adatbázist és felhős
 * tárolót NEM érint.
 *
 * Célkönyvtár: `STANDARDS_PDF_DIR` env, különben `data/standards-pdf` a repo
 * gyökeréhez képest (gitignore-olt).
 *
 * Idempotens: azonos tartalmú (SHA-256) célfájlt kihagy, eltérőt felülír.
 *
 * Futtatás a repo gyökeréből:
 *   node ingestion/copy-local-pdfs.mjs            # minden preview
 *   node ingestion/copy-local-pdfs.mjs --only 1992
 */

import "dotenv/config";
import { readFileSync, readdirSync, statSync, existsSync, mkdirSync, copyFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PREVIEW = path.join(HERE, "preview");
const TARGET = path.resolve(process.cwd(), process.env.STANDARDS_PDF_DIR?.trim() || path.join("data", "standards-pdf"));
const SAFE_SLUG = /^[A-Za-z0-9._-]+$/;
const sha256 = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");

function main() {
  const args = process.argv.slice(2);
  const onlyIdx = args.indexOf("--only");
  if (onlyIdx >= 0 && !args[onlyIdx + 1]) { console.error("A --only után add meg a keresett részt (pl. --only 1992)."); process.exit(1); }
  const only = onlyIdx >= 0 ? args[onlyIdx + 1].toLowerCase() : null;
  if (!existsSync(PREVIEW)) { console.error(`Nincs preview-könyvtár: ${PREVIEW} (előbb parse_all.py)`); process.exit(1); }
  mkdirSync(TARGET, { recursive: true });

  let files = readdirSync(PREVIEW).filter((f) => f.endsWith(".json"));
  if (only) files = files.filter((f) => f.toLowerCase().includes(only));
  console.log(`${files.length} dokumentum → ${TARGET}\n`);

  let copied = 0, skipped = 0, noFile = 0, fail = 0;
  for (const f of files) {
    let slug = f.replace(/\.json$/, "");
    try {
      const d = JSON.parse(readFileSync(path.join(PREVIEW, f), "utf-8")).document;
      slug = d.slug;
      if (!SAFE_SLUG.test(slug || "") || slug.includes("..") || slug.startsWith(".")) { console.log(`⚠ ${slug}: érvénytelen slug`); fail++; continue; }
      const src = d.source_path;
      if (!src || !existsSync(src)) { console.log(`⚠ ${slug}: forrás-PDF nincs meg (${src})`); noFile++; continue; }
      const dest = path.join(TARGET, `${slug}.pdf`);
      const size = statSync(src).size;
      if (existsSync(dest) && statSync(dest).size === size && sha256(dest) === sha256(src)) { console.log(`= ${slug}: kész`); skipped++; continue; }
      copyFileSync(src, dest);
      console.log(`→ ${slug}: bemásolva (${(size / 1024).toFixed(0)} KB)`);
      copied++;
    } catch (e) {
      console.log(`✗ ${slug}: ${String(e?.message).slice(0, 140)}`);
      fail++;
    }
  }
  console.log(`\nBemásolva: ${copied}, kész: ${skipped}, hiányzó forrás: ${noFile}, hiba: ${fail}`);
  if (fail) process.exitCode = 1;
}

main();
