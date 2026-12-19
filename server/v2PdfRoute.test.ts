import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

const mocks = vi.hoisted(() => ({
  user: { id: 1 } as unknown,
  row: null as null | { r2Key: string | null; slug: string | null },
  storageGet: vi.fn(),
}));

vi.mock("./_core/context", () => ({
  createContext: async () => ({ user: null }),
  resolveUserFromReq: async () => mocks.user,
}));
vi.mock("./db", () => ({
  getDb: async () => ({ execute: async () => [mocks.row ? [mocks.row] : []] }),
}));
vi.mock("./storage", () => ({ storageGet: mocks.storageGet }));

let server: Server;
let base: string;
let dir: string;
const PDF = "%PDF-1.4 helyi teszt";

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "std-pdf-route-"));
  writeFileSync(path.join(dir, "MSZ_EN_1990.pdf"), PDF);
  process.env.STANDARDS_PDF_DIR = dir;
  const { createApp } = await import("./_core/app");
  const app = await createApp();
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server?.close();
  delete process.env.STANDARDS_PDF_DIR;
  rmSync(dir, { recursive: true, force: true });
});
beforeEach(() => {
  mocks.user = { id: 1 };
  mocks.row = null;
  mocks.storageGet.mockReset();
});

describe("GET /api/v2/pdf/:chunkId", () => {
  it("belépés nélkül 401", async () => {
    mocks.user = null;
    const r = await fetch(`${base}/api/v2/pdf/1`);
    expect(r.status).toBe(401);
  });

  it("érvénytelen azonosítóra 400", async () => {
    expect((await fetch(`${base}/api/v2/pdf/abc`)).status).toBe(400);
  });

  it("a helyi könyvtárból szolgálja ki a PDF-et, R2 nélkül", async () => {
    mocks.row = { r2Key: "standards/MSZ_EN_1990.pdf", slug: "MSZ_EN_1990" };
    const r = await fetch(`${base}/api/v2/pdf/7`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(await r.text()).toBe(PDF);
    expect(mocks.storageGet).not.toHaveBeenCalled();
  });

  it("404, ha nincs helyi fájl és R2-kulcs sem", async () => {
    mocks.row = { r2Key: null, slug: "MSZ_EN_9999" };
    expect((await fetch(`${base}/api/v2/pdf/7`)).status).toBe(404);
    mocks.row = null;
    expect((await fetch(`${base}/api/v2/pdf/7`)).status).toBe(404);
  });

  it("nem biztonságos slugnál nem olvas a könyvtáron kívülről", async () => {
    mocks.row = { r2Key: null, slug: "../MSZ_EN_1990" };
    expect((await fetch(`${base}/api/v2/pdf/7`)).status).toBe(404);
  });

  it("helyi fájl hiányában a régi R2-kulcsra esik vissza (sikeres R2-válasz)", async () => {
    mocks.row = { r2Key: "standards/MSZ_EN_2000.pdf", slug: "MSZ_EN_2000" };
    mocks.storageGet.mockResolvedValue({ url: "https://r2.example.test/standards/MSZ_EN_2000.pdf" });
    const realFetch = globalThis.fetch;
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      if (String(input).startsWith("https://r2.example.test/")) return new Response("%PDF-r2", { status: 200 });
      return realFetch(input as RequestInfo, init);
    });
    try {
      const r = await realFetch(`${base}/api/v2/pdf/7`);
      expect(mocks.storageGet).toHaveBeenCalledWith("standards/MSZ_EN_2000.pdf");
      expect(r.status).toBe(200);
      expect(await r.text()).toBe("%PDF-r2");
    } finally {
      spy.mockRestore();
    }
  });

  it("R2-hiba esetén 502", async () => {
    mocks.row = { r2Key: "standards/MSZ_EN_2000.pdf", slug: "MSZ_EN_2000" };
    mocks.storageGet.mockResolvedValue({ url: "https://r2.example.test/x.pdf" });
    const realFetch = globalThis.fetch;
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      if (String(input).startsWith("https://r2.example.test/")) return new Response("nope", { status: 403 });
      return realFetch(input as RequestInfo, init);
    });
    try {
      expect((await realFetch(`${base}/api/v2/pdf/7`)).status).toBe(502);
    } finally {
      spy.mockRestore();
    }
  });
});
