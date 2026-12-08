import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  ADMIN_USER, COOKIE, SESSION_SECONDS, checkToken, getSettings, isConfigured, makeToken, passwordProblem,
  saveSettings, setPassword, verifyPassword,
} from "@/lib/server/admin";
import { bumpFail, clearFails, failCount, getTop, persistent, removePlayer, resetBoard } from "@/lib/server/store";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const MAX_FAILS = 10;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

async function login() {
  const jar = await cookies();
  jar.set(COOKIE, await makeToken(), { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_SECONDS });
}

/** GET → who am I + (when logged in) everything the dashboard shows */
export async function GET() {
  try {
    const configured = await isConfigured();
    const authed = configured && (await checkToken((await cookies()).get(COOKIE)?.value));
    const base = { user: ADMIN_USER, configured, authed, persistent };
    if (!authed) return json(base);
    const [{ top, total }, settings] = await Promise.all([getTop(500), getSettings()]);
    return json({ ...base, players: top, total, settings });
  } catch {
    return json({ error: "storage unavailable" }, 503);
  }
}

export async function POST(req: Request) {
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return json({ error: "bad request" }, 400);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const action = String(b.action ?? "");

  try {
    const configured = await isConfigured();

    // ── no password yet: the first visitor sets it ──
    if (action === "setup") {
      if (configured) return json({ error: "Admin password is already set." }, 409);
      const problem = passwordProblem(b.password);
      if (problem) return json({ error: problem }, 400);
      await setPassword(b.password as string);
      await login();
      return json({ ok: true });
    }

    if (action === "login") {
      if (!configured) return json({ error: "No password set yet." }, 409);
      if ((await failCount()) >= MAX_FAILS) return json({ error: "Too many wrong attempts. Try again in 5 minutes." }, 429);
      if (typeof b.password !== "string" || !(await verifyPassword(b.password))) {
        const n = await bumpFail();
        return json({ error: n >= MAX_FAILS ? "Too many wrong attempts. Try again in 5 minutes." : "Wrong password." }, 401);
      }
      await clearFails();
      await login();
      return json({ ok: true });
    }

    if (action === "logout") {
      (await cookies()).delete(COOKIE);
      return json({ ok: true });
    }

    // ── everything below needs a valid session ──
    if (!configured || !(await checkToken((await cookies()).get(COOKIE)?.value))) return json({ error: "Not logged in." }, 401);

    switch (action) {
      case "changePassword": {
        if (typeof b.current !== "string" || !(await verifyPassword(b.current))) return json({ error: "Current password is wrong." }, 401);
        const problem = passwordProblem(b.next);
        if (problem) return json({ error: problem }, 400);
        await setPassword(b.next as string); // rotates the secret → other sessions end
        await login();
        return json({ ok: true });
      }
      case "saveSettings":
        return json({ ok: true, settings: await saveSettings((b.settings ?? {}) as Record<string, unknown>) });
      case "deletePlayer":
        if (typeof b.key !== "string" || !b.key) return json({ error: "key required" }, 400);
        await removePlayer(b.key);
        return json({ ok: true });
      case "resetBoard":
        if (b.confirm !== "RESET") return json({ error: 'Type RESET to confirm.' }, 400);
        await resetBoard();
        return json({ ok: true });
      default:
        return json({ error: "unknown action" }, 400);
    }
  } catch {
    return json({ error: "storage unavailable" }, 503);
  }
}
