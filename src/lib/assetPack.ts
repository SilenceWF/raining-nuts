// Asset pack + A5 poster, all rendered in the browser with the SAME drawing code the game uses
// (the game has no image files – every sprite and the scenery are procedural).
// No dependencies besides `qrcode`: a tiny store-only ZIP writer and a minimal PDF writer live here too.

import QRCode from "qrcode";
import { FOODS, FoodId, W, H } from "@/game/config";
import { renderFood, renderHazard } from "@/game/sprites";
import { renderBackground } from "@/game/scene";
import { skyAt } from "@/game/daytime";
import { bigText, dfont, FONT_BODY } from "@/game/vfx";
import { tr, Lang } from "@/game/i18n";
import { TEAMS } from "@/game/teams";
import { drawHat } from "./hat";

// ───────────────────────── sizes ─────────────────────────
export const DPI = 300;
/** A5 portrait 148 × 210 mm at 300 dpi */
export const TRIM = { w: 1748, h: 2480 };
/** 3 mm bleed on every side */
export const BLEED = 35;
const PT = 72 / DPI;                      // pixels → PDF points

export const SKIES = [
  { id: "night", hour: 23, label: { en: "Night", el: "Νύχτα" } },
  { id: "dusk", hour: 20, label: { en: "Dusk", el: "Σούρουπο" } },
  { id: "sunset", hour: 18, label: { en: "Sunset", el: "Ηλιοβασίλεμα" } },
  { id: "day", hour: 12, label: { en: "Day", el: "Μέρα" } },
  { id: "dawn", hour: 8, label: { en: "Dawn", el: "Χαραυγή" } },
] as const;
export type SkyId = (typeof SKIES)[number]["id"];
const hourOf = (id: SkyId) => SKIES.find((s) => s.id === id)!.hour;

export async function loadFonts() {
  await Promise.race([
    Promise.all([
      document.fonts.load('120px "Bangers"', "Aa0"), document.fonts.load('700 30px "Fredoka Variable"', "Aa0"),
      document.fonts.load('700 30px "Comfortaa"', "Αα"), document.fonts.load('500 30px "Comfortaa"', "Αα"),
    ]),
    new Promise((r) => setTimeout(r, 2500)),
  ]).catch(() => null);
}

export const toBlob = (cv: HTMLCanvasElement, type = "image/png", q?: number) =>
  new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), type, q));

// ───────────────────────── backgrounds ─────────────────────────
/** The game's landscape for a time of day, cover-cropped (bottom-aligned, so hills / trees / snow stay) to w × h. */
export function backgroundCanvas(sky: SkyId, w: number, h: number): HTMLCanvasElement {
  const scale = Math.max(w / W, h / H);
  const scene = renderBackground(1, scale, skyAt(hourOf(sky)));
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const c = cv.getContext("2d")!;
  c.drawImage(scene, (w - scene.width) / 2, h - scene.height);
  return cv;
}

// ───────────────────────── small drawing helpers ─────────────────────────
type Ctx = CanvasRenderingContext2D;
const rr = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

/** biggest font size ≤ `size` whose text fits `maxW` */
function fitSize(c: Ctx, str: string, size: number, maxW: number) {
  c.font = dfont(size, str);
  const w = c.measureText(str).width;
  return w > maxW ? Math.floor((size * maxW) / w) : size;
}

function wrapLines(c: Ctx, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean), lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (cur && c.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

function defaultFace(c: Ctx, x: number, y: number, r: number) {
  const g = c.createLinearGradient(x, y - r, x, y + r); g.addColorStop(0, "#ffe0bd"); g.addColorStop(1, "#f2b98c");
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  c.fillStyle = "#3a2a22"; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + s * r * 0.36, y - r * 0.1, r * 0.11, r * 0.15, 0, 0, 7); c.fill(); }
  c.fillStyle = "rgba(255,110,120,.5)"; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * r * 0.58, y + r * 0.26, r * 0.19, 0, 7); c.fill(); }
  c.strokeStyle = "#7a2a2a"; c.lineWidth = r * 0.1; c.lineCap = "round"; c.beginPath(); c.arc(x, y + r * 0.2, r * 0.35, 0.2, Math.PI - 0.2); c.stroke();
  c.fillStyle = "#6b3f24"; c.beginPath(); c.ellipse(x, y - r + r * 0.13, r * 1.06, r * 0.35, 0, 0, 7); c.fill();
}

