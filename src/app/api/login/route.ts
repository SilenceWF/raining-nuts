import { NextResponse } from "next/server";
import { loginProfile } from "@/lib/server/competition";
import { cleanNick } from "@/lib/server/input";
import { cleanPin, clientIp } from "@/lib/server/pin";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

/** "I already play" on a new phone: nickname + PIN → the stored profile. Wrong PINs are rate-limited. */
export async function POST(req: Request) {
  let body: { nickname?: unknown; pin?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  const nick = cleanNick(body.nickname);
  if (!nick) return NextResponse.json({ error: "nickname required" }, { status: 400 });
  try {
    const r = await loginProfile(nick, cleanPin(body.pin), clientIp(req));
    if (!r.ok) return NextResponse.json({ error: r.error, code: r.code }, { status: r.status, headers: NO_STORE });
    return NextResponse.json({ ...r.info, pin: r.pin }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
