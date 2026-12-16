// Storage layer.
//  • Production: Upstash Redis through its REST API (works on Vercel Edge/Node, no extra deps).
//  • Local dev / no env vars: a tiny in-memory implementation of the SAME handful of Redis commands
//    (resets on restart – fine for testing). All game logic is written once against `exec()`.
//
// Data model
//   ZSET  nc:lb            overall qualifying board  member = nickname key (lowercase)  score = score + tiny time tie-break
//   ZSET  nc:lb:nuts|fruits  the same scores, split per team
//   ZSET  nc:final         final board (finalists only)
//   HASH  nc:profiles      field = nickname key   value = JSON {nick, avatar, group, pin?:{s,h}}  (pin = salted hash, never sent to clients)
//   HASH  nc:finalists     field = nickname key   value = team
//   HASH  nc:att           field = "q:<key>" | "f:<key>"   value = runs played in that phase
//   HASH  nc:settings / nc:admin   see competition.ts / admin.ts

import type { Group } from "@/game/config";
import type { PinHash } from "./pin";

export interface Entry { rank: number; nick: string; avatar: string | null; score: number; key: string; group: Group | null }

export type Cmd = (string | number)[];

export const K = {
  LB: "nc:lb",
  LB_G: { nuts: "nc:lb:nuts", fruits: "nc:lb:fruits" } as Record<Group, string>,
  FINAL: "nc:final",
  PROF: "nc:profiles",
  FINALISTS: "nc:finalists",
  ATT: "nc:att",
  SETTINGS: "nc:settings",
  MIG: "nc:mig:groups",
};

const TIE_BASE = 4e12;
/** earlier = slightly higher */
export const composite = (score: number, ts: number) => score + (TIE_BASE - ts) / 1e13;
export const scoreOf = (c: number) => Math.floor(c);
export const keyOf = (nick: string) => nick.normalize("NFKC").trim().toLowerCase();

// ───────────────────────── Redis (Upstash REST) ─────────────────────────
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
export const hasRedis = !!(URL_ && TOKEN);
/** On Vercel the in-memory fallback is wiped on every cold start / per instance, so it is NOT permanent. */
export const persistent = hasRedis;
export const storageName: "redis" | "memory" = hasRedis ? "redis" : "memory";

