import { NextResponse } from "next/server";
import { getProfile } from "@/lib/server/store";
import { NICK_MAX } from "@/game/config";

export const dynamic = "force-dynamic";

/** Sync mode: look a player up by nickname so they can continue on a new phone without re-creating their profile. */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("nick") ?? "";
  const nick = raw.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, NICK_MAX);
  if (!nick) return NextResponse.json({ error: "nickname required" }, { status: 400 });
  try {
    const p = await getProfile(nick);
    if (!p) return NextResponse.json({ error: "not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json(p, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
