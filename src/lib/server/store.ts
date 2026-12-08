// Leaderboard storage.
//  • Production: Upstash Redis through its REST API (works on Vercel Edge/Node, no extra deps).
//  • Local dev / no env vars: in-memory fallback (resets on restart – fine for testing).
//
// Data model
//   ZSET  nc:lb        member = nickname key (lowercase)   score = score + tiny time-based tie-break
//   HASH  nc:profiles  field  = nickname key               value = JSON {nick, avatar}

export interface Entry { rank: number; nick: string; avatar: string | null; score: number; key: string }
export interface ProfileInfo { nick: string; avatar: string | null; best: number | null; place: number | null }
export interface SubmitResult {
  place: number;          // place of the player's BEST score on the board
  best: number;           // player's best score (after this submit)
  personalBest: boolean;  // true if this run replaced the previous best
  total: number;          // players on the board
  top: Entry[];
  storage: "redis" | "memory";
  persistent: boolean;    // false → scores live in server memory only and WILL be lost
}

const LB = "nc:lb";
const PROF = "nc:profiles";
const TIE_BASE = 4e12;

const composite = (score: number, ts: number) => score + (TIE_BASE - ts) / 1e13; // earlier = slightly higher
const scoreOf = (c: number) => Math.floor(c);

export const keyOf = (nick: string) => nick.normalize("NFKC").trim().toLowerCase();

// ───────────────────────── Redis (Upstash REST) ─────────────────────────
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
export const hasRedis = !!(URL_ && TOKEN);
/** On Vercel the in-memory fallback is wiped on every cold start / per instance, so it is NOT permanent. */
export const persistent = hasRedis;