async function redis(cmds: Cmd[]): Promise<unknown[]> {
  const res = await fetch(`${URL_}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmds),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`redis ${res.status}`);
  const out = (await res.json()) as { result?: unknown; error?: string }[];
  return out.map((o) => {
    if (o.error) throw new Error(o.error);
    return o.result;
  });
}

// ───────────────────────── in-memory Redis subset ─────────────────────────
interface Db { z: Map<string, Map<string, number>>; h: Map<string, Map<string, string>>; s: Map<string, { v: string; exp: number }> }
const g = globalThis as unknown as { __ncDb?: Db };
const db: Db = (g.__ncDb ??= { z: new Map(), h: new Map(), s: new Map() });

const zset = (k: string) => { let m = db.z.get(k); if (!m) db.z.set(k, (m = new Map())); return m; };
const hash = (k: string) => { let m = db.h.get(k); if (!m) db.h.set(k, (m = new Map())); return m; };
const bound = (v: string | number) => (v === "+inf" ? Infinity : v === "-inf" ? -Infinity : Number(v));

function memCmd(cmd: Cmd): unknown {
  const [op, key, ...a] = cmd as [string, string, ...(string | number)[]];
  switch (op.toUpperCase()) {
    case "ZADD": zset(key).set(String(a[1]), Number(a[0])); return 1;
    case "ZSCORE": { const v = db.z.get(key)?.get(String(a[0])); return v === undefined ? null : String(v); }
    case "ZREM": { const z = db.z.get(key); let n = 0; for (const m of a) if (z?.delete(String(m))) n++; return n; }
    case "ZCARD": return db.z.get(key)?.size ?? 0;
    case "ZCOUNT": {
      const lo = bound(a[0]), hi = bound(a[1]);
      let n = 0; for (const v of db.z.get(key)?.values() ?? []) if (v >= lo && v <= hi) n++;
      return n;
    }
    case "ZRANGE": { // only the form we use: ZRANGE key start stop REV WITHSCORES
      const rows = [...(db.z.get(key) ?? [])].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? 1 : -1));
      const start = Number(a[0]), stop = Number(a[1]);
      const part = rows.slice(start, stop < 0 ? undefined : stop + 1);
      return part.flatMap(([m, s]) => [m, String(s)]);
    }
    case "HSET": { const h = hash(key); let n = 0; for (let i = 0; i < a.length; i += 2) { if (!h.has(String(a[i]))) n++; h.set(String(a[i]), String(a[i + 1])); } return n; }
    case "HGET": return db.h.get(key)?.get(String(a[0])) ?? null;
    case "HMGET": return a.map((f) => db.h.get(key)?.get(String(f)) ?? null);
    case "HGETALL": return [...(db.h.get(key) ?? [])].flat();
    case "HDEL": { const h = db.h.get(key); let n = 0; for (const f of a) if (h?.delete(String(f))) n++; return n; }
    case "HINCRBY": { const h = hash(key); const v = (Number(h.get(String(a[0]))) || 0) + Number(a[1]); h.set(String(a[0]), String(v)); return v; }
    case "DEL": { let n = 0; for (const k of [key, ...a.map(String)]) { if (db.z.delete(k)) n++; if (db.h.delete(k)) n++; if (db.s.delete(k)) n++; } return n; }
    case "GET": { const e = db.s.get(key); if (!e || (e.exp && e.exp < Date.now())) return null; return e.v; }
    case "SET": db.s.set(key, { v: String(a[0]), exp: 0 }); return "OK";
    case "INCR": { const e = db.s.get(key); const live = e && (!e.exp || e.exp > Date.now()); const v = (live ? Number(e!.v) || 0 : 0) + 1; db.s.set(key, { v: String(v), exp: live ? e!.exp : 0 }); return v; }
    case "EXPIRE": { const e = db.s.get(key); if (e && !e.exp) e.exp = Date.now() + Number(a[0]) * 1000; return e ? 1 : 0; }
    default: throw new Error("memory store: unsupported command " + op);
  }
}

/** Runs a pipeline of Redis commands (Upstash in production, in-memory subset locally). */
export async function exec(cmds: Cmd[]): Promise<unknown[]> {
  if (hasRedis) return redis(cmds);
  return cmds.map(memCmd);
}
export async function run<T = unknown>(cmd: Cmd): Promise<T> { return (await exec([cmd]))[0] as T; }

// ───────────────────────── small helpers ─────────────────────────
export async function hgetall(name: string): Promise<Record<string, string>> {
  const flat = (await run<string[] | null>(["HGETALL", name])) ?? [];
  const out: Record<string, string> = {};
  for (let i = 0; i < flat.length; i += 2) out[flat[i]] = flat[i + 1];
  return out;
}
export async function hset(name: string, obj: Record<string, string>) {
  const f = Object.entries(obj).flat();
  if (f.length) await run(["HSET", name, ...f]);
}

export interface Profile { nick: string; avatar: string | null; group: Group | null; pin?: PinHash }
export function parseProfile(raw: string | null | undefined, fallbackNick: string): Profile {
  let p: { nick?: string; avatar?: string | null; group?: string; pin?: { s?: unknown; h?: unknown } } = {};
  try { p = JSON.parse(raw ?? "{}"); } catch { /* ignore */ }
  const pin = p.pin && typeof p.pin.s === "string" && typeof p.pin.h === "string" ? { s: p.pin.s, h: p.pin.h } : undefined;
  return { nick: p.nick ?? fallbackNick, avatar: p.avatar ?? null, group: p.group === "nuts" || p.group === "fruits" ? p.group : null, ...(pin ? { pin } : {}) };
}
export const stringifyProfile = (p: Profile) => JSON.stringify({ nick: p.nick, avatar: p.avatar, group: p.group, ...(p.pin ? { pin: p.pin } : {}) });

export async function getProf(key: string): Promise<Profile | null> {
  const raw = await run<string | null>(["HGET", K.PROF, key]);
  return raw ? parseProfile(raw, key) : null;
}
export async function putProf(key: string, p: Profile) { await run(["HSET", K.PROF, key, stringifyProfile(p)]); }

/** Top `n` of a board with their profiles. Pass n = 0 for "everyone". */
export async function topOf(board: string, n: number, groupFallback?: (key: string) => Group | null): Promise<Entry[]> {
  const flat = (await run<string[]>(["ZRANGE", board, 0, n <= 0 ? -1 : n - 1, "REV", "WITHSCORES"])) ?? [];
  const keys: string[] = [], scores: number[] = [];
  for (let i = 0; i < flat.length; i += 2) { keys.push(flat[i]); scores.push(scoreOf(parseFloat(flat[i + 1]))); }
  if (!keys.length) return [];
  const profs = (await run<(string | null)[]>(["HMGET", K.PROF, ...keys])) ?? [];
  return keys.map((k, i) => {
    const p = parseProfile(profs[i], k);
    return { rank: i + 1, key: k, nick: p.nick, avatar: p.avatar, score: scores[i], group: p.group ?? groupFallback?.(k) ?? null };
  });
}

/** 1-based place of a score on a board (ties share the better place) */
export async function placeOf(board: string, score: number): Promise<number> {
  return Number(await run(["ZCOUNT", board, String(score + 1), "+inf"])) + 1;
}

// ───────────────────────── admin login guard ─────────────────────────
/** login brute-force guard: returns the number of failures in the current 5-minute window */
export async function bumpFail(): Promise<number> {
  const [n] = await exec([["INCR", "nc:admin:fails"], ["EXPIRE", "nc:admin:fails", 300]]);
  return Number(n);
}
export async function failCount(): Promise<number> {
  return Number(await run<string | null>(["GET", "nc:admin:fails"])) || 0;
}
export async function clearFails() { await run(["DEL", "nc:admin:fails"]); }
