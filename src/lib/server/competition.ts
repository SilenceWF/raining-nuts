// Competition logic: teams, phases, run caps, qualifying + final boards.
// Everything here is server-side and authoritative – the client never decides which board a score lands on.

import { Group, GROUPS, isGroup } from "@/game/config";
import { mulberry32 } from "@/game/pool";
import { authenticate, genPin, hashPin, PIN_RE, PinHash } from "./pin";
import {
  composite, Entry, exec, getProf, hgetall, hset, K, keyOf, parseProfile, persistent, placeOf, Profile, putProf, run, scoreOf,
  storageName, stringifyProfile, topOf,
} from "./store";

// ───────────────────────── settings / phase ─────────────────────────
export type Phase = "open" | "qualifying" | "final" | "finished";
export const PHASES: Phase[] = ["open", "qualifying", "final", "finished"];
export interface Comp { phase: Phase; runsQual: number; runsFinal: number; perGroup: number }
export const DEFAULT_COMP: Comp = { phase: "open", runsQual: 3, runsFinal: 3, perGroup: 10 };

const int = (v: unknown, min: number, max: number, d: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};
const parseComp = (s: Record<string, string>): Comp => ({
  phase: (PHASES as string[]).includes(s.phase) ? (s.phase as Phase) : "open",
  runsQual: int(s.runsQual ?? DEFAULT_COMP.runsQual, 0, 99, DEFAULT_COMP.runsQual),
  runsFinal: int(s.runsFinal ?? DEFAULT_COMP.runsFinal, 0, 99, DEFAULT_COMP.runsFinal),
  perGroup: int(s.perGroup ?? DEFAULT_COMP.perGroup, 1, 50, DEFAULT_COMP.perGroup),
});
export async function getComp(): Promise<Comp> { return parseComp(await hgetall(K.SETTINGS)); }

export async function saveComp(input: Partial<Record<keyof Comp, unknown>>): Promise<Comp> {
  const cur = await getComp();
  const next: Comp = {
    ...cur,
    runsQual: input.runsQual === undefined ? cur.runsQual : int(input.runsQual, 0, 99, cur.runsQual),
    runsFinal: input.runsFinal === undefined ? cur.runsFinal : int(input.runsFinal, 0, 99, cur.runsFinal),
    // who qualifies can't change once the final has started
    perGroup: cur.phase === "final" || cur.phase === "finished" || input.perGroup === undefined ? cur.perGroup : int(input.perGroup, 1, 50, cur.perGroup),
  };
  await hset(K.SETTINGS, { runsQual: String(next.runsQual), runsFinal: String(next.runsFinal), perGroup: String(next.perGroup) });
  return next;
}
const setPhase = (phase: Phase) => hset(K.SETTINGS, { phase });

// ───────────────────────── teams ─────────────────────────
/** stable pseudo-random team for profiles that never chose one */
function hashGroup(key: string): Group {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 2 === 0 ? "nuts" : "fruits";
}

