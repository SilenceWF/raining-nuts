// Player PINs: a random 4-digit secret per profile (shown to the player as Nick#4821).
// Stored only as a salted scrypt hash inside the profile JSON; never returned by any list/board endpoint.

import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "crypto";
import { exec, run } from "./store";

export interface PinHash { s: string; h: string }
export const PIN_RE = /^\d{4}$/;

export const genPin = () => String(randomInt(0, 10000)).padStart(4, "0");
export const cleanPin = (v: unknown): string => (typeof v === "string" && PIN_RE.test(v.trim()) ? v.trim() : "");

const derive = (pin: string, salt: string) => scryptSync(pin, salt, 16, { N: 1024, r: 8, p: 1 });
export function hashPin(pin: string): PinHash {
  const s = randomBytes(8).toString("hex");
  return { s, h: derive(pin, s).toString("hex") };
}
export function checkPin(pin: string, ph: PinHash): boolean {
  if (!PIN_RE.test(pin)) return false;
  const a = derive(pin, ph.s), b = Buffer.from(ph.h, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

// ── brute-force guard: a few wrong tries per nickname (and a looser cap per IP) → locked for a while ──
const WINDOW = 600;       // seconds
const MAX_NICK = 5;
const MAX_IP = 40;
const kNick = (key: string) => "nc:pf:" + key;
const kIp = (ip: string) => "nc:pfi:" + ip;

async function failCounts(key: string, ip: string): Promise<[number, number]> {
  const [n, i] = (await exec([["GET", kNick(key)], ["GET", kIp(ip)]])) as (string | null)[];
  return [Number(n) || 0, Number(i) || 0];
}
async function noteFail(key: string, ip: string) {
  await exec([["INCR", kNick(key)], ["EXPIRE", kNick(key), WINDOW], ["INCR", kIp(ip)], ["EXPIRE", kIp(ip), WINDOW]]);
}

export type AuthResult = "ok" | "bad" | "locked";
/** Checks a PIN for a profile that has one, counting failures (one Redis round trip on the happy path). */
export async function authenticate(key: string, ph: PinHash, pin: string, ip: string): Promise<AuthResult> {
  const [n, i] = await failCounts(key, ip);
  if (n >= MAX_NICK || i >= MAX_IP) return "locked";
  if (pin && checkPin(pin, ph)) { if (n > 0) await run(["DEL", kNick(key)]); return "ok"; }
  await noteFail(key, ip);
  return "bad";
}

export const clientIp = (req: Request) =>
  (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
