// The setup wizard. It is only reachable through Cloudflare Access: the first
// identity that Access vouches for claims the admin account, which is one row
// in D1. Until the row exists every visit to the dashboard is sent to /setup.
// Without Access (password mode, or Access not configured) the wizard is closed,
// never open.

import { authenticatedAccessIdentity, accessAuthConfigurationState } from "./access-auth";
import { dashboardAuthMode, type DashboardAuthEnv } from "./auth";

export const SETUP_PATH = "/setup";
const NO_STORE = { "cache-control": "no-store" };

export interface AdminAccount {
  email: string;
  sub: string;
  claimed_at: string;
}

export type SetupState =
  | { state: "closed"; reason: "access_required" }
  | { state: "unclaimed"; email: string }
  | { state: "admin"; email: string; claimedAt: string }
  | { state: "other"; email: string };

export async function adminAccount(db: D1Database): Promise<AdminAccount | null> {
  return db
    .prepare("SELECT email, sub, claimed_at FROM admin_account WHERE id = 1")
    .first<AdminAccount>();
}

/** True when the wizard must still run. A database error never forces a redirect. */
export async function setupPending(db: D1Database, env: DashboardAuthEnv): Promise<boolean> {
  if (dashboardAuthMode(env) !== "access") return false;
  try {
    return (await adminAccount(db)) === null;
  } catch {
    return false;
  }
}

export async function setupState(
  request: Request,
  env: DashboardAuthEnv & { DB: D1Database },
): Promise<SetupState> {
  if (dashboardAuthMode(env) !== "access" || accessAuthConfigurationState(env) !== "ready") {
    return { state: "closed", reason: "access_required" };
  }
  const identity = await authenticatedAccessIdentity(request, env);
  if (!identity) return { state: "closed", reason: "access_required" };
  const admin = await adminAccount(env.DB);
  if (!admin) return { state: "unclaimed", email: identity.email };
  return admin.sub === identity.sub
    ? { state: "admin", email: admin.email, claimedAt: admin.claimed_at }
    : { state: "other", email: identity.email };
}

/** Answers /api/setup routes. The caller has already authenticated the request. */
export async function setupApiRoute(
  request: Request,
  url: URL,
  env: DashboardAuthEnv & { DB: D1Database },
): Promise<Response | null> {
  if (url.pathname === "/api/setup" && request.method === "GET") {
    return Response.json(await setupState(request, env), { headers: NO_STORE });
  }

  if (url.pathname === "/api/setup/claim" && request.method === "POST") {
    const current = await setupState(request, env);
    if (current.state === "closed") return refuse(403, "Setup requires Cloudflare Access.");
    if (current.state !== "unclaimed") return refuse(409, "An admin already exists.");
    const identity = await authenticatedAccessIdentity(request, env);
    if (!identity) return refuse(403, "Setup requires Cloudflare Access.");
    // The primary key makes the claim atomic: a second concurrent claim changes nothing.
    await env.DB
      .prepare(
        "INSERT OR IGNORE INTO admin_account (id, email, sub, claimed_at) VALUES (1, ?, ?, ?)",
      )
      .bind(identity.email, identity.sub, new Date().toISOString())
      .run();
    return Response.json(await setupState(request, env), { headers: NO_STORE });
  }

  if (url.pathname === "/api/setup/reset" && request.method === "POST") {
    const current = await setupState(request, env);
    if (current.state !== "admin") return refuse(403, "Only the admin can run setup again.");
    await env.DB.prepare("DELETE FROM admin_account WHERE id = 1").run();
    return Response.json(await setupState(request, env), { headers: NO_STORE });
  }

  return null;
}

function refuse(status: number, error: string): Response {
  return Response.json({ error }, { status, headers: NO_STORE });
}