function shuffled<T>(arr: T[], rnd: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Splits `keys` between the two teams as evenly as possible (given who is already on each team), in a random order. */
function splitEvenly(keys: string[], have: Record<Group, number>, rnd: () => number): Map<string, Group> {
  const out = new Map<string, Group>();
  const c = { ...have };
  for (const k of shuffled(keys, rnd)) {
    const g: Group = c.nuts < c.fruits ? "nuts" : c.fruits < c.nuts ? "fruits" : rnd() < 0.5 ? "nuts" : "fruits";
    out.set(k, g); c[g]++;
  }
  return out;
}

let migrated = false;
/**
 * One-time migration: players that already played before teams existed get a random team (balanced 50/50),
 * and their scores are copied into the team boards. Deterministic, so two servers racing each other agree.
 */
export async function ensureGroups() {
  if (migrated) return;
  if (await run(["GET", K.MIG])) { migrated = true; return; }
  const raw = await hgetall(K.PROF);
  const profs = new Map<string, Profile>(Object.entries(raw).map(([k, v]) => [k, parseProfile(v, k)]));
  const have: Record<Group, number> = { nuts: 0, fruits: 0 };
  const none: string[] = [];
  for (const [k, p] of profs) { if (p.group) have[p.group]++; else none.push(k); }
  none.sort();
  const rnd = mulberry32(none.length * 7919 + 17);
  const assign = splitEvenly(none, have, rnd);
  const writes: (string | number)[][] = [];
  for (const [k, g] of assign) { const p = profs.get(k)!; p.group = g; writes.push(["HSET", K.PROF, k, stringifyProfile(p)]); }
  const flat = (await run<string[]>(["ZRANGE", K.LB, 0, -1, "REV", "WITHSCORES"])) ?? [];
  for (let i = 0; i < flat.length; i += 2) {
    const g = profs.get(flat[i])?.group;
    if (g) writes.push(["ZADD", K.LB_G[g], flat[i + 1], flat[i]]);
  }
  writes.push(["SET", K.MIG, "1"]);
  await exec(writes);
  migrated = true;
}

async function moveGroup(key: string, from: Group | null, to: Group) {
  const sc = await run<string | null>(["ZSCORE", K.LB, key]);
  const cmds: (string | number)[][] = [];
  for (const g of GROUPS) if (g !== to) cmds.push(["ZREM", K.LB_G[g], key]);
  if (sc != null) cmds.push(["ZADD", K.LB_G[to], sc, key]);
  if (cmds.length && (from !== to || sc != null)) await exec(cmds);
}

// ───────────────────────── player state ─────────────────────────
export type Reason = "notFinalist" | "noRuns" | "closed" | "auth";
export interface PlayerState {
  registered: boolean; nick: string; avatar: string | null;
  group: Group | null;
  /** the profile is protected by a PIN (the PIN itself never leaves the server) */
  hasPin: boolean;
  /** true once the competition has started – the team can no longer be changed */
  locked: boolean;
  best: number | null; place: number | null; groupPlace: number | null;
  finalist: boolean; finalBest: number | null; finalPlace: number | null;
  /** runs left in the current phase (null = unlimited / not counted) */
  runsLeft: number | null;
  canPlay: boolean; reason: Reason | null;
}
export interface StateResponse { phase: Phase; runsQual: number; runsFinal: number; perGroup: number; storage: "redis" | "memory"; persistent: boolean; me: PlayerState | null }

export async function playerState(nick: string, comp?: Comp): Promise<PlayerState> {
  await ensureGroups();
  const c = comp ?? (await getComp());
  const key = keyOf(nick);
  const [raw, sc, fsc, fin, aq, af] = (await exec([
    ["HGET", K.PROF, key], ["ZSCORE", K.LB, key], ["ZSCORE", K.FINAL, key], ["HGET", K.FINALISTS, key],
    ["HGET", K.ATT, "q:" + key], ["HGET", K.ATT, "f:" + key],
  ])) as (string | null)[];
  const prof = raw ? parseProfile(raw, nick) : null;
  const best = sc == null ? null : scoreOf(parseFloat(sc));
  const finalBest = fsc == null ? null : scoreOf(parseFloat(fsc));
  const group = prof?.group ?? null;
  const finalist = fin != null;
  let place: number | null = null, groupPlace: number | null = null, finalPlace: number | null = null;
  const reads: Promise<number>[] = [];
  if (best !== null) { reads.push(placeOf(K.LB, best).then((n) => (place = n))); if (group) reads.push(placeOf(K.LB_G[group], best).then((n) => (groupPlace = n))); }
  if (finalBest !== null) reads.push(placeOf(K.FINAL, finalBest).then((n) => (finalPlace = n)));
  await Promise.all(reads);

  let runsLeft: number | null = null;
  if (c.phase === "qualifying" && c.runsQual > 0) runsLeft = Math.max(0, c.runsQual - (Number(aq) || 0));
  if (c.phase === "final" && c.runsFinal > 0) runsLeft = Math.max(0, c.runsFinal - (Number(af) || 0));
  let reason: Reason | null = null;
  if (c.phase === "finished") reason = "closed";
  else if (c.phase === "final" && !finalist) reason = "notFinalist";
  else if (runsLeft === 0) reason = "noRuns";
  return {
    registered: !!prof, nick: prof?.nick ?? nick, avatar: prof?.avatar ?? null, group, hasPin: !!prof?.pin,
    locked: c.phase !== "open",
    best, place, groupPlace, finalist, finalBest, finalPlace, runsLeft, canPlay: reason === null, reason,
  };
}

export async function getState(nick: string | null): Promise<StateResponse> {
  const comp = await getComp();
  return { ...comp, storage: storageName, persistent, me: nick ? await playerState(nick, comp) : null };
}

export type AuthFail = { ok: false; status: number; error: string; code: "pin" | "nickTaken" | "locked" | "teamLocked" | "notFound" };
export type RegisterOutcome = { ok: true; state: PlayerState; pin?: string } | AuthFail;

const fail = (status: number, code: AuthFail["code"], error: string): AuthFail => ({ ok: false, status, error, code });

/**
 * Creates / updates a profile.
 *  • unknown nickname → created, a PIN is generated and returned ONCE
 *  • nickname with a PIN → the correct PIN is required
 *  • old profile without a PIN → claimed: it gets a PIN now
 * The team can only be changed while the competition hasn't started.
 */
export async function registerProfile(nick: string, avatar: string | null, requested: unknown, pin: string, ip: string): Promise<RegisterOutcome> {
  await ensureGroups();
  const comp = await getComp();
  const key = keyOf(nick);
  const prof = await getProf(key);
  let ph: PinHash | undefined = prof?.pin;
  let issued: string | undefined;
  if (ph) {
    if (!pin) return fail(409, "nickTaken", "That nickname is taken – log in with its PIN.");
    const a = await authenticate(key, ph, pin, ip);
    if (a === "locked") return fail(429, "locked", "Too many wrong PINs – try again in a few minutes.");
    if (a === "bad") return fail(401, "pin", "Wrong PIN.");
  } else {
    issued = genPin(); ph = hashPin(issued);
  }
  const want = isGroup(requested) ? requested : null;
  let group = prof?.group ?? null;
  if (!group) group = want ?? (Math.random() < 0.5 ? "nuts" : "fruits");      // first choice is always allowed
  else if (want && want !== group) {
    if (comp.phase !== "open") return fail(409, "teamLocked", "Teams are locked – the competition has started.");
    group = want;
  }
  await putProf(key, { nick, avatar, group, pin: ph });
  if (prof?.group !== group) await moveGroup(key, prof?.group ?? null, group);
  return { ok: true, state: await playerState(nick, comp), ...(issued ? { pin: issued } : {}) };
}

export interface LoginInfo { nick: string; avatar: string | null; group: Group | null; best: number | null; place: number | null }
export type LoginOutcome = { ok: true; info: LoginInfo; pin?: string } | AuthFail;

/** "I already play": nickname + PIN → the stored profile (an old profile without a PIN is claimed and gets one). */
export async function loginProfile(nick: string, pin: string, ip: string): Promise<LoginOutcome> {
  await ensureGroups();
  const key = keyOf(nick);
  const [prof, sc] = await Promise.all([getProf(key), run<string | null>(["ZSCORE", K.LB, key])]);
  if (!prof && sc == null) return fail(404, "notFound", "No player with that nickname.");
  let ph = prof?.pin, issued: string | undefined;
  if (ph) {
    const a = await authenticate(key, ph, pin, ip);
    if (a === "locked") return fail(429, "locked", "Too many wrong PINs – try again in a few minutes.");
    if (a === "bad") return fail(401, "pin", "Wrong PIN.");
  } else {
    issued = genPin(); ph = hashPin(issued);
    await putProf(key, { nick: prof?.nick ?? nick, avatar: prof?.avatar ?? null, group: prof?.group ?? hashGroup(key), pin: ph });
  }
  const st = await playerState(nick);
  return { ok: true, info: { nick: st.nick, avatar: st.avatar, group: st.group, best: st.best, place: st.place }, ...(issued ? { pin: issued } : {}) };
}

export type PinChangeOutcome = { ok: true; pin: string } | AuthFail;
/** Changes the PIN (needs the current one): a chosen 4-digit PIN, or a fresh random one. */
export async function changePin(nick: string, pin: string, next: string | null, ip: string): Promise<PinChangeOutcome> {
  const key = keyOf(nick);
  const prof = await getProf(key);
  if (!prof) return fail(404, "notFound", "Unknown player.");
  if (!prof.pin) return fail(401, "pin", "Wrong PIN.");
  const a = await authenticate(key, prof.pin, pin, ip);
  if (a === "locked") return fail(429, "locked", "Too many wrong PINs – try again in a few minutes.");
  if (a === "bad") return fail(401, "pin", "Wrong PIN.");
  let np = next;
  if (np !== null && !PIN_RE.test(np)) return fail(400, "pin", "The PIN is 4 digits.");
  if (np === null) { do np = genPin(); while (np === pin); }
  await putProf(key, { ...prof, pin: hashPin(np) });
  return { ok: true, pin: np };
}

/** Admin: a forgotten PIN – issues a new one (returned once so it can be read to the player). */
export async function adminResetPin(key: string): Promise<string | null> {
  const prof = await getProf(key);
  if (!prof) return null;
  const np = genPin();
  await putProf(key, { ...prof, pin: hashPin(np) });
  await run(["DEL", "nc:pf:" + key]);
  return np;
}

// ───────────────────────── submitting a run ─────────────────────────
export interface SubmitResult {
  /** which board this score lives on */
  board: "overall" | "final";
  phase: Phase;
  group: Group;
  place: number;            // place of the player's best on `board`
  best: number;
  personalBest: boolean;
  total: number;            // players on `board`
  top: Entry[];             // top of `board`
  groupPlace: number | null; groupTotal: number | null;
  runsLeft: number | null;
  storage: "redis" | "memory"; persistent: boolean;
}
export type SubmitOutcome = { ok: true; result: SubmitResult } | { ok: false; status: number; error: string; reason: Reason };

export async function submitRun(nick: string, avatar: string | null, score: number, hint: unknown, pin = "", ip = "local"): Promise<SubmitOutcome> {
  await ensureGroups();
  const comp = await getComp();
  const key = keyOf(nick);
  const prof = await getProf(key);
  const group: Group = prof?.group ?? (isGroup(hint) ? hint : hashGroup(key));

  // a protected profile needs its PIN; an old one that hasn't been claimed yet still plays (it is claimed on its owner's next visit)
  if (prof?.pin) {
    const a = await authenticate(key, prof.pin, pin, ip);
    if (a === "locked") return { ok: false, status: 429, error: "Too many wrong PINs.", reason: "auth" };
    if (a === "bad") return { ok: false, status: 401, error: "Wrong PIN.", reason: "auth" };
  }

  if (comp.phase === "finished") return { ok: false, status: 403, error: "The competition is over.", reason: "closed" };
  let finalGroup: Group | null = null;
  if (comp.phase === "final") {
    const f = await run<string | null>(["HGET", K.FINALISTS, key]);
    if (!isGroup(f)) return { ok: false, status: 403, error: "Only the finalists can play now.", reason: "notFinalist" };
    finalGroup = f;
  }

  // run counter (qualifying + final only)
  let runsLeft: number | null = null;
  if (comp.phase === "qualifying" || comp.phase === "final") {
    const f = (comp.phase === "final" ? "f:" : "q:") + key;
    const cap = comp.phase === "final" ? comp.runsFinal : comp.runsQual;
    const used = Number(await run(["HINCRBY", K.ATT, f, 1]));
    if (cap > 0 && used > cap) {
      await run(["HINCRBY", K.ATT, f, -1]);            // a refused run must not use up an attempt
      return { ok: false, status: 403, error: "No runs left.", reason: "noRuns" };
    }
    runsLeft = cap > 0 ? cap - used : null;
  }

  await putProf(key, { nick, avatar, group, ...(prof?.pin ? { pin: prof.pin } : {}) });
  if (!prof?.group) await moveGroup(key, null, group);

  const board = comp.phase === "final" ? K.FINAL : K.LB;
  const prevRaw = await run<string | null>(["ZSCORE", board, key]);
  const prev = prevRaw == null ? null : scoreOf(parseFloat(prevRaw));
  const personalBest = prev === null || score > prev;
  const best = personalBest ? score : (prev as number);
  if (personalBest) {
    const c = composite(score, Date.now());
    const w: (string | number)[][] = [["ZADD", board, c, key]];
    if (board === K.LB) w.push(["ZADD", K.LB_G[group], c, key]);
    await exec(w);
  }
  const isFinal = board === K.FINAL;
  const [place, total, top, gPlace, gTotal] = await Promise.all([
    placeOf(board, best),
    run<number>(["ZCARD", board]),
    topOf(board, isFinal ? 40 : 10),
    isFinal ? Promise.resolve(null) : placeOf(K.LB_G[group], best),
    isFinal ? Promise.resolve(null) : run<number>(["ZCARD", K.LB_G[group]]),
  ]);
  return {
    ok: true,
    result: {
      board: isFinal ? "final" : "overall", phase: comp.phase, group: finalGroup ?? group,
      place, best, personalBest, total: Number(total), top,
      groupPlace: gPlace, groupTotal: gTotal == null ? null : Number(gTotal),
      runsLeft, storage: storageName, persistent,
    },
  };
}

// ───────────────────────── reading the boards ─────────────────────────
export interface TeamBoard { top: Entry[]; total: number; sum: number }
export interface Boards {
  phase: Phase; runsQual: number; runsFinal: number; perGroup: number;
  top: Entry[]; total: number;                          // overall qualifying board (kept for older clients)
  groups: Record<Group, TeamBoard>;
  final: { top: Entry[]; total: number; pending: Entry[] } | null;
  storage: "redis" | "memory"; persistent: boolean;
}

/** One pipeline for every list + one for all the profiles → two round trips no matter how many boards. */
export async function getBoards(): Promise<Boards> {
  await ensureGroups();
  const out = (await exec([
    ["HGETALL", K.SETTINGS],
    ["ZRANGE", K.LB, 0, 9, "REV", "WITHSCORES"], ["ZRANGE", K.LB_G.nuts, 0, 9, "REV", "WITHSCORES"], ["ZRANGE", K.LB_G.fruits, 0, 9, "REV", "WITHSCORES"],
    ["ZCARD", K.LB], ["ZCARD", K.LB_G.nuts], ["ZCARD", K.LB_G.fruits],
    ["ZRANGE", K.FINAL, 0, 39, "REV", "WITHSCORES"], ["ZCARD", K.FINAL], ["HGETALL", K.FINALISTS],
  ])) as unknown[];
  const settings: Record<string, string> = {};
  const sf = (out[0] as string[] | null) ?? [];
  for (let i = 0; i < sf.length; i += 2) settings[sf[i]] = sf[i + 1];
  const comp = parseComp(settings);
  const lists = [out[1], out[2], out[3], out[7]].map((x) => {
    const flat = (x as string[] | null) ?? [], rows: { key: string; score: number }[] = [];
    for (let i = 0; i < flat.length; i += 2) rows.push({ key: flat[i], score: scoreOf(parseFloat(flat[i + 1])) });
    return rows;
  });
  const finalists: Record<string, string> = {};
  const ff = (out[9] as string[] | null) ?? [];
  for (let i = 0; i < ff.length; i += 2) finalists[ff[i]] = ff[i + 1];

  const onFinal = new Set(lists[3].map((r) => r.key));
  const pendingKeys = Object.keys(finalists).filter((k) => !onFinal.has(k));
  const keys = [...new Set([...lists.flat().map((r) => r.key), ...pendingKeys])];
  const raws = keys.length ? ((await run<(string | null)[]>(["HMGET", K.PROF, ...keys])) ?? []) : [];
  const profs = new Map(keys.map((k, i) => [k, parseProfile(raws[i], k)]));
  const mk = (rows: { key: string; score: number }[], fallback?: Group): Entry[] =>
    rows.map((r, i) => {
      const p = profs.get(r.key)!;
      return { rank: i + 1, key: r.key, nick: p.nick, avatar: p.avatar, score: r.score, group: (isGroup(finalists[r.key]) ? (finalists[r.key] as Group) : null) ?? p.group ?? fallback ?? null };
    });
  const team = (rows: { key: string; score: number }[], total: unknown, g: Group): TeamBoard => ({
    top: mk(rows, g), total: Number(total) || 0, sum: rows.reduce((a, r) => a + r.score, 0),
  });
  const showFinal = comp.phase === "final" || comp.phase === "finished";
  return {
    ...comp,
    top: mk(lists[0]), total: Number(out[4]) || 0,
    groups: { nuts: team(lists[1], out[5], "nuts"), fruits: team(lists[2], out[6], "fruits") },
    final: showFinal ? {
      top: mk(lists[3]), total: Number(out[8]) || 0,
      pending: pendingKeys.map((k) => { const p = profs.get(k)!; return { rank: 0, key: k, nick: p.nick, avatar: p.avatar, score: 0, group: isGroup(finalists[k]) ? (finalists[k] as Group) : p.group }; }),
    } : null,
    storage: storageName, persistent,
  };
}

// ───────────────────────── admin operations ─────────────────────────
export interface AdminPlayer {
  key: string; nick: string; avatar: string | null; group: Group | null;
  score: number | null; finalScore: number | null; finalist: boolean; runsQ: number; runsF: number; hasPin: boolean;
}
export async function listPlayers(): Promise<AdminPlayer[]> {
  await ensureGroups();
  const [profs, lb, fin, finalists, att] = await Promise.all([
    hgetall(K.PROF), run<string[]>(["ZRANGE", K.LB, 0, -1, "REV", "WITHSCORES"]), run<string[]>(["ZRANGE", K.FINAL, 0, -1, "REV", "WITHSCORES"]),
    hgetall(K.FINALISTS), hgetall(K.ATT),
  ]);
  const sc = (flat: string[] | null) => { const m = new Map<string, number>(); for (let i = 0; i < (flat?.length ?? 0); i += 2) m.set(flat![i], scoreOf(parseFloat(flat![i + 1]))); return m; };
  const s1 = sc(lb), s2 = sc(fin);
  const rows = Object.entries(profs).map(([key, raw]): AdminPlayer => {
    const p = parseProfile(raw, key);
    return { key, nick: p.nick, avatar: p.avatar, group: p.group, score: s1.get(key) ?? null, finalScore: s2.get(key) ?? null, finalist: key in finalists, runsQ: Number(att["q:" + key]) || 0, runsF: Number(att["f:" + key]) || 0, hasPin: !!p.pin };
  });
  rows.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.nick.localeCompare(b.nick));
  return rows;
}

