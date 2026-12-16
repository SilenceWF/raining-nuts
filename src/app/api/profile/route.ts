import { NextResponse } from "next/server";
import { registerProfile } from "@/lib/server/competition";
import { cleanAvatar, cleanNick } from "@/lib/server/input";
import { cleanPin, clientIp } from "@/lib/server/pin";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Creates or updates a profile (nickname, selfie, team).
 *  – new nickname → created; the response carries `pin` once (the player must save it)
 *  – existing nickname → the correct `pin` is required (401 wrong, 409 `nickTaken` when none was sent)
 *  – the team is locked once the competition has started (409 `teamLocked`)
 */
export async function POST(req: Request) {
  let body: { nickname?: unknown; avatar?: unknown; group?: unknown; pin?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  const nick = cleanNick(body.nickname);
  if (!nick) return NextResponse.json({ error: "nickname required" }, { status: 400 });
  const avatar = cleanAvatar(body.avatar);
  if (avatar === undefined) return NextResponse.json({ error: "invalid avatar" }, { status: 400 });
  try {
    const r = await registerProfile(nick, avatar, body.group, cleanPin(body.pin), clientIp(req));
    if (!r.ok) return NextResponse.json({ error: r.error, code: r.code }, { status: r.status, headers: NO_STORE });
    return NextResponse.json({ ...r.state, pin: r.pin }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
