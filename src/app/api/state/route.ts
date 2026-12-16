import { NextResponse } from "next/server";
import { getState } from "@/lib/server/competition";
import { cleanNick } from "@/lib/server/input";

export const dynamic = "force-dynamic";

/** Phase + this player's team, runs left and whether they may play right now. Never 404s (unknown players get `registered: false`). */
export async function GET(req: Request) {
  const nick = cleanNick(new URL(req.url).searchParams.get("nick"));
  try {
    return NextResponse.json(await getState(nick || null), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
