import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { isSafeSlug, resolveLocalPdfPath, standardsPdfDir, DEFAULT_STANDARDS_PDF_DIR } from "./pdfSource";

describe("standardsPdfDir", () => {
  it("alapból a data/standards-pdf könyvtár a munkakönyvtárhoz képest", () => {
    expect(standardsPdfDir({}, "/srv/app")).toBe(path.resolve("/srv/app", DEFAULT_STANDARDS_PDF_DIR));
  });
  it("a STANDARDS_PDF_DIR felülírja (relatív és abszolút út is)", () => {
    expect(standardsPdfDir({ STANDARDS_PDF_DIR: "/mnt/pdf" }, "/srv/app")).toBe(path.resolve("/mnt/pdf"));
    expect(standardsPdfDir({ STANDARDS_PDF_DIR: "pdfs" }, "/srv/app")).toBe(path.resolve("/srv/app/pdfs"));
    expect(standardsPdfDir({ STANDARDS_PDF_DIR: "   " }, "/srv/app")).toBe(path.resolve("/srv/app", DEFAULT_STANDARDS_PDF_DIR));
  });
});

describe("isSafeSlug", () => {
  it("elfogadja a parse_pdf.py slugjait", () => {
    expect(isSafeSlug("MSZ_EN_1992_1_1_2010")).toBe(true);
    expect(isSafeSlug("MSZ_EN_1993-1-8_A1_magyar")).toBe(true);
  });
  it("elutasítja az útvonal-trükköket és az üres slugot", () => {
    for (const bad of ["", null, undefined, "..", "../etc/passwd", "a/b", "a\\b", ".hidden", "a..b", "a b", "x".repeat(201)]) {
      expect(isSafeSlug(bad as string)).toBe(false);
    }
  });
});

describe("resolveLocalPdfPath", () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), "std-pdf-"));
    writeFileSync(path.join(dir, "MSZ_EN_1990.pdf"), "%PDF-1.4 test");
    mkdirSync(path.join(dir, "MSZ_EN_1991.pdf")); // könyvtár, nem fájl
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("a létező <slug>.pdf abszolút útját adja", () => {
    expect(resolveLocalPdfPath("MSZ_EN_1990", dir)).toBe(path.join(dir, "MSZ_EN_1990.pdf"));
  });
  it("null, ha nincs ilyen fájl, vagy az nem fájl", () => {
    expect(resolveLocalPdfPath("MSZ_EN_9999", dir)).toBeNull();
    expect(resolveLocalPdfPath("MSZ_EN_1991", dir)).toBeNull();
  });
  it("null, ha a slug nem biztonságos", () => {
    expect(resolveLocalPdfPath("../MSZ_EN_1990", dir)).toBeNull();
    expect(resolveLocalPdfPath(null, dir)).toBeNull();
  });
  it("null, ha a fájl egy kifelé mutató szimbolikus link", () => {
    const outside = mkdtempSync(path.join(tmpdir(), "std-pdf-kint-"));
    writeFileSync(path.join(outside, "titok.pdf"), "%PDF");
    symlinkSync(path.join(outside, "titok.pdf"), path.join(dir, "MSZ_EN_LINK.pdf"));
    expect(resolveLocalPdfPath("MSZ_EN_LINK", dir)).toBeNull();
    rmSync(outside, { recursive: true, force: true });
  });
  it("null, ha a könyvtár nem létezik", () => {
    expect(resolveLocalPdfPath("MSZ_EN_1990", path.join(dir, "nincs"))).toBeNull();
  });
});
