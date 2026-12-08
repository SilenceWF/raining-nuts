import { NextResponse } from "next/server";
import { submitScore } from "@/lib/server/store";
import { MAX_SCORE, NICK_MAX } from "@/game/config";

export const dynamic = "force-dynamic";

const AVATAR_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_AVATAR = 24_000; // chars – a 128x128 JPEG is ~8k

export async function POST(req: Request) {
  let body: { nickname?: unknown; avatar?: unknown; score?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  const nick = typeof body.nickname === "string"
    ? body.nickname.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, NICK_MAX)
    : "";
  if (!nick) return NextResponse.json({ error: "nickname required" }, { status: 400 });

  const score = Number(body.score);
  if (!Number.isInteger(score) || score < 0 || score > MAX_SCORE) {
    return NextResponse.json({ error: "invalid score" }, { status: 400 });
  }

  let avatar: string | null = null;
  if (typeof body.avatar === "string" && body.avatar) {
    if (body.avatar.length > MAX_AVATAR || !AVATAR_RE.test(body.avatar)) return NextResponse.json({ error: "invalid avatar" }, { status: 400 });
    avatar = body.avatar;
  }

  try {
    const result = await submitScore(nick, avatar, score);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "leaderboard unavailable" }, { status: 503 });
  }
}
