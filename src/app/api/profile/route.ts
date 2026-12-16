import { NextResponse } from "next/server";
import { playerState, registerProfile } from "@/lib/server/competition";
import { cleanAvatar, cleanNick } from "@/lib/server/input";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

/** Sync mode: look a player up by nickname so they can continue on a new phone without re-creating their profile. */
export async function GET(req: Request) {
  const nick = cleanNick(new URL(req.url).searchParams.get("nick"));
  if (!nick) return NextResponse.json({ error: "nickname required" }, { status: 400 });
  try {
    const s = await playerState(nick);
    if (!s.registered && s.best === null) return NextResponse.json({ error: "not found" }, { status: 404, headers: NO_STORE });
    return NextResponse.json({ nick: s.nick, avatar: s.avatar, best: s.best, place: s.place, group: s.group }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}

/** Creates or updates a profile (nickname, selfie, team). The team is locked once the competition has started. */
export async function POST(req: Request) {
  let body: { nickname?: unknown; avatar?: unknown; group?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  const nick = cleanNick(body.nickname);
  if (!nick) return NextResponse.json({ error: "nickname required" }, { status: 400 });
  const avatar = cleanAvatar(body.avatar);
  if (avatar === undefined) return NextResponse.json({ error: "invalid avatar" }, { status: 400 });
  try {
    const r = await registerProfile(nick, avatar, body.group);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status, headers: NO_STORE });
    return NextResponse.json(r.state, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
