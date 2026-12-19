/**
 * Belépés, kilépés és admin által felvett felhasználó valódi MySQL-en, a
 * drizzle-adapterrel. Csak akkor fut, ha az `AUTH_MYSQL_TEST_URL` egy eldobható,
 * migrált tesztadatbázisra mutat (pl. mysql://cc:cc@127.0.0.1:3306/cc_test).
 * FIGYELEM: a teszt üríti a users, session és verification táblát.
 */

import { describe, expect, it } from "vitest";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/mysql2";
import { createAuthOptions } from "./_core/auth";
import * as schema from "../drizzle/schema";

const url = process.env.AUTH_MYSQL_TEST_URL;
const BASE = "http://localhost:3000";
const EMAIL = "teszt@example.test";

describe.skipIf(!url)("better-auth valódi MySQL-en", () => {
  it("belépési link → belépés → kilépés", async () => {
    const db = drizzle(url!);
    await db.delete(schema.sessions);
    await db.delete(schema.verifications);
    await db.delete(schema.users);
    // Ahogy az admin.createUser veszi fel: közvetlenül a users táblába.
    await db.insert(schema.users).values({ email: EMAIL, name: "Teszt", role: "user", loginMethod: "magic-link" });

    let link = "";
    const auth = betterAuth(
      createAuthOptions({
        database: drizzleAdapter(db, {
          provider: "mysql",
          schema: {
            user: schema.users,
            session: schema.sessions,
            account: schema.accounts,
            verification: schema.verifications,
          },
          usePlural: false,
        }),
        secret: "teszt-titok-teszt-titok-teszt-titok",
        baseURL: BASE,
        minMagicLinkMs: 0,
      }),
    );
    const prevKey = process.env.RESEND_API_KEY;
    delete process.env.RESEND_API_KEY;
    const info = console.info;
    console.info = (msg: string) => {
      link = /(https?:\/\/\S+)/.exec(msg)?.[1] ?? link;
    };
    try {
      const res = await auth.handler(
        new Request(`${BASE}/api/auth/sign-in/magic-link`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: BASE },
          body: JSON.stringify({ email: EMAIL, callbackURL: "/search" }),
        }),
      );
      expect(res.status).toBe(200);
    } finally {
      console.info = info;
      if (prevKey !== undefined) process.env.RESEND_API_KEY = prevKey;
    }
    expect(link).not.toBe("");

    const verify = await auth.handler(new Request(link));
    expect(verify.status).toBe(302);
    const cookie = verify.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
    expect(session?.user.email).toBe(EMAIL);

    const out = await auth.handler(
      new Request(`${BASE}/api/auth/sign-out`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: BASE, cookie },
      }),
    );
    expect(out.status).toBe(200);
    expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
    expect(await db.select().from(schema.users)).toHaveLength(1);
  });
});
