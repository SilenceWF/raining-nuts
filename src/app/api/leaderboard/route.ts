import { NextResponse } from "next/server";
import { getBoards } from "@/lib/server/competition";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getBoards(), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "leaderboard unavailable" }, { status: 503 });
  }
}
