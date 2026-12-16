import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHmac } from "node:crypto";
import { promisify } from "node:util";
import { hgetall, hset } from "./store";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const ADMIN_USER = "ThisIsNuts";
export const COOKIE = "nc_admin";
export const SESSION_SECONDS = 12 * 3600;
const ADMIN = "nc:admin";
const SETTINGS = "nc:settings";

export interface Settings { prizeOn: boolean; prizeEn: string; prizeEl: string }
export const DEFAULT_SETTINGS: Settings = {
  prizeOn: false,
  prizeEn: "The final top 3 win a Dryfo gift box!",
  prizeEl: "Οι 3 πρώτοι του τελικού κερδίζουν ένα Dryfo gift box!",
};

// ── password ────────────────────────────────────────────────
export async function isConfigured(): Promise<boolean> {
  const a = await hgetall(ADMIN);
  return !!(a.hash && a.salt && a.secret);
}

/** Stores a new password (random salt, scrypt) and rotates the session secret – every old session dies. */
export async function setPassword(pw: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(pw, salt, 64);
  await hset(ADMIN, { salt: salt.toString("hex"), hash: hash.toString("hex"), secret: randomBytes(32).toString("hex") });
}

export async function verifyPassword(pw: string): Promise<boolean> {
  const a = await hgetall(ADMIN);
  if (!a.hash || !a.salt) return false;
  const got = await scrypt(pw, Buffer.from(a.salt, "hex"), 64);
  const want = Buffer.from(a.hash, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

export const passwordProblem = (pw: unknown): string | null => {
  if (typeof pw !== "string" || pw.length < 6) return "Password must be at least 6 characters.";
  if (pw.length > 100) return "Password is too long.";
  return null;
};

// ── session cookie: "<expiry>.<hmac>" signed with the secret stored next to the password hash ──
const sign = (secret: string, exp: string) => createHmac("sha256", secret).update("admin:" + exp).digest("hex");

export async function makeToken(): Promise<string> {
  const a = await hgetall(ADMIN);
  const exp = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
  return `${exp}.${sign(a.secret, exp)}`;
}

export async function checkToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  const a = await hgetall(ADMIN);
  if (!a.secret) return false;
  const want = Buffer.from(sign(a.secret, exp)), got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

// ── event settings (public read, admin write) ───────────────
export async function getSettings(): Promise<Settings> {
  const s = await hgetall(SETTINGS);
  return {
    prizeOn: s.prizeOn === "1",
    prizeEn: s.prizeEn || DEFAULT_SETTINGS.prizeEn,
    prizeEl: s.prizeEl || DEFAULT_SETTINGS.prizeEl,
  };
}

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, max) : "");
export async function saveSettings(input: Partial<Record<keyof Settings, unknown>>) {
  const cur = await getSettings();
  const next: Settings = {
    prizeOn: typeof input.prizeOn === "boolean" ? input.prizeOn : cur.prizeOn,
    prizeEn: clean(input.prizeEn, 120) || cur.prizeEn,
    prizeEl: clean(input.prizeEl, 120) || cur.prizeEl,
  };
  await hset(SETTINGS, { prizeOn: next.prizeOn ? "1" : "0", prizeEn: next.prizeEn, prizeEl: next.prizeEl });
  return next;
}
