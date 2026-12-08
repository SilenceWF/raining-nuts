import { NextResponse } from "next/server";
import { getTop } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getTop(10);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "leaderboard unavailable" }, { status: 503 });
  }
}