async function redis(cmds: (string | number)[][]): Promise<unknown[]> {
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

async function redisTop(n: number): Promise<Entry[]> {
  const [flat] = (await redis([["ZRANGE", LB, 0, n - 1, "REV", "WITHSCORES"]])) as [string[]];
  const keys: string[] = [], scores: number[] = [];
  for (let i = 0; i < (flat?.length ?? 0); i += 2) { keys.push(flat[i]); scores.push(scoreOf(parseFloat(flat[i + 1]))); }
  if (!keys.length) return [];
  const [profs] = (await redis([["HMGET", PROF, ...keys]])) as [(string | null)[]];
  return keys.map((k, i) => {
    let p: { nick?: string; avatar?: string | null } = {};
    try { p = JSON.parse(profs[i] ?? "{}"); } catch { /* ignore */ }
    return { rank: i + 1, key: k, nick: p.nick ?? k, avatar: p.avatar ?? null, score: scores[i] };
  });
}

async function redisSubmit(nick: string, avatar: string | null, score: number): Promise<SubmitResult> {
  const key = keyOf(nick);
  const [prevRaw] = (await redis([["ZSCORE", LB, key]])) as [string | null];
  const prev = prevRaw == null ? null : scoreOf(parseFloat(prevRaw));
  const personalBest = prev === null || score > prev;
  const best = personalBest ? score : (prev as number);
  const writes: (string | number)[][] = [["HSET", PROF, key, JSON.stringify({ nick, avatar })]];
  if (personalBest) writes.push(["ZADD", LB, composite(score, Date.now()), key]);
  await redis(writes);
  const [higher, total] = (await redis([["ZCOUNT", LB, String(best + 1), "+inf"], ["ZCARD", LB]])) as [number, number];
  return { place: higher + 1, best, personalBest, total, top: await redisTop(10), storage: "redis", persistent: true };
}

// ───────────────────────── In-memory fallback ─────────────────────────
interface Mem { players: Map<string, { nick: string; avatar: string | null; comp: number }>; kv?: Map<string, Record<string, string>>; fails?: { n: number; until: number } }
const g = globalThis as unknown as { __ncMem?: Mem };
const mem: Mem = (g.__ncMem ??= { players: new Map() });
mem.kv ??= new Map();

function memTop(n: number): Entry[] {
  return [...mem.players.entries()]
    .sort((a, b) => b[1].comp - a[1].comp)
    .slice(0, n)
    .map(([k, v], i) => ({ rank: i + 1, key: k, nick: v.nick, avatar: v.avatar, score: scoreOf(v.comp) }));
}
function memSubmit(nick: string, avatar: string | null, score: number): SubmitResult {
  const key = keyOf(nick);
  const cur = mem.players.get(key);
  const prev = cur ? scoreOf(cur.comp) : null;
  const personalBest = prev === null || score > prev;
  if (personalBest) mem.players.set(key, { nick, avatar, comp: composite(score, Date.now()) });
  else if (cur) mem.players.set(key, { ...cur, nick, avatar });
  const best = personalBest ? score : (prev as number);
  const higher = [...mem.players.values()].filter((p) => scoreOf(p.comp) > best).length;
  return { place: higher + 1, best, personalBest, total: mem.players.size, top: memTop(10), storage: "memory", persistent: false };
}

async function redisProfile(nick: string): Promise<ProfileInfo | null> {
  const key = keyOf(nick);
  const [raw, sc] = (await redis([["HGET", PROF, key], ["ZSCORE", LB, key]])) as [string | null, string | null];
  if (!raw && sc == null) return null;
  let p: { nick?: string; avatar?: string | null } = {};
  try { p = JSON.parse(raw ?? "{}"); } catch { /* ignore */ }
  const best = sc == null ? null : scoreOf(parseFloat(sc));
  let place: number | null = null;
  if (best !== null) { const [higher] = (await redis([["ZCOUNT", LB, String(best + 1), "+inf"]])) as [number]; place = higher + 1; }
  return { nick: p.nick ?? nick, avatar: p.avatar ?? null, best, place };
}
function memProfile(nick: string): ProfileInfo | null {
  const cur = mem.players.get(keyOf(nick));
  if (!cur) return null;
  const best = scoreOf(cur.comp);
  return { nick: cur.nick, avatar: cur.avatar, best, place: [...mem.players.values()].filter((p) => scoreOf(p.comp) > best).length + 1 };
}

// ───────────────────────── public API ─────────────────────────
export async function getTop(n = 10): Promise<{ top: Entry[]; total: number; storage: "redis" | "memory"; persistent: boolean }> {
  if (hasRedis) {
    const [top, [total]] = await Promise.all([redisTop(n), redis([["ZCARD", LB]])]);
    return { top, total: Number(total) || 0, storage: "redis", persistent: true };
  }
  return { top: memTop(n), total: mem.players.size, storage: "memory", persistent: false };
}

export async function submitScore(nick: string, avatar: string | null, score: number): Promise<SubmitResult> {
  return hasRedis ? redisSubmit(nick, avatar, score) : memSubmit(nick, avatar, score);
}

export async function getProfile(nick: string): Promise<ProfileInfo | null> {
  return hasRedis ? redisProfile(nick) : memProfile(nick);
}

// ───────────────────────── admin helpers ─────────────────────────
// Small hashes used for admin credentials (nc:admin) and event settings (nc:settings).
export async function hgetall(name: string): Promise<Record<string, string>> {
  if (!hasRedis) return { ...(mem.kv!.get(name) ?? {}) };
  const [flat] = (await redis([["HGETALL", name]])) as [string[] | null];
  const out: Record<string, string> = {};
  for (let i = 0; i < (flat?.length ?? 0); i += 2) out[flat![i]] = flat![i + 1];
  return out;
}
export async function hset(name: string, obj: Record<string, string>) {
  if (!hasRedis) { mem.kv!.set(name, { ...(mem.kv!.get(name) ?? {}), ...obj }); return; }
  await redis([["HSET", name, ...Object.entries(obj).flat()]]);
}
export async function removePlayer(key: string) {
  if (!hasRedis) { mem.players.delete(key); return; }
  await redis([["ZREM", LB, key], ["HDEL", PROF, key]]);
}
/** wipe every score + profile (the admin account and settings are kept) */
export async function resetBoard() {
  if (!hasRedis) { mem.players.clear(); return; }
  await redis([["DEL", LB], ["DEL", PROF]]);
}
/** login brute-force guard: returns the number of failures in the current 5-minute window */
export async function bumpFail(): Promise<number> {
  if (!hasRedis) {
    const now = Date.now(), f = mem.fails;
    mem.fails = !f || f.until < now ? { n: 1, until: now + 300_000 } : { n: f.n + 1, until: f.until };
    return mem.fails.n;
  }
  const [n] = (await redis([["INCR", "nc:admin:fails"], ["EXPIRE", "nc:admin:fails", 300]])) as [number];
  return Number(n);
}
export async function failCount(): Promise<number> {
  if (!hasRedis) { const f = mem.fails; return f && f.until > Date.now() ? f.n : 0; }
  const [n] = (await redis([["GET", "nc:admin:fails"]])) as [string | null];
  return Number(n) || 0;
}
export async function clearFails() {
  if (!hasRedis) { mem.fails = undefined; return; }
  await redis([["DEL", "nc:admin:fails"]]);
}
