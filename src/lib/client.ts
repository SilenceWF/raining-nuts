"use client";
import type { Entry, SubmitResult, ProfileInfo } from "./server/store";

export type { Entry, SubmitResult, ProfileInfo };
export interface Profile { nickname: string; avatar: string | null }

const P_KEY = "nc.profile";
const PENDING_KEY = "nc.pending";

export const keyOf = (nick: string) => nick.normalize("NFKC").trim().toLowerCase();

export function loadProfile(): Profile | null {
  try {
    const raw = localStorage.getItem(P_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Profile;
    return p && typeof p.nickname === "string" && p.nickname ? p : null;
  } catch { return null; }
}
export function saveProfile(p: Profile) { try { localStorage.setItem(P_KEY, JSON.stringify(p)); } catch { /* ignore */ } }

export async function fetchBoard(): Promise<{ top: Entry[]; total: number; storage: string; persistent: boolean }> {
  const r = await fetch("/api/leaderboard", { cache: "no-store" });
  if (!r.ok) throw new Error("board " + r.status);
  return r.json();
}

/** Sync mode: returns the stored profile for a nickname, null when unknown; throws when the server is unreachable. */
export async function lookupProfile(nick: string): Promise<ProfileInfo | null> {
  const r = await fetch("/api/profile?nick=" + encodeURIComponent(nick), { cache: "no-store" });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("profile " + r.status);
  return r.json();
}

export interface PrizeSetting { enabled: boolean; en: string; el: string }
/** Event settings set in the admin dashboard (prize line on/off + text). Never throws. */
export async function fetchPrize(): Promise<PrizeSetting | null> {
  try {
    const r = await fetch("/api/settings", { cache: "no-store" });
    if (!r.ok) return null;
    return ((await r.json()) as { prize?: PrizeSetting }).prize ?? null;
  } catch { return null; }
}

export async function postScore(p: Profile, score: number): Promise<SubmitResult> {
  const r = await fetch("/api/score", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: p.nickname, avatar: p.avatar, score }),
  });
  if (!r.ok) throw new Error("score " + r.status);
  return r.json();
}

// scores that couldn't be sent (offline) – retried later
interface Pending { profile: Profile; score: number }
export function queuePending(p: Pending) {
  try {
    const list: Pending[] = JSON.parse(localStorage.getItem(PENDING_KEY) || "[]");
    list.push(p);
    localStorage.setItem(PENDING_KEY, JSON.stringify(list.slice(-5)));
  } catch { /* ignore */ }
}
export async function flushPending() {
  try {
    const list: Pending[] = JSON.parse(localStorage.getItem(PENDING_KEY) || "[]");
    if (!list.length) return;
    const left: Pending[] = [];
    for (const p of list) { try { await postScore(p.profile, p.score); } catch { left.push(p); } }
    localStorage.setItem(PENDING_KEY, JSON.stringify(left));
  } catch { /* ignore */ }
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

/** center-crop any image-like source to a 128×128 JPEG data-URL (≈6-9 KB) */
export function toAvatar(src: CanvasImageSource, w: number, h: number, mirror = false): string {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const c = cv.getContext("2d")!;
  const m = Math.min(w, h);
  if (mirror) { c.translate(128, 0); c.scale(-1, 1); }
  c.drawImage(src, (w - m) / 2, (h - m) / 2, m, m, 0, 0, 128, 128);
  return cv.toDataURL("image/jpeg", 0.82);
}