export async function removePlayer(key: string) {
  await exec([
    ["ZREM", K.LB, key], ["ZREM", K.LB_G.nuts, key], ["ZREM", K.LB_G.fruits, key], ["ZREM", K.FINAL, key],
    ["HDEL", K.PROF, key], ["HDEL", K.FINALISTS, key], ["HDEL", K.ATT, "q:" + key, "f:" + key],
  ]);
}

/** Clears every score / run counter / finalist and goes back to `open`. Players and their teams are kept. */
export async function resetScores() {
  await exec([["DEL", K.LB], ["DEL", K.LB_G.nuts], ["DEL", K.LB_G.fruits], ["DEL", K.FINAL], ["DEL", K.FINALISTS], ["DEL", K.ATT]]);
  await setPhase("open");
}
/** Wipes everything (players too). The admin account and prize settings stay. */
export async function resetEverything() {
  await resetScores();
  await run(["DEL", K.PROF]);
}

export async function setPlayerGroup(key: string, group: Group): Promise<boolean> {
  const p = await getProf(key);
  if (!p) return false;
  await putProf(key, { ...p, group });
  await moveGroup(key, p.group, group);
  // keep a finalist's snapshot in sync (admin override)
  if (await run(["HGET", K.FINALISTS, key])) await run(["HSET", K.FINALISTS, key, group]);
  return true;
}

