// Christmas "sakuga" effects: squash & stretch lives in the engine; this file has the
// particle bursts, shockwave rings, light rays, speed lines and manga-style lettering.

export const FONT_DISPLAY = `"Bangers", "Comfortaa", "Trebuchet MS", sans-serif`;
/** Bangers has no Greek glyphs → use bold Comfortaa for any string containing Greek. */
export const dfont = (size: number, s: string) =>
  /[\u0370-\u03ff]/.test(s) ? `700 ${size}px "Comfortaa", sans-serif` : `${size}px ${FONT_DISPLAY}`;
export const FONT_BODY = `"Fredoka Variable", "Comfortaa", system-ui, sans-serif`;

type Ctx = CanvasRenderingContext2D;

export interface P {
  kind: "spark" | "star" | "ember" | "smoke" | "flame" | "confetti" | "puff" | "shard" | "cfire";
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number; rot: number; vr: number;
  color: string; grav: number; drag: number; grow: number;
}
interface Ring { x: number; y: number; r0: number; r1: number; life: number; max: number; color: string; w: number }
interface Ray { x: number; y: number; life: number; max: number; color: string; rot: number; len: number }
interface Pop { str: string; x: number; y: number; vy: number; life: number; max: number; size: number; c1: string; c2: string; rot: number; delay: number }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];
const easeOutBack = (x: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

/** Soft glow blobs drawn once and stamped with drawImage – a gradient per particle per frame was the combo frame-drop. */
const blobCache: Record<string, HTMLCanvasElement> = {};
export function glowBlob(blue: boolean, strong = false): HTMLCanvasElement {
  const key = (blue ? "b" : "g") + (strong ? "s" : "f");
  let cv = blobCache[key];
  if (cv) return cv;
  const N = 64;
  cv = document.createElement("canvas"); cv.width = cv.height = N;
  const c = cv.getContext("2d")!;
  const g = c.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  if (strong) { // big soft halo under the basket
    if (blue) g.addColorStop(0, "rgba(120,210,255,.45)"); else g.addColorStop(0, "rgba(255,190,60,.32)");
    g.addColorStop(1, "rgba(0,0,0,0)");
  } else if (blue) { g.addColorStop(0, "rgba(235,250,255,.85)"); g.addColorStop(0.4, "rgba(90,200,255,.55)"); g.addColorStop(1, "rgba(40,90,255,0)"); }
  else { g.addColorStop(0, "rgba(255,246,190,.85)"); g.addColorStop(0.4, "rgba(255,170,40,.5)"); g.addColorStop(1, "rgba(255,70,20,0)"); }
  c.fillStyle = g; c.fillRect(0, 0, N, N);
  return (blobCache[key] = cv);
}

export const XMAS = ["#ff3b4e", "#ffd23a", "#3ddc84", "#ffffff", "#5ec8ff", "#ff8fd0"];

export class Fx {
  parts: P[] = [];
  rings: Ring[] = [];
  rays: Ray[] = [];
  pops: Pop[] = [];
  shake = 0;
  flash = 0; flashColor = "#fff";
  impact = 0;             // seconds of "impact frame" left
  speed = 0; speedColor = "#fff"; // speed-lines overlay (seconds left)
  tint = 0; tintColor = "#ffd23a";
  vignette = 0; vignetteColor = "#ff2a00";
  reduced = false;
  private cap = 650;
  fireCap = 90;
  private nFire = 0;

  add(p: Partial<P> & { kind: P["kind"] }) {
    if (this.parts.length > this.cap) return;
    if (p.kind === "cfire") { if (this.nFire >= this.fireCap) return; this.nFire++; }
    this.parts.push({
      x: 0, y: 0, vx: 0, vy: 0, life: 1, max: 1, size: 4, rot: 0, vr: 0, color: "#fff", grav: 0, drag: 0, grow: 0, ...p,
    } as P);
  }

  sparks(x: number, y: number, n: number, colors: string[], speed = 260, kind: "spark" | "star" = "star") {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = rnd(speed * 0.4, speed);
      const l = rnd(0.35, 0.7);
      this.add({ kind, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: l, max: l, size: rnd(5, 11), rot: rnd(0, 6), vr: rnd(-6, 6), color: pick(colors), grav: 380, drag: 2.2 });
    }
  }
  embers(x: number, y: number, n: number, speed = 320) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = rnd(speed * 0.3, speed);
      const l = rnd(0.5, 1.1);
      this.add({ kind: "ember", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, life: l, max: l, size: rnd(2.5, 6), color: pick(["#ffd36b", "#ff9a1f", "#ff5a1f", "#ff2a1f"]), grav: 260, drag: 1.5 });
    }
    for (let i = 0; i < 7; i++) {
      const l = rnd(0.8, 1.4);
      this.add({ kind: "smoke", x: x + rnd(-14, 14), y: y + rnd(-10, 10), vx: rnd(-40, 40), vy: rnd(-90, -30), life: l, max: l, size: rnd(14, 26), color: "#3a2a2a", grow: 40, drag: 0.8 });
    }
  }
  /** ice shards flying out of a frozen basket */
  shards(x: number, y: number, n: number, speed = 360) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = rnd(speed * 0.35, speed);
      const l = rnd(0.5, 0.95);
      this.add({ kind: "shard", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, life: l, max: l, size: rnd(6, 13), rot: rnd(0, 6), vr: rnd(-8, 8), color: pick(["#ffffff", "#d6f1ff", "#9ad8ff", "#62b8f5"]), grav: 520, drag: 1.4 });
    }
  }
  confetti(x: number, y: number, n: number, colors: string[], spread = 520) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + rnd(-1.2, 1.2);
      const s = rnd(spread * 0.3, spread);
      const l = rnd(1.1, 2.0);
      this.add({ kind: "confetti", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: l, max: l, size: rnd(6, 11), rot: rnd(0, 6), vr: rnd(-9, 9), color: pick(colors), grav: 520, drag: 1.6 });
    }
  }
  puff(x: number, y: number, n = 7) {
    for (let i = 0; i < n; i++) {
      const l = rnd(0.35, 0.7);
      this.add({ kind: "puff", x: x + rnd(-14, 14), y, vx: rnd(-90, 90), vy: rnd(-120, -30), life: l, max: l, size: rnd(5, 11), color: "#eaf3ff", grav: 160, drag: 2 });
    }
  }
  ring(x: number, y: number, r1: number, color: string, time = 0.45, w = 8, r0 = 6) {
    this.rings.push({ x, y, r0, r1, life: time, max: time, color, w });
  }
  ray(x: number, y: number, color: string, time = 0.9, len = 700) {
    this.rays.push({ x, y, life: time, max: time, color, rot: Math.random() * 6, len });
  }
  pop(str: string, x: number, y: number, size: number, c1: string, c2: string, opts: { delay?: number; time?: number; vy?: number; rot?: number } = {}) {
    this.pops.push({ str, x, y, vy: opts.vy ?? -70, life: opts.time ?? 0.95, max: opts.time ?? 0.95, size, c1, c2, rot: opts.rot ?? rnd(-0.12, 0.12), delay: opts.delay ?? 0 });
  }

  update(dt: number) {
    const ps = this.parts;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) { if (p.kind === "cfire") this.nFire--; ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d;
      p.vy = p.vy * d + p.grav * dt;
      if (p.kind === "flame") p.vy -= 260 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.size += p.grow * dt;
    }
    for (let i = this.rings.length - 1; i >= 0; i--) { this.rings[i].life -= dt; if (this.rings[i].life <= 0) this.rings.splice(i, 1); }
    for (let i = this.rays.length - 1; i >= 0; i--) { this.rays[i].life -= dt; this.rays[i].rot += dt * 0.8; if (this.rays[i].life <= 0) this.rays.splice(i, 1); }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const t = this.pops[i];
      if (t.delay > 0) { t.delay -= dt; continue; }
      t.life -= dt; t.y += t.vy * dt; t.vy *= Math.max(0, 1 - 2.2 * dt);
      if (t.life <= 0) this.pops.splice(i, 1);
    }
    this.shake = Math.max(0, this.shake - dt * 38);
    this.flash = Math.max(0, this.flash - dt * 3.2);
    this.impact = Math.max(0, this.impact - dt);
    this.speed = Math.max(0, this.speed - dt);
    this.tint = Math.max(0, this.tint - dt * 1.6);
    this.vignette = Math.max(0, this.vignette - dt * 1.2);
  }

  // ── drawing ────────────────────────────────────────────────
  drawBack(c: Ctx) {
    // light rays (behind everything else in the fx layer)
    for (const r of this.rays) {
      const k = r.life / r.max;
      c.save();
      c.translate(r.x, r.y);
      c.rotate(r.rot);
      c.globalCompositeOperation = "lighter";
      const n = 12;
      for (let i = 0; i < n; i++) {
        c.rotate((Math.PI * 2) / n);
        const g = c.createLinearGradient(0, 0, r.len, 0);
        g.addColorStop(0, r.color);
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.globalAlpha = 0.55 * k * k;
        c.fillStyle = g;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(r.len, -34 * (1.4 - k)); c.lineTo(r.len, 34 * (1.4 - k)); c.closePath(); c.fill();
      }
      c.restore();
    }
  }

  drawParticles(c: Ctx) {
    for (const p of this.parts) {
      const k = Math.max(0, p.life / p.max);
      switch (p.kind) {
        case "spark":
        case "star": {
          c.save(); c.globalCompositeOperation = "lighter"; c.globalAlpha = Math.min(1, k * 1.6);
          if (p.kind === "spark") {
            c.strokeStyle = p.color; c.lineWidth = p.size * 0.5 * k + 1; c.lineCap = "round";
            c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); c.stroke();
          } else {
            c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.color;
            const s = p.size * (0.4 + k * 0.9);
            c.beginPath();
            for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const r = i % 2 === 0 ? s : s * 0.22; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
            c.closePath(); c.fill();
          }
          c.restore(); break;
        }
        case "ember": {
          c.save(); c.globalCompositeOperation = "lighter";
          c.globalAlpha = k; c.fillStyle = p.color;
          c.beginPath(); c.arc(p.x, p.y, p.size * (0.5 + k * 0.6), 0, 7); c.fill(); c.restore(); break;
        }
        case "flame": {
          // normal blending (not additive) so a stream of flames stays orange instead of blowing out to white
          c.save(); c.globalAlpha = 0.75 * k;
          c.fillStyle = k > 0.65 ? "#ffd24a" : k > 0.35 ? "#ff8a1f" : "#d8301a";
          c.beginPath(); c.arc(p.x, p.y, p.size * (0.3 + k * 0.7), 0, 7); c.fill(); c.restore(); break;
        }
        case "smoke": {
          c.save(); c.globalAlpha = 0.32 * k; c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.size, 0, 7); c.fill(); c.restore(); break;
        }
        case "puff": {
          c.save(); c.globalAlpha = 0.85 * k; c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.size * (1.3 - k * 0.5), 0, 7); c.fill(); c.restore(); break;
        }
        case "cfire": break; // drawn in one batched pass below
        case "shard": {
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.globalAlpha = Math.min(1, k * 1.8);
          c.fillStyle = p.color; c.strokeStyle = "rgba(40,100,170,.8)"; c.lineWidth = 1.2;
          const s = p.size;
          c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.45, s * 0.7); c.lineTo(-s * 0.45, s * 0.5); c.closePath(); c.fill(); c.stroke(); c.restore(); break;
        }
        case "confetti": {
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.sin(p.life * 9 + p.rot));
          c.globalAlpha = Math.min(1, k * 2); c.fillStyle = p.color; c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); c.restore(); break;
        }
      }
    }
    if (this.nFire > 0) {
      // combo fire: one additive pass, pre-rendered blobs (gold ×1.5+, blue-white ×2.0)
      c.save(); c.globalCompositeOperation = "lighter";
      const gold = glowBlob(false), blue = glowBlob(true);
      for (const p of this.parts) {
        if (p.kind !== "cfire") continue;
        const k = Math.max(0, p.life / p.max), r = p.size * (0.35 + k * 0.75);
        c.globalAlpha = k;
        c.drawImage(p.color === "blue" ? blue : gold, p.x - r, p.y - r, r * 2, r * 2);
      }
      c.restore();
    }
    for (const r of this.rings) {
      const k = 1 - r.life / r.max;
      const e = 1 - Math.pow(1 - k, 3);
      c.save(); c.globalCompositeOperation = "lighter"; c.globalAlpha = 1 - k;
      c.strokeStyle = r.color; c.lineWidth = Math.max(0.5, r.w * (1 - k));
      c.beginPath(); c.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, Math.PI * 2); c.stroke(); c.restore();
    }
  }

  drawPops(c: Ctx) {
    for (const t of this.pops) {
      if (t.delay > 0) continue;
      const age = 1 - t.life / t.max;
      const s = Math.max(0.01, easeOutBack(Math.min(1, age / 0.2)));
      const a = t.life / t.max < 0.3 ? t.life / t.max / 0.3 : 1;
      c.save();
      c.translate(t.x, t.y); c.rotate(t.rot); c.scale(s * (1 + (1 - Math.min(1, age / 0.12)) * 0.3), s * (1 - (1 - Math.min(1, age / 0.12)) * 0.2));
      c.globalAlpha = a;
      c.font = dfont(t.size, t.str); c.textAlign = "center"; c.textBaseline = "middle";
      c.lineJoin = "round"; c.miterLimit = 2;
      c.strokeStyle = "#2a0a24"; c.lineWidth = t.size * 0.28; c.strokeText(t.str, 0, 3);
      c.strokeStyle = "#fff"; c.lineWidth = t.size * 0.12; c.strokeText(t.str, 0, 0);
      const g = c.createLinearGradient(0, -t.size / 2, 0, t.size / 2);
      g.addColorStop(0, t.c1); g.addColorStop(1, t.c2);
      c.fillStyle = g; c.fillText(t.str, 0, 0);
      c.restore();
    }
  }

  /** screen-space overlays: speed lines, tint, vignette, flash, impact frame */
  drawOverlay(c: Ctx, W: number, H: number, time: number) {
    if (this.tint > 0) { c.save(); c.globalCompositeOperation = "lighter"; c.globalAlpha = Math.min(0.5, this.tint * 0.5); c.fillStyle = this.tintColor; c.fillRect(-600, -1200, W + 1200, H + 2400); c.restore(); }
    if (this.speed > 0 && !this.reduced) drawSpeedLines(c, W / 2, H * 0.55, Math.floor(time * 28), Math.min(1, this.speed * 2.5) * 0.75, this.speedColor, 150, 46, W, H);
    if (this.vignette > 0) {
      const g = c.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, this.vignetteColor);
      c.save(); c.globalAlpha = Math.min(0.85, this.vignette); c.fillStyle = g; c.fillRect(-600, -1200, W + 1200, H + 2400); c.restore();
    }
    if (this.flash > 0) { c.save(); c.globalAlpha = Math.min(0.9, this.flash); c.fillStyle = this.flashColor; c.fillRect(-600, -1200, W + 1200, H + 2400); c.restore(); }
    if (this.impact > 0 && !this.reduced) {
      const first = this.impact > 0.045;
      c.save();
      if (first) { c.globalCompositeOperation = "difference"; c.fillStyle = "#fff"; c.fillRect(-600, -1200, W + 1200, H + 2400); }
      else { c.fillStyle = "rgba(0,0,0,.6)"; c.fillRect(-600, -1200, W + 1200, H + 2400); drawSpeedLines(c, W / 2, H * 0.6, 7, 0.95, "#fff", 90, 60, W, H); }
      c.restore();
    }
  }
}

