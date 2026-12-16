import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  ADMIN_USER, COOKIE, SESSION_SECONDS, checkToken, getSettings, isConfigured, makeToken, passwordProblem,
  saveSettings, setPassword, verifyPassword,
} from "@/lib/server/admin";
import { bumpFail, clearFails, failCount, persistent } from "@/lib/server/store";
import {
  advance, backPhase, getComp, listPlayers, previewFinalists, adminResetPin, removePlayer, resetEverything, resetScores, saveComp, setPlayerGroup, shuffleTeams,
} from "@/lib/server/competition";
import { isGroup } from "@/game/config";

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
    const [players, settings, comp, preview] = await Promise.all([listPlayers(), getSettings(), getComp(), previewFinalists()]);
    return json({ ...base, players: players.slice(0, 600), total: players.length, settings, comp, preview });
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
      case "resetPin": {
        if (typeof b.key !== "string" || !b.key) return json({ error: "key required" }, 400);
        const pin = await adminResetPin(b.key);
        return pin ? json({ ok: true, pin }) : json({ error: "unknown player" }, 404);
      }
      case "resetBoard":
        if (b.confirm !== "RESET") return json({ error: 'Type RESET to confirm.' }, 400);
        await resetEverything();
        return json({ ok: true });
      case "resetScores":
        if (b.confirm !== "RESET") return json({ error: 'Type RESET to confirm.' }, 400);
        await resetScores();
        return json({ ok: true });
      case "saveCompetition":
        return json({ ok: true, comp: await saveComp((b.comp ?? {}) as Record<string, unknown>) });
      case "startCompetition": case "startFinal": case "endFinal": {
        const r = await advance(action, b.fresh === true);
        return r.ok ? json(r) : json({ error: r.error }, 409);
      }
      case "backPhase": {
        const r = await backPhase();
        return r.ok ? json(r) : json({ error: r.error }, 409);
      }
      case "setGroup":
        if (typeof b.key !== "string" || !isGroup(b.group)) return json({ error: "key and team required" }, 400);
        return (await setPlayerGroup(b.key, b.group)) ? json({ ok: true }) : json({ error: "unknown player" }, 404);
      case "shuffleTeams":
        if ((await getComp()).phase !== "open") return json({ error: "Teams are locked." }, 409);
        await shuffleTeams();
        return json({ ok: true });
      default:
        return json({ error: "unknown action" }, 400);
    }
  } catch {
    return json({ error: "storage unavailable" }, 503);
  }
}
