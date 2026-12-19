import { describe, it, expect } from "vitest";
import { buildViewerUrl, pageAtScrollTop, parseViewerParams, withViewerPage } from "@shared/viewerLink";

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

describe("pageAtScrollTop", () => {
  // 3 oldal, 1000px magas, 16px réssel
  const tops = [16, 1032, 2048];
  it("a nézet tetején lévő oldalt adja, nem az előtöltött előzőt", () => {
    expect(pageAtScrollTop(tops, 0)).toBe(1);
    expect(pageAtScrollTop(tops, 1032)).toBe(2);
    expect(pageAtScrollTop(tops, 1500)).toBe(2);
    expect(pageAtScrollTop(tops, 2048)).toBe(3);
    expect(pageAtScrollTop(tops, 99999)).toBe(3);
  });
  it("a tűréssel a kiemelésre (−70px) görgetett nézet is a kiemelés oldalát adja", () => {
    expect(pageAtScrollTop(tops, 1032 + 10 - 70, 80)).toBe(2);
  });
  it("üres listára 1", () => {
    expect(pageAtScrollTop([], 500)).toBe(1);
  });
  it("oda-vissza: a mélylink oldala újratöltés után sem csúszik", () => {
    // page=2 linkkel nyitva a 2. oldal tetejére görgetünk → az URL-be ismét 2 kerül
    const link = parseViewerParams("?chunk=1&slug=a&page=2")!;
    const reported = pageAtScrollTop(tops, tops[link.page! - 1], 80);
    expect(withViewerPage("?chunk=1&slug=a&page=2", reported)).toBe("?chunk=1&slug=a&page=2");
  });
});
