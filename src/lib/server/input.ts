import { NICK_MAX } from "@/game/config";

const AVATAR_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_AVATAR = 24_000; // chars – a 128x128 JPEG is ~8k

export const cleanNick = (v: unknown): string =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, NICK_MAX) : "";

/** returns the avatar, null when none was sent, or undefined when it is invalid */
export function cleanAvatar(v: unknown): string | null | undefined {
  if (typeof v !== "string" || !v) return null;
  return v.length > MAX_AVATAR || !AVATAR_RE.test(v) ? undefined : v;
}
