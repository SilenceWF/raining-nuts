import { NextResponse } from "next/server";
import { getSettings } from "@/lib/server/admin";
import { getComp } from "@/lib/server/competition";

export const dynamic = "force-dynamic";

/** Public event settings (only what the guests' screens need). */
export async function GET() {
  try {
    const [s, c] = await Promise.all([getSettings(), getComp()]);
    return NextResponse.json({ prize: { enabled: s.prizeOn, en: s.prizeEn, el: s.prizeEl }, phase: c.phase }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ prize: { enabled: false, en: "", el: "" } }, { headers: { "Cache-Control": "no-store" } });
  }
}
