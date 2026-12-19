/**
 * A szabvány-PDF helyi forrása (Attila döntése, 2026-12-19): a PDF-ek a saját
 * szerveren maradnak, nincs felhős átköltöztetés. A viewer-proxy
 * (`/api/v2/pdf/:chunkId`) innen olvassa a fájlt: `<könyvtár>/<slug>.pdf`.
 *
 * A könyvtár: `STANDARDS_PDF_DIR` env, ha nincs megadva, akkor a repo-gyökérhez
 * képest `data/standards-pdf` (gitignore-olt, a jogvédett PDF-ek nem kerülnek a
 * repóba). Feltölteni az `ingestion/copy-local-pdfs.mjs` szkripttel lehet.
 */

import { existsSync, realpathSync, statSync } from "node:fs";
import path from "node:path";

export const DEFAULT_STANDARDS_PDF_DIR = path.join("data", "standards-pdf");

/** A helyi PDF-könyvtár abszolút útja. */
export function standardsPdfDir(env: NodeJS.ProcessEnv = process.env, cwd: string = process.cwd()): string {
  const configured = env.STANDARDS_PDF_DIR?.trim();
  return path.resolve(cwd, configured || DEFAULT_STANDARDS_PDF_DIR);
}

/**
 * Biztonságos slug: csak betű, szám, pont, kötőjel, aláhúzás. Útvonal-elválasztó,
 * `..` vagy üres slug nem fogadható el (path traversal ellen), még ha a slug az
 * adatbázisból jön is.
 */
export function isSafeSlug(slug: string | null | undefined): slug is string {
  if (!slug || slug.length > 200) return false;
  if (!/^[A-Za-z0-9._-]+$/.test(slug)) return false;
  if (slug.includes("..") || slug.startsWith(".")) return false;
  return true;
}

/**
 * A slughoz tartozó helyi PDF abszolút útja, ha létezik és a könyvtáron belül
 * van; különben null.
 */
export function resolveLocalPdfPath(slug: string | null | undefined, dir: string = standardsPdfDir()): string | null {
  if (!isSafeSlug(slug)) return null;
  const root = path.resolve(dir);
  const file = path.resolve(root, `${slug}.pdf`);
  if (path.dirname(file) !== root) return null;
  try {
    if (!existsSync(file) || !statSync(file).isFile()) return null;
    // Szimbolikus link se vezessen ki a könyvtárból.
    const realRoot = realpathSync(root);
    const realFile = realpathSync(file);
    if (path.dirname(realFile) !== realRoot) return null;
    return realFile;
  } catch {
    return null;
  }
}
