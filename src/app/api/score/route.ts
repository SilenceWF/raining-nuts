import { NextResponse } from "next/server";
import { submitRun } from "@/lib/server/competition";
import { cleanAvatar, cleanNick } from "@/lib/server/input";
import { cleanPin, clientIp } from "@/lib/server/pin";
import { MAX_SCORE } from "@/game/config";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  let body: { nickname?: unknown; avatar?: unknown; score?: unknown; group?: unknown; pin?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  const nick = cleanNick(body.nickname);
  if (!nick) return NextResponse.json({ error: "nickname required" }, { status: 400 });

  const score = Number(body.score);
  if (!Number.isInteger(score) || score < 0 || score > MAX_SCORE) {
    return NextResponse.json({ error: "invalid score" }, { status: 400 });
  }
  const avatar = cleanAvatar(body.avatar);
  if (avatar === undefined) return NextResponse.json({ error: "invalid avatar" }, { status: 400 });

  try {
    // the team is only a hint for brand-new profiles – the server decides the board (phase, stored team, finalist, run cap)
    const r = await submitRun(nick, avatar, score, body.group, cleanPin(body.pin), clientIp(req));
    if (!r.ok) return NextResponse.json({ error: r.error, reason: r.reason }, { status: r.status, headers: NO_STORE });
    return NextResponse.json(r.result, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "leaderboard unavailable" }, { status: 503 });
  }
}
