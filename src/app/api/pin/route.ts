import { NextResponse } from "next/server";
import { changePin } from "@/lib/server/competition";
import { cleanNick } from "@/lib/server/input";
import { cleanPin, clientIp } from "@/lib/server/pin";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

/** Change the PIN: `newPin` = a chosen 4-digit PIN, or omit it for a fresh random one. Needs the current `pin`. */
export async function POST(req: Request) {
  let body: { nickname?: unknown; pin?: unknown; newPin?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  const nick = cleanNick(body.nickname);
  if (!nick) return NextResponse.json({ error: "nickname required" }, { status: 400 });
  const wantsCustom = body.newPin !== undefined && body.newPin !== null && body.newPin !== "";
  const next = wantsCustom ? cleanPin(body.newPin) : null;
  if (wantsCustom && !next) return NextResponse.json({ error: "The PIN is 4 digits.", code: "pin" }, { status: 400 });
  try {
    const r = await changePin(nick, cleanPin(body.pin), next, clientIp(req));
    if (!r.ok) return NextResponse.json({ error: r.error, code: r.code }, { status: r.status, headers: NO_STORE });
    return NextResponse.json({ pin: r.pin }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
