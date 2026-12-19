import { describe, it, expect } from "vitest";
import { buildViewerUrl, parseViewerParams, withViewerPage } from "@shared/viewerLink";

describe("viewer mélylink", () => {
  it("oldalszámmal és kereséssel épít linket, és vissza is olvasható", () => {
    const url = buildViewerUrl({ chunkId: 42, slug: "MSZ_EN_1992_1_1", page: 17, query: "nyírási vasalás & beton" });
    expect(url.startsWith("/viewer?")).toBe(true);
    expect(parseViewerParams(url.slice("/viewer".length))).toEqual({
      chunkId: 42, slug: "MSZ_EN_1992_1_1", page: 17, query: "nyírási vasalás & beton",
    });
  });

  it("érvénytelen vagy hiányzó oldalszámot és üres keresést kihagy", () => {
    expect(buildViewerUrl({ chunkId: 1, slug: "a", page: null, query: "  " })).toBe("/viewer?chunk=1&slug=a");
    expect(buildViewerUrl({ chunkId: 1, slug: "a", page: 0 })).toBe("/viewer?chunk=1&slug=a");
    expect(buildViewerUrl({ chunkId: 1, slug: "a", page: 2.5 })).toBe("/viewer?chunk=1&slug=a");
  });

  it("keresés nélküli, csak oldalszámos link is érvényes", () => {
    expect(parseViewerParams("?chunk=5&slug=MSZ_EN_1990&page=3")).toEqual({ chunkId: 5, slug: "MSZ_EN_1990", page: 3, query: "" });
  });

  it("hiányos linkre null-t ad", () => {
    expect(parseViewerParams("?slug=a&page=3")).toBeNull();
    expect(parseViewerParams("?chunk=abc&slug=a")).toBeNull();
    expect(parseViewerParams("?chunk=5")).toBeNull();
    expect(parseViewerParams("?chunk=-1&slug=a")).toBeNull();
  });

  it("rossz oldalszámot null-ként olvas", () => {
    expect(parseViewerParams("?chunk=5&slug=a&page=x")?.page).toBeNull();
    expect(parseViewerParams("?chunk=5&slug=a&page=0")?.page).toBeNull();
  });

  it("withViewerPage csak a page paramétert cseréli", () => {
    expect(withViewerPage("?chunk=5&slug=a&q=x&page=2", 9)).toBe("?chunk=5&slug=a&q=x&page=9");
    expect(withViewerPage("?chunk=5&slug=a", 4)).toBe("?chunk=5&slug=a&page=4");
    expect(withViewerPage("?chunk=5&page=4", 0)).toBe("?chunk=5");
  });
});