/** Random, exactly-even re-split of every player (only before the competition starts). */
export async function shuffleTeams() {
  const profs = Object.entries(await hgetall(K.PROF)).map(([k, v]) => [k, parseProfile(v, k)] as const);
  const assign = splitEvenly(profs.map(([k]) => k), { nuts: 0, fruits: 0 }, Math.random);
  const cmds: (string | number)[][] = [["DEL", K.LB_G.nuts], ["DEL", K.LB_G.fruits]];
  const lb = (await run<string[]>(["ZRANGE", K.LB, 0, -1, "REV", "WITHSCORES"])) ?? [];
  for (const [k, p] of profs) cmds.push(["HSET", K.PROF, k, stringifyProfile({ ...p, group: assign.get(k)! })]);
  for (let i = 0; i < lb.length; i += 2) { const g = assign.get(lb[i]); if (g) cmds.push(["ZADD", K.LB_G[g], lb[i + 1], lb[i]]); }
  await exec(cmds);
}

export async function previewFinalists(): Promise<Record<Group, Entry[]>> {
  const { perGroup } = await getComp();
  const [nuts, fruits] = await Promise.all([topOf(K.LB_G.nuts, perGroup), topOf(K.LB_G.fruits, perGroup)]);
  return { nuts, fruits };
}

