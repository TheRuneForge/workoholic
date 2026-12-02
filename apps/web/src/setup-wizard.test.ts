import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { resetAccessCertCacheForTests } from "./access-auth";
import { setupApiRoute, setupPending } from "./setup-wizard";

const TEAM = "yourteam.cloudflareaccess.com";
const AUD = "a".repeat(64);
const KID = "test-kid";
const ACCESS = { CF_ACCESS_TEAM_DOMAIN: TEAM, CF_ACCESS_AUD: AUD };

let keyPair: CryptoKeyPair;

beforeAll(async () => {
  keyPair = (await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const publicJwk = (await crypto.subtle.exportKey("jwk", keyPair.publicKey)) as JsonWebKey;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ keys: [{ ...publicJwk, kid: KID }] })),
  );
});

afterEach(() => resetAccessCertCacheForTests());

function b64url(data: Uint8Array | string): string {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function assertion(sub: string, email: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload = { iss: `https://${TEAM}`, aud: [AUD], email, sub, iat: now, nbf: now, exp: now + 300 };
  const input = `${b64url(JSON.stringify({ alg: "RS256", kid: KID }))}.${b64url(JSON.stringify(payload))}`;
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    keyPair.privateKey,
    new TextEncoder().encode(input),
  );
  return `${input}.${b64url(new Uint8Array(signature))}`;
}

function fakeDb(): D1Database {
  let admin: { email: string; sub: string; claimed_at: string } | null = null;
  return {
    prepare(sql: string) {
      let values: unknown[] = [];
      const statement = {
        bind(...args: unknown[]) {
          values = args;
          return statement;
        },
        async first() {
          return sql.includes("FROM admin_account") ? admin : null;
        },
        async run() {
          if (sql.startsWith("INSERT OR IGNORE") && !admin) {
            admin = { email: String(values[0]), sub: String(values[1]), claimed_at: String(values[2]) };
          } else if (sql.startsWith("DELETE")) {
            admin = null;
          }
          return { success: true };
        },
      };
      return statement;
    },
  } as unknown as D1Database;
}

async function call(
  db: D1Database,
  method: string,
  path: string,
  who: { sub: string; email: string } | null,
  env: object = ACCESS,
) {
  const headers = new Headers();
  if (who) headers.set("cf-access-jwt-assertion", await assertion(who.sub, who.email));
  const request = new Request(`https://workoholic.example.com${path}`, { method, headers });
  const response = await setupApiRoute(request, new URL(request.url), { ...env, DB: db });
  return response ? { status: response.status, body: await response.json<Record<string, unknown>>() } : null;
}

const ALICE = { sub: "alice", email: "alice@example.com" };
const BOB = { sub: "bob", email: "bob@example.com" };

describe("setup wizard", () => {
  it("lets the first Access identity claim admin and nobody else", async () => {
    const db = fakeDb();
    expect(await setupPending(db, ACCESS)).toBe(true);
    expect((await call(db, "GET", "/api/setup", ALICE))?.body).toEqual({
      state: "unclaimed",
      email: "alice@example.com",
    });

    expect((await call(db, "POST", "/api/setup/claim", ALICE))?.body.state).toBe("admin");
    expect(await setupPending(db, ACCESS)).toBe(false);

    expect((await call(db, "POST", "/api/setup/claim", BOB))?.status).toBe(409);
    expect((await call(db, "GET", "/api/setup", BOB))?.body.state).toBe("other");
  });

  it("lets only the admin run the wizard again", async () => {
    const db = fakeDb();
    await call(db, "POST", "/api/setup/claim", ALICE);

    expect((await call(db, "POST", "/api/setup/reset", BOB))?.status).toBe(403);
    expect(await setupPending(db, ACCESS)).toBe(false);

    expect((await call(db, "POST", "/api/setup/reset", ALICE))?.body.state).toBe("unclaimed");
    expect(await setupPending(db, ACCESS)).toBe(true);
  });

  it("stays closed without a valid Access identity", async () => {
    const db = fakeDb();
    expect((await call(db, "GET", "/api/setup", null))?.body).toEqual({
      state: "closed",
      reason: "access_required",
    });
    expect((await call(db, "POST", "/api/setup/claim", null))?.status).toBe(403);
    expect(await setupPending(db, ACCESS)).toBe(true);
  });

  it("is closed in password mode and when Access is not configured", async () => {
    const db = fakeDb();
    const password = { AUTH_MODE: "password", ADMIN_PASSWORD: "x".repeat(20) };
    expect((await call(db, "POST", "/api/setup/claim", ALICE, password))?.status).toBe(403);
    expect((await call(db, "POST", "/api/setup/claim", ALICE, {}))?.status).toBe(403);
    expect(await setupPending(db, password)).toBe(false);
    expect(await setupPending(db, {})).toBe(false);
  });

  it("does not redirect when the database cannot be read", async () => {
    const broken = {
      prepare() {
        throw new Error("no such table: admin_account");
      },
    } as unknown as D1Database;
    expect(await setupPending(broken, ACCESS)).toBe(false);
  });

  it("ignores other routes", async () => {
    expect(await call(fakeDb(), "GET", "/api/dashboard", ALICE)).toBeNull();
  });
});
