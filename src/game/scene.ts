import { W, H } from "./config";

type Ctx = CanvasRenderingContext2D;

// Static night-time Christmas landscape, pre-rendered once, plus cheap animated layers
// (twinkling stars, aurora, parallax snow, blinking string lights).

export const GROUND_Y = 752;

function rnd(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

function pine(c: Ctx, x: number, base: number, h: number, w: number, col: string, snow: boolean) {
  c.fillStyle = col;
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const ty = base - h + (i * h) / tiers * 0.82;
    const tw = (w * (i + 1.2)) / (tiers + 0.2);
    c.beginPath(); c.moveTo(x, ty - h * 0.08); c.lineTo(x + tw / 2, ty + h / tiers * 1.15); c.lineTo(x - tw / 2, ty + h / tiers * 1.15); c.closePath(); c.fill();
  }
  c.fillRect(x - w * 0.05, base - h * 0.1, w * 0.1, h * 0.12);
  if (snow) {
    c.fillStyle = "rgba(235,245,255,.85)";
    for (let i = 0; i < tiers; i++) {
      const ty = base - h + (i * h) / tiers * 0.82;
      const tw = (w * (i + 1.2)) / (tiers + 0.2);
      c.beginPath(); c.moveTo(x, ty - h * 0.08); c.lineTo(x + tw * 0.3, ty + h / tiers * 0.5); c.quadraticCurveTo(x, ty + h / tiers * 0.35, x - tw * 0.3, ty + h / tiers * 0.5); c.closePath(); c.fill();
    }
  }
}

export function renderBackground(dpr: number, scale: number): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
  const c = cv.getContext("2d")!;
  c.scale(scale, scale);
  void dpr;

  // sky
  const sky = c.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, "#070b26");
  sky.addColorStop(0.45, "#16256a");
  sky.addColorStop(0.8, "#3c5aa6");
  sky.addColorStop(1, "#c98fb0");
  c.fillStyle = sky; c.fillRect(0, 0, W, H);

  // moon
  const mg = c.createRadialGradient(352, 170, 10, 352, 170, 110);
  mg.addColorStop(0, "rgba(255,246,214,.55)"); mg.addColorStop(1, "rgba(255,246,214,0)");
  c.fillStyle = mg; c.fillRect(230, 50, 240, 240);
  c.fillStyle = "#fff6d8"; c.beginPath(); c.arc(352, 170, 30, 0, 7); c.fill();
  c.fillStyle = "rgba(220,200,160,.5)";
  for (const [x, y, r] of [[342, 162, 6], [360, 178, 4.5], [350, 184, 3]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }

  // far hills
  c.fillStyle = "#7f96cf";
  c.beginPath(); c.moveTo(0, 650);
  for (let x = 0; x <= W; x += 10) c.lineTo(x, 640 - Math.sin(x * 0.011 + 1) * 34 - Math.sin(x * 0.027) * 12);
  c.lineTo(W, H); c.lineTo(0, H); c.fill();
  // far trees
  const r = rnd(42);
  for (let i = 0; i < 16; i++) pine(c, 10 + i * 29 + r() * 14, 668 - Math.sin(i * 0.9) * 8, 70 + r() * 34, 36, "#27406f", true);
  // mid hills
  c.fillStyle = "#c6d6f2";
  c.beginPath(); c.moveTo(0, 700);
  for (let x = 0; x <= W; x += 10) c.lineTo(x, 692 - Math.sin(x * 0.015 + 3) * 26 - Math.sin(x * 0.04) * 6);
  c.lineTo(W, H); c.lineTo(0, H); c.fill();
  // near trees
  pine(c, 38, 735, 150, 78, "#0f4a3d", true);
  pine(c, 412, 738, 170, 88, "#0e4337", true);
  pine(c, 92, 742, 100, 56, "#14594a", true);
  pine(c, 362, 744, 96, 54, "#14594a", true);

  // ground
  const gr = c.createLinearGradient(0, GROUND_Y - 14, 0, H);
  gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.3, "#e3eeff"); gr.addColorStop(1, "#a9c1ea");
  c.fillStyle = gr;
  c.beginPath(); c.moveTo(0, GROUND_Y + 4);
  for (let x = 0; x <= W; x += 8) c.lineTo(x, GROUND_Y - Math.sin(x * 0.02 + 0.5) * 5 - Math.sin(x * 0.07) * 2);
  c.lineTo(W, H); c.lineTo(0, H); c.fill();
  c.fillStyle = "rgba(255,255,255,.9)";
  for (let i = 0; i < 40; i++) { c.beginPath(); c.arc(r() * W, GROUND_Y + 8 + r() * 36, 0.8 + r() * 1.2, 0, 7); c.fill(); }

  return cv;
}

