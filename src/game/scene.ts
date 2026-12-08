import { W, H } from "./config";
import { Sky, skyAt } from "./daytime";

type Ctx = CanvasRenderingContext2D;

// Christmas landscape that follows the real time of day (see daytime.ts), pre-rendered once, plus cheap
// animated layers (twinkling stars + aurora at night, drifting clouds by day, parallax snow and blinking
// string lights at every hour).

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

export function renderBackground(dpr: number, scale: number, sky: Sky): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
  const c = cv.getContext("2d")!;
  c.scale(scale, scale);
  void dpr;

  // sky
  const sg = c.createLinearGradient(0, 0, 0, GROUND_Y);
  sg.addColorStop(0, sky.top); sg.addColorStop(0.45, sky.mid); sg.addColorStop(0.8, sky.low); sg.addColorStop(1, sky.hor);
  c.fillStyle = sg; c.fillRect(0, 0, W, H);

  // sun or moon travelling across the sky
  const bx = 50 + sky.bodyP * 350, by = 560 - Math.sin(Math.PI * sky.bodyP) * 400;
  if (sky.body === "moon") {
    const mg = c.createRadialGradient(bx, by, 10, bx, by, 110);
    mg.addColorStop(0, "rgba(255,246,214,.55)"); mg.addColorStop(1, "rgba(255,246,214,0)");
    c.fillStyle = mg; c.fillRect(bx - 120, by - 120, 240, 240);
    c.fillStyle = "#fff6d8"; c.beginPath(); c.arc(bx, by, 30, 0, 7); c.fill();
    c.fillStyle = "rgba(220,200,160,.5)";
    for (const [dx, dy, r] of [[-10, -8, 6], [8, 8, 4.5], [-2, 14, 3]]) { c.beginPath(); c.arc(bx + dx, by + dy, r, 0, 7); c.fill(); }
  } else {
    const low = 1 - Math.sin(Math.PI * sky.bodyP); // 1 on the horizon, 0 at noon
    const glow = c.createRadialGradient(bx, by, 12, bx, by, 190);
    glow.addColorStop(0, `rgba(255,${Math.round(235 - low * 70)},${Math.round(150 - low * 70)},.85)`);
    glow.addColorStop(0.35, `rgba(255,${Math.round(200 - low * 50)},120,.32)`);
    glow.addColorStop(1, "rgba(255,200,120,0)");
    c.fillStyle = glow; c.fillRect(bx - 200, by - 200, 400, 400);
    c.fillStyle = low > 0.5 ? "#ffd08a" : "#fff6c8"; c.beginPath(); c.arc(bx, by, 32, 0, 7); c.fill();
    c.fillStyle = "rgba(255,255,255,.65)"; c.beginPath(); c.arc(bx - 8, by - 9, 14, 0, 7); c.fill();
  }

  // far hills
  c.fillStyle = sky.farHill;
  c.beginPath(); c.moveTo(0, 650);
  for (let x = 0; x <= W; x += 10) c.lineTo(x, 640 - Math.sin(x * 0.011 + 1) * 34 - Math.sin(x * 0.027) * 12);
  c.lineTo(W, H); c.lineTo(0, H); c.fill();
  // far trees
  const r = rnd(42);
  for (let i = 0; i < 16; i++) pine(c, 10 + i * 29 + r() * 14, 668 - Math.sin(i * 0.9) * 8, 70 + r() * 34, 36, sky.farTree, true);
  // mid hills
  c.fillStyle = sky.midHill;
  c.beginPath(); c.moveTo(0, 700);
  for (let x = 0; x <= W; x += 10) c.lineTo(x, 692 - Math.sin(x * 0.015 + 3) * 26 - Math.sin(x * 0.04) * 6);
  c.lineTo(W, H); c.lineTo(0, H); c.fill();
  // near trees
  pine(c, 38, 735, 150, 78, sky.treeA, true);
  pine(c, 412, 738, 170, 88, sky.treeC, true);
  pine(c, 92, 742, 100, 56, sky.treeB, true);
  pine(c, 362, 744, 96, 54, sky.treeB, true);

  // ground
  const gr = c.createLinearGradient(0, GROUND_Y - 14, 0, H);
  gr.addColorStop(0, sky.gTop); gr.addColorStop(0.3, sky.gMid); gr.addColorStop(1, sky.gBot);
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
  clouds: { x: number; y: number; s: number; v: number }[] = [];
  sky: Sky;
  t = 0;
  constructor() {
    this.sky = skyAt();
    const r = rnd(7);
    for (let i = 0; i < 70; i++) this.stars.push({ x: r() * W, y: r() * 430, r: 0.6 + r() * 1.5, ph: r() * 6.28, sp: 1 + r() * 3 });
    for (let i = 0; i < 5; i++) this.clouds.push({ x: r() * W, y: 190 + r() * 300, s: 0.7 + r() * 0.8, v: 5 + r() * 7 });
    for (let i = 0; i < 110; i++) {
      const l = i % 3;
      this.flakes.push({ x: r() * W, y: r() * H, r: 1 + l * 0.9 + r() * 0.8, v: 22 + l * 26 + r() * 12, ph: r() * 6.28, l });
    }
  }
  resize(scale: number) { this.bg = renderBackground(1, scale, this.sky); }
  update(dt: number) {
    this.t += dt;
    for (const c of this.clouds) { c.x += c.v * dt; if (c.x > W + 120) c.x = -120; }
    for (const f of this.flakes) {
      f.y += f.v * dt; f.x += Math.sin(this.t * 0.8 + f.ph) * 10 * dt * (1 + f.l * 0.5);
      if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
    }
  }
  drawBack(c: Ctx) {
    if (this.bg) c.drawImage(this.bg, 0, 0, W, H);
    const night = this.sky.night;
    // clouds (daytime / dusk)
    const day = Math.max(0, 1 - night * 1.15);
    if (day > 0.02) {
      c.save(); c.fillStyle = this.sky.label === "sunset" || this.sky.label === "dawn" ? "#ffe4e6" : "#ffffff";
      for (const cl of this.clouds) {
        c.globalAlpha = 0.85 * day;
        c.beginPath();
        for (const [dx, dy, r] of [[0, 0, 26], [28, -8, 32], [60, 0, 26], [30, 8, 28]]) c.arc(cl.x + dx * cl.s, cl.y + dy * cl.s, r * cl.s, 0, 7);
        c.fill();
      }
      c.restore();
    }
    // stars
    c.save();
    const starK = Math.max(0, (night - 0.3) / 0.7);
    for (const s of this.stars) {
      c.globalAlpha = starK * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.t * s.sp + s.ph)));
      c.fillStyle = "#fff"; c.beginPath(); c.arc(s.x, s.y, s.r, 0, 7); c.fill();
    }
    c.restore();
    // aurora ribbons (deep night only)
    const aur = Math.max(0, (night - 0.6) / 0.4);
    if (aur > 0.01) {
    c.save(); c.globalCompositeOperation = "lighter"; c.globalAlpha = aur;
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
      c.globalCompositeOperation = "lighter"; c.globalAlpha = 0.28 * on * (0.3 + 0.7 * this.sky.night); c.fillStyle = col;
      c.beginPath(); c.arc(x, y + 4, 13, 0, 7); c.fill();
      c.globalCompositeOperation = "source-over"; c.globalAlpha = 0.6 + 0.4 * on; c.fillStyle = col;
      c.beginPath(); c.ellipse(x, y + 4, 3.6, 5.4, 0, 0, 7); c.fill();
      c.fillStyle = "#3a3a2a"; c.fillRect(x - 1.8, y - 3, 3.6, 3);
    }
    c.restore();
  }
}