export type PhaseOutcome = { ok: true; phase: Phase } | { ok: false; error: string };

/** Moves the event forward. `fresh` (final only): re-pick the finalists and clear the final board. */
export async function advance(action: "startCompetition" | "startFinal" | "endFinal", fresh = false): Promise<PhaseOutcome> {
  const comp = await getComp();
  if (action === "startCompetition") {
    if (comp.phase !== "open") return { ok: false, error: "The competition has already started." };
    await ensureGroups();
    await setPhase("qualifying");
    return { ok: true, phase: "qualifying" };
  }
  if (action === "startFinal") {
    if (comp.phase !== "qualifying") return { ok: false, error: "Start the competition first (part 1 must be running)." };
    const existing = Object.keys(await hgetall(K.FINALISTS)).length;
    if (!existing || fresh) {
      const p = await previewFinalists();
      const all = [...p.nuts, ...p.fruits];
      if (!all.length) return { ok: false, error: "Nobody has a score yet." };
      await exec([["DEL", K.FINAL], ["DEL", K.FINALISTS], ["HSET", K.FINALISTS, ...all.flatMap((e) => [e.key, e.group ?? "nuts"])]]);
    }
    await setPhase("final");
    return { ok: true, phase: "final" };
  }
  if (comp.phase !== "final") return { ok: false, error: "The final isn't running." };
  await setPhase("finished");
  return { ok: true, phase: "finished" };
}

export async function backPhase(): Promise<PhaseOutcome> {
  const comp = await getComp();
  const prev: Partial<Record<Phase, Phase>> = { qualifying: "open", final: "qualifying", finished: "final" };
  const to = prev[comp.phase];
  if (!to) return { ok: false, error: "Already at the first step." };
  await setPhase(to);
  return { ok: true, phase: to };
}