interface Flake { x: number; y: number; r: number; v: number; ph: number; l: number }

export class Scene {
  bg: HTMLCanvasElement | null = null;
  stars: { x: number; y: number; r: number; ph: number; sp: number }[] = [];
  flakes: Flake[] = [];
  t = 0;
  constructor() {
    const r = rnd(7);
    for (let i = 0; i < 70; i++) this.stars.push({ x: r() * W, y: r() * 430, r: 0.6 + r() * 1.5, ph: r() * 6.28, sp: 1 + r() * 3 });
    for (let i = 0; i < 110; i++) {
      const l = i % 3;
      this.flakes.push({ x: r() * W, y: r() * H, r: 1 + l * 0.9 + r() * 0.8, v: 22 + l * 26 + r() * 12, ph: r() * 6.28, l });
    }
  }
  resize(scale: number) { this.bg = renderBackground(1, scale); }
  update(dt: number) {
    this.t += dt;
    for (const f of this.flakes) {
      f.y += f.v * dt; f.x += Math.sin(this.t * 0.8 + f.ph) * 10 * dt * (1 + f.l * 0.5);
      if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
    }
  }
  drawBack(c: Ctx) {
    if (this.bg) c.drawImage(this.bg, 0, 0, W, H);
    // stars
    c.save();
    for (const s of this.stars) {
      c.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.t * s.sp + s.ph));
      c.fillStyle = "#fff"; c.beginPath(); c.arc(s.x, s.y, s.r, 0, 7); c.fill();
    }
    c.restore();
    // aurora ribbons
    c.save(); c.globalCompositeOperation = "lighter";
    const cols = ["rgba(60,255,170,", "rgba(90,170,255,", "rgba(190,110,255,"];
    for (let k = 0; k < 3; k++) {
      const g = c.createLinearGradient(0, 120 + k * 36, 0, 360 + k * 36);
      g.addColorStop(0, cols[k] + "0)"); g.addColorStop(0.5, cols[k] + "0.16)"); g.addColorStop(1, cols[k] + "0)");
      c.fillStyle = g;
      c.beginPath(); c.moveTo(0, 460);
      for (let x = 0; x <= W; x += 15) c.lineTo(x, 190 + k * 36 + Math.sin(x * 0.012 + this.t * (0.4 + k * 0.15) + k * 2) * 46);
      c.lineTo(W, 460); c.closePath(); c.fill();
    }
    c.restore();
  }
  drawFront(c: Ctx) {
    // far/mid snow
    c.save();
    for (const f of this.flakes) {
      c.globalAlpha = 0.4 + f.l * 0.25;
      c.fillStyle = "#fff";
      c.beginPath(); c.arc(f.x, f.y, f.r, 0, 7); c.fill();
    }
    c.restore();
    this.drawLights(c);
  }
  private drawLights(c: Ctx) {
    // string of twinkle lights across the top
    const cols = ["#ff3b4e", "#ffd23a", "#3ddc84", "#5ec8ff", "#ff8fd0"];
    c.save();
    c.strokeStyle = "rgba(20,30,20,.8)"; c.lineWidth = 2;
    const sag = (x: number, k: number) => 6 + Math.sin((x / W) * Math.PI * k) * 0 + 12 * Math.sin((x / (W / 3)) * Math.PI) ** 2;
    c.beginPath();
    for (let x = 0; x <= W; x += 6) c.lineTo(x, sag(x, 3)); c.stroke();
    for (let i = 0; i < 18; i++) {
      const x = 12 + i * 25;
      const y = sag(x, 3) + 4;
      const on = 0.55 + 0.45 * Math.sin(this.t * 3 + i * 1.7);
      const col = cols[i % cols.length];
      c.globalCompositeOperation = "lighter"; c.globalAlpha = 0.28 * on; c.fillStyle = col;
      c.beginPath(); c.arc(x, y + 4, 13, 0, 7); c.fill();
      c.globalCompositeOperation = "source-over"; c.globalAlpha = 0.6 + 0.4 * on; c.fillStyle = col;
      c.beginPath(); c.ellipse(x, y + 4, 3.6, 5.4, 0, 0, 7); c.fill();
      c.fillStyle = "#3a3a2a"; c.fillRect(x - 1.8, y - 3, 3.6, 3);
    }
    c.restore();
  }
}
