/**
 * Mélylink a PDF-nézegetőhöz (/viewer): melyik szabvány, melyik oldal, és
 * (opcionálisan) melyik keresés kiemelései.
 *
 *   /viewer?chunk=<chunkId>&slug=<doc-slug>&page=<pdf-oldal>[&q=<keresés>]
 *
 * A `page` a PDF fizikai lapszáma (1-től). Keresés nélkül a nézegető kiemelés
 * nélkül, az adott oldalon nyílik meg.
 */

export interface ViewerLink {
  chunkId: number;
  slug: string;
  page: number | null;
  query: string;
}

function toPositiveInt(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(String(v ?? "").trim());
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function buildViewerUrl(link: { chunkId: number; slug?: string | null; page?: number | null; query?: string | null }): string {
  const params = new URLSearchParams();
  params.set("chunk", String(link.chunkId));
  params.set("slug", link.slug || "");
  const page = toPositiveInt(link.page);
  if (page) params.set("page", String(page));
  const q = (link.query || "").trim();
  if (q) params.set("q", q);
  return `/viewer?${params.toString()}`;
}

/** Null, ha a link hiányos (nincs érvényes chunk vagy slug). */
export function parseViewerParams(search: string): ViewerLink | null {
  const params = new URLSearchParams(search);
  const chunkId = toPositiveInt(params.get("chunk"));
  const slug = (params.get("slug") || "").trim();
  if (!chunkId || !slug) return null;
  return {
    chunkId,
    slug,
    page: toPositiveInt(params.get("page")),
    query: (params.get("q") || "").trim(),
  };
}

/** Az aktuális URL `page` paraméterének cseréje (a többi marad). */
export function withViewerPage(search: string, page: number): string {
  const params = new URLSearchParams(search);
  const p = toPositiveInt(page);
  if (p) params.set("page", String(p));
  else params.delete("page");
  const s = params.toString();
  return s ? `?${s}` : "";
}

/**
 * Melyik oldal van a görgető nézet tetején? `tops[i]` az (i+1). oldal tetejének
 * függőleges pozíciója (növekvő sorrendben). Az az oldal számít aktuálisnak,
 * amelynek a teteje a nézet teteje (+ kis tűrés) fölött van utoljára.
 */
export function pageAtScrollTop(tops: number[], scrollTop: number, tolerance = 4): number {
  if (!tops.length) return 1;
  let page = 1;
  for (let i = 0; i < tops.length; i++) {
    if (tops[i] <= scrollTop + tolerance) page = i + 1;
    else break;
  }
  return page;
}