// ───────────────────────── QR ─────────────────────────
export const prettyUrl = (u: string) => u.replace(/^https?:\/\//, "").replace(/\/$/, "");
const QR_OPTS = { errorCorrectionLevel: "Q" as const, margin: 4, color: { dark: "#0b1030", light: "#ffffff" } };
export const qrSvg = (url: string) => QRCode.toString(url, { ...QR_OPTS, type: "svg" });
export const qrCanvas = async (url: string, px: number) => {
  const cv = document.createElement("canvas");
  await QRCode.toCanvas(cv, url, { ...QR_OPTS, width: px });
  return cv;
};

// ───────────────────────── logo / hat / items ─────────────────────────
/** "DRYFO FALLING NUTS" lettering on a transparent background (two lines, like the home screen). */
export function logoCanvas(lang: Lang, w = 2000): HTMLCanvasElement {
  const t = tr(lang), h = Math.round(w * 0.5);
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const c = cv.getContext("2d")!;
  const l1 = "DRYFO FALLING", l2 = "NUTS";
  bigText(c, l1, w / 2, h * 0.3, fitSize(c, l1, h * 0.34, w * 0.92), "#ffffff", "#ffd23a", -0.02);
  bigText(c, l2, w / 2, h * 0.72, fitSize(c, l2, h * 0.52, w * 0.6), "#fff3a0", "#ff9a00", -0.02);
  void t;
  return cv;
}
export function pillCanvas(lang: Lang): HTMLCanvasElement {
  const t = tr(lang), tag = t.partyTag.toUpperCase();
  const m = document.createElement("canvas").getContext("2d")!;
  m.font = `700 60px ${FONT_BODY}`;
  const w = Math.ceil(m.measureText(tag).width + 120), h = 110;
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const c = cv.getContext("2d")!;
  c.fillStyle = "rgba(255,255,255,.22)"; rr(c, 0, 0, w, h, h / 2); c.fill();
  c.font = `700 60px ${FONT_BODY}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#e6f4ff"; c.fillText(tag, w / 2, h / 2 + 3);
  return cv;
}
export function hatCanvas(px = 1024): HTMLCanvasElement {
  const cv = document.createElement("canvas"); cv.width = cv.height = px;
  const c = cv.getContext("2d")!;
  drawHat(c, px / 2, px * 0.62, px * 0.78, 0);
  return cv;
}

// ───────────────────────── the poster ─────────────────────────
export interface PosterOpts {
  lang: Lang; sky: SkyId; url: string;
  prize: string;       // the prize line (empty = none)
  extra: string;       // optional extra line under the QR code, e.g. date / venue
  bleed: boolean;      // draw with 3 mm bleed (canvas grows by 35 px on each side)
}
export const DEFAULT_PRIZE: Record<Lang, string> = {
  en: "The final top 3 win a Dryfo gift box!",
  el: "Οι 3 πρώτοι του τελικού κερδίζουν ένα Dryfo gift box!",
};

/** Falling items around the hero: [x, y, size, rotation, golden?, food] in trim coordinates. */
const FALL: [number, number, number, number, boolean, FoodId][] = [
  [170, 950, 270, -0.5, false, "walnut"], [1590, 930, 300, 0.55, true, "almond"], [140, 1300, 250, 0.4, false, "apricot"],
  [1620, 1290, 260, -0.6, false, "cashew"], [400, 1440, 190, -0.2, false, "kiwi"], [1350, 1440, 200, 0.35, false, "pistachio"],
  [80, 1110, 140, 0.9, false, "raisin"], [1690, 1100, 150, -0.8, false, "hazelnut"], [470, 880, 140, 0.6, false, "fig"],
  [1280, 870, 150, -0.4, false, "banana"], [380, 1150, 120, 0.2, true, "cranberry"], [1420, 1130, 130, -0.3, false, "brazil"],
];

export async function makePoster(o: PosterOpts): Promise<HTMLCanvasElement> {
  await loadFonts();
  const t = tr(o.lang), b = o.bleed ? BLEED : 0;
  const TW = TRIM.w, TH = TRIM.h, M = 94;              // 8 mm safe margin
  const cv = document.createElement("canvas");
  cv.width = TW + b * 2; cv.height = TH + b * 2;
  const c = cv.getContext("2d")!;
  c.drawImage(backgroundCanvas(o.sky, cv.width, cv.height), 0, 0);
  c.translate(b, b);

  // readability shade at the top
  const shade = c.createLinearGradient(0, -b, 0, TH * 0.6);
  shade.addColorStop(0, "rgba(6,10,45,.6)"); shade.addColorStop(1, "rgba(6,10,45,0)");
  c.fillStyle = shade; c.fillRect(-b, -b, TW + b * 2, TH * 0.6 + b);

  // snow
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  c.fillStyle = "#fff";
  for (let k = 0; k < 140; k++) { c.globalAlpha = 0.3 + rnd() * 0.5; c.beginPath(); c.arc(rnd() * (TW + b * 2) - b, rnd() * TH * 0.85 - b, 2.5 + rnd() * 6, 0, 7); c.fill(); }
  c.globalAlpha = 1;

  // falling nuts & fruits
  const cache = new Map<string, HTMLCanvasElement>();
  FALL.forEach(([x, y, size, rot, gold, id]) => {
    const key = id + gold; let sp = cache.get(key);
    if (!sp) { sp = renderFood(id, 512, gold); cache.set(key, sp); }
    c.save(); c.translate(x, y); c.rotate(rot);
    if (gold) { const g = c.createRadialGradient(0, 0, 10, 0, 0, size * 0.9); g.addColorStop(0, "rgba(255,236,140,.75)"); g.addColorStop(1, "rgba(255,200,40,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, size * 0.9, 0, 7); c.fill(); }
    c.shadowColor = "rgba(0,0,30,.35)"; c.shadowBlur = 18; c.shadowOffsetY = 8;
    c.drawImage(sp, -size / 2, -size / 2, size, size); c.restore();
  });

  // header: pill + two-line title + tagline
  c.textAlign = "center"; c.textBaseline = "middle";
  const pill = pillCanvas(o.lang), ph = 78, pw = (pill.width / pill.height) * ph;
  c.drawImage(pill, TW / 2 - pw / 2, M + 6, pw, ph);
  const l1 = "DRYFO FALLING", l2 = "NUTS";
  bigText(c, l1, TW / 2, 330, fitSize(c, l1, 225, TW - M * 2), "#ffffff", "#ffd23a", -0.02);
  bigText(c, l2, TW / 2, 545, fitSize(c, l2, 310, TW * 0.62), "#fff3a0", "#ff9a00", -0.02);
  c.font = `700 62px ${FONT_BODY}`; c.fillStyle = "#fff"; c.strokeStyle = "rgba(10,20,60,.75)"; c.lineWidth = 12; c.lineJoin = "round";
  c.strokeText(t.appSub, TW / 2, 720); c.fillText(t.appSub, TW / 2, 720);

  // hero: face with a Santa hat
  const ax = TW / 2, ay = 1225, ar = 250;
  const halo = c.createRadialGradient(ax, ay, ar, ax, ay, ar * 1.9);
  halo.addColorStop(0, "rgba(255,214,90,.35)"); halo.addColorStop(1, "rgba(255,214,90,0)");
  c.fillStyle = halo; c.beginPath(); c.arc(ax, ay, ar * 1.9, 0, 7); c.fill();
  c.save(); c.shadowColor = "rgba(0,0,30,.5)"; c.shadowBlur = 50; c.shadowOffsetY = 18;
  c.fillStyle = "#ffd23a"; c.beginPath(); c.arc(ax, ay, ar + 30, 0, 7); c.fill(); c.restore();
  c.fillStyle = "#fff"; c.beginPath(); c.arc(ax, ay, ar + 14, 0, 7); c.fill();
  c.save(); c.beginPath(); c.arc(ax, ay, ar, 0, 7); c.clip(); defaultFace(c, ax, ay, ar); c.restore();
  drawHat(c, ax + 45, ay - ar + 8, ar * 1.5, -0.2);

  // the two teams
  const peanut = renderFood("peanut", 256), apricot = renderFood("apricot", 256);
  const teams = [{ m: TEAMS.nuts, icon: peanut }, { m: TEAMS.fruits, icon: apricot }];
  const ty = 1580, th = 124, tw = 690, gap = TW - M * 2 - tw * 2;
  teams.forEach(({ m, icon }, k) => {
    const x = M + k * (tw + gap);
    c.fillStyle = m.dark; rr(c, x, ty, tw, th, th / 2); c.fill();
    c.strokeStyle = m.color; c.lineWidth = 8; c.stroke();
    c.drawImage(icon, x + 14, ty + 6, th - 12, th - 12);
    c.font = `700 46px ${FONT_BODY}`; c.fillStyle = "#fff"; c.textAlign = "left";
    c.fillText(m.name[o.lang], x + th + 12, ty + th / 2 + 3); c.textAlign = "center";
  });
  bigText(c, "VS", TW / 2, ty + th / 2 + 2, 92, "#ffffff", "#ffd23a", -0.04);

  // prize line
  let y = ty + th + 56;
  if (o.prize.trim()) {
    c.font = `700 46px ${FONT_BODY}`;
    const lines = wrapLines(c, o.prize.trim(), TW - M * 2 - 240), lh = 68, bh = lines.length * lh + 52;
    const g = c.createLinearGradient(0, y, 0, y + bh); g.addColorStop(0, "#fff09a"); g.addColorStop(1, "#f5ac00");
    c.fillStyle = g; rr(c, M, y, TW - M * 2, bh, 44); c.fill(); c.strokeStyle = "#fff"; c.lineWidth = 7; c.stroke();
    const star = renderHazard("star", 160);
    c.drawImage(star, M + 20, y + bh / 2 - 60, 120, 120); c.drawImage(star, TW - M - 140, y + bh / 2 - 60, 120, 120);
    c.fillStyle = "#5a2b00"; c.textAlign = "center";
    lines.forEach((ln, k) => c.fillText(ln, TW / 2, y + 28 + lh / 2 + k * lh + 3));
    y += bh + 40;
  }

  // QR card + call to action (sits on the snowy ground)
  const qs = Math.min(380, TH - M - y);
  const qy = TH - M - qs, qx = M + 20;
  c.save(); c.shadowColor = "rgba(0,0,40,.4)"; c.shadowBlur = 26; c.shadowOffsetY = 10;
  c.fillStyle = "#fff"; rr(c, qx, qy, qs, qs, 34); c.fill(); c.restore();
  const qr = await qrCanvas(o.url, 760);
  c.drawImage(qr, qx + 10, qy + 10, qs - 20, qs - 20);
  const tx = qx + qs + 70, tcx = tx + (TW - M - tx) / 2;
  const cta = t.scanToPlay.toUpperCase().replace(/!$/, "");
  bigText(c, cta + "!", tcx, qy + qs * 0.28, fitSize(c, cta + "!", 112, TW - M - tx), "#ffffff", "#ffd23a", -0.02);
  c.font = `700 54px ${FONT_BODY}`; c.fillStyle = "#14206a"; c.textAlign = "center";
  c.fillText(prettyUrl(o.url), tcx, qy + qs * 0.6);
  if (o.extra.trim()) {
    c.font = `700 40px ${FONT_BODY}`; c.fillStyle = "#14206a";
    wrapLines(c, o.extra.trim(), TW - M - tx).forEach((ln, k) => c.fillText(ln, tcx, qy + qs * 0.8 + k * 52));
  }
  return cv;
}

/** the poster cut to its trim size (no bleed) */
export function trimmed(withBleed: HTMLCanvasElement): HTMLCanvasElement {
  const cv = document.createElement("canvas"); cv.width = TRIM.w; cv.height = TRIM.h;
  cv.getContext("2d")!.drawImage(withBleed, -BLEED, -BLEED);
  return cv;
}

// ───────────────────────── PDF (one page, the poster as a JPEG) ─────────────────────────
const enc = new TextEncoder();
export async function posterPdf(withBleed: HTMLCanvasElement): Promise<Blob> {
  const jpg = new Uint8Array(await (await toBlob(withBleed, "image/jpeg", 0.95)).arrayBuffer());
  const wpx = withBleed.width, hpx = withBleed.height;
  const f = (n: number) => (Math.round(n * 1000) / 1000).toString();
  const W_ = wpx * PT, H_ = hpx * PT, b = BLEED * PT;
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let pos = 0;
  const put = (d: string | Uint8Array) => { const u = typeof d === "string" ? enc.encode(d) : d; parts.push(u); pos += u.length; };
  const obj = (n: number, body: string | (() => void)) => { offsets[n] = pos; put(`${n} 0 obj\n`); if (typeof body === "string") put(body); else body(); put("\nendobj\n"); };

  put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(W_)} ${f(H_)}] /BleedBox [0 0 ${f(W_)} ${f(H_)}] /TrimBox [${f(b)} ${f(b)} ${f(W_ - b)} ${f(H_ - b)}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`);
  const content = `q ${f(W_)} 0 0 ${f(H_)} 0 0 cm /Im0 Do Q`;
  obj(4, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  obj(5, () => {
    put(`<< /Type /XObject /Subtype /Image /Width ${wpx} /Height ${hpx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);
    put(jpg); put("\nendstream");
  });
  const xref = pos;
  put(`xref\n0 6\n0000000000 65535 f \n`);
  for (let n = 1; n <= 5; n++) put(`${String(offsets[n]).padStart(10, "0")} 00000 n \n`);
  put(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

// ───────────────────────── ZIP (store only) ─────────────────────────
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (d: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

export interface PackFile { name: string; blob: Blob }
export async function zipStore(files: PackFile[]): Promise<Blob> {
  const parts: BlobPart[] = [], central: Uint8Array[] = [];
  let off = 0;
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer()), name = enc.encode(f.name), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(lh.buffer as ArrayBuffer, name as BlobPart, data as BlobPart);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
    ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((a, u) => a + u.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...(central as BlobPart[]), end.buffer as ArrayBuffer], { type: "application/zip" });
}

// ───────────────────────── the whole pack ─────────────────────────
export const FOOD_IDS = FOODS.map((f) => f.id) as FoodId[];

/** Every asset as a file (used by "Download everything"). `onStep` reports progress text. */
export async function buildPack(o: PosterOpts, onStep: (s: string) => void = () => {}): Promise<PackFile[]> {
  await loadFonts();
  const files: PackFile[] = [];
  const add = async (name: string, cv: HTMLCanvasElement) => { files.push({ name, blob: await toBlob(cv) }); };

  onStep("Poster…");
  const poster = await makePoster({ ...o, bleed: true });
  const suffix = `${o.lang}-${o.sky}`;
  files.push({ name: `poster/poster-A5-${suffix}-bleed3mm.png`, blob: await toBlob(poster) });
  files.push({ name: `poster/poster-A5-${suffix}.png`, blob: await toBlob(trimmed(poster)) });
  files.push({ name: `poster/poster-A5-${suffix}-print.pdf`, blob: await posterPdf(poster) });

  onStep("Backgrounds…");
  for (const s of SKIES) {
    await add(`backgrounds/A5-300dpi-${s.id}.png`, backgroundCanvas(s.id, TRIM.w, TRIM.h));
    await add(`backgrounds/game-scene-9x16-${s.id}.png`, backgroundCanvas(s.id, 1350, 2400));
  }

  onStep("Foods…");
  for (const id of FOOD_IDS) {
    await add(`sprites/${id}.png`, renderFood(id, 1024));
    await add(`sprites/${id}-golden.png`, renderFood(id, 1024, true));
  }
  for (const k of ["coal", "snow", "star"] as const) await add(`sprites/${k === "snow" ? "snowball" : k}.png`, renderHazard(k, 1024));

  onStep("Logo, hat, QR…");
  await add("logo/santa-hat.png", hatCanvas());
  await add(`logo/title-${o.lang}.png`, logoCanvas(o.lang));
  await add(`logo/event-pill-${o.lang}.png`, pillCanvas(o.lang));
  await add("qr/qr-code.png", await qrCanvas(o.url, 1024));
  files.push({ name: "qr/qr-code.svg", blob: new Blob([await qrSvg(o.url)], { type: "image/svg+xml" }) });
  files.push({ name: "README.txt", blob: new Blob([readme(o)], { type: "text/plain" }) });
  return files;
}

const readme = (o: PosterOpts) => `Dryfo Falling Nuts – asset pack
================================
poster/       A5 poster (148 x 210 mm). *-bleed3mm.png and *-print.pdf include 3 mm bleed (1818 x 2550 px / 300 dpi); the plain PNG is the trim size (1748 x 2480 px).
backgrounds/  The game's Christmas landscape for 5 times of day. A5-300dpi-*.png = 1748 x 2480 px, game-scene-9x16-*.png = full game scene.
sprites/      All 18 foods (+ golden versions), coal, snowball and star: 1024 x 1024 px, transparent PNG.
logo/         Title lettering, event pill, Santa hat (transparent PNG).
qr/           QR code for ${o.url} (PNG + SVG).

Fonts used: Bangers (titles) and Fredoka / Comfortaa (text, Greek) – all free Google fonts.
`;

export const download = (blob: Blob, name: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name.split("/").pop()!;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