export function drawSpeedLines(c: Ctx, cx: number, cy: number, seed: number, alpha: number, color: string, inner: number, count: number, W: number, H: number) {
  const far = Math.hypot(W, H);
  let s = seed * 9301 + 49297;
  const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  c.save();
  c.globalAlpha = alpha; c.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + r() * 0.1;
    const w = 0.012 + r() * 0.03;
    const r0 = inner * (0.8 + r() * 0.8);
    c.beginPath();
    c.moveTo(cx + Math.cos(a - w) * far, cy + Math.sin(a - w) * far);
    c.lineTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    c.lineTo(cx + Math.cos(a + w) * far, cy + Math.sin(a + w) * far);
    c.closePath(); c.fill();
  }
  c.restore();
}

/** Big outlined manga-style text on the canvas (used for banners, countdown…). */
export function bigText(c: Ctx, str: string, x: number, y: number, size: number, c1 = "#fff", c2 = "#ffd23a", rot = 0, alpha = 1, sx = 1, sy = 1) {
  c.save();
  c.translate(x, y); c.rotate(rot); c.scale(sx, sy); c.globalAlpha = alpha;
  c.font = dfont(size, str); c.textAlign = "center"; c.textBaseline = "middle";
  c.lineJoin = "round"; c.miterLimit = 2;
  c.strokeStyle = "#2a0a24"; c.lineWidth = size * 0.3; c.strokeText(str, 0, 4);
  c.strokeStyle = "#fff"; c.lineWidth = size * 0.13; c.strokeText(str, 0, 0);
  const g = c.createLinearGradient(0, -size / 2, 0, size / 2);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  c.fillStyle = g; c.fillText(str, 0, 0);
  c.restore();
}

export { easeOutBack };
