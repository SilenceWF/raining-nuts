import { FoodId } from "./config";

// Every food is drawn procedurally in a ±45 "unit" box, then cached as a bitmap.
// (No image assets → no licensing, instant load.)

type Ctx = CanvasRenderingContext2D;
export const SPRITE_PX = 160;       // bitmap size
export const SPRITE_LOGICAL = 72;   // size on the 450x800 playfield

const OUT = "rgba(60,30,10,.85)";

function lin(c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  return g;
}
function rad(c: Ctx, x: number, y: number, r0: number, r1: number, stops: [number, string][], fx = x, fy = y) {
  const g = c.createRadialGradient(fx, fy, r0, x, y, r1);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  return g;
}
function shine(c: Ctx, x: number, y: number, rx: number, ry: number, rot = -0.6, a = 0.55) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.fillStyle = `rgba(255,255,255,${a})`;
  c.beginPath();
  c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();
}
function stroke(c: Ctx, col = OUT, w = 3) {
  c.lineJoin = "round";
  c.lineCap = "round";
  c.strokeStyle = col;
  c.lineWidth = w;
  c.stroke();
}

const draw: Record<FoodId, (c: Ctx) => void> = {
  almond(c) {
    c.rotate(0.35);
    c.beginPath();
    c.moveTo(0, -44);
    c.bezierCurveTo(28, -18, 34, 24, 0, 42);
    c.bezierCurveTo(-34, 24, -28, -18, 0, -44);
    c.fillStyle = lin(c, -20, -20, 22, 34, [[0, "#f0c98d"], [0.55, "#c98b4f"], [1, "#8d5226"]]);
    c.fill();
    stroke(c);
    c.beginPath();
    c.moveTo(0, -38); c.quadraticCurveTo(10, -6, 2, 34);
    stroke(c, "rgba(110,60,25,.55)", 2.5);
    shine(c, -11, -8, 5, 15, 0.1);
  },
  brazil(c) {
    c.rotate(-0.25);
    // outer rounded back
    c.beginPath();
    c.moveTo(-44, 16);
    c.quadraticCurveTo(-30, -58, 30, -34);
    c.quadraticCurveTo(50, -14, 40, 16);
    c.quadraticCurveTo(0, 40, -44, 16);
    c.fillStyle = lin(c, -30, -40, 40, 30, [[0, "#8a6240"], [0.5, "#5e3f27"], [1, "#35210f"]]);
    c.fill();
    stroke(c, "rgba(30,15,5,.9)");
    // flat pale face
    c.beginPath();
    c.moveTo(-40, 16);
    c.quadraticCurveTo(0, 36, 36, 16);
    c.quadraticCurveTo(0, 6, -40, 16);
    c.fillStyle = "#d4b283";
    c.fill();
    // ridges
    c.strokeStyle = "rgba(20,10,3,.5)";
    c.lineWidth = 2;
    for (const [a, b] of [[-16, -34], [0, -40], [16, -34]]) {
      c.beginPath(); c.moveTo(a, 8); c.quadraticCurveTo(a * 1.2, (b + 8) / 2, a * 1.3, b + 12); c.stroke();
    }
    shine(c, -14, -22, 10, 4, -0.5, 0.3);
  },
  cashew(c) {
    c.rotate(0.2);
    c.beginPath();
    c.moveTo(-36, -22);
    c.bezierCurveTo(-8, -46, 36, -32, 38, 4);
    c.bezierCurveTo(40, 30, 14, 42, 8, 22);
    c.bezierCurveTo(14, 4, 2, -6, -24, 0);
    c.bezierCurveTo(-38, 4, -46, -10, -36, -22);
    c.fillStyle = lin(c, -30, -30, 30, 36, [[0, "#fbe9c0"], [0.6, "#e6bd7a"], [1, "#c58f45"]]);
    c.fill();
    stroke(c);
    shine(c, -8, -28, 16, 4, -0.15, 0.55);
  },
  hazelnut(c) {
    c.beginPath(); c.moveTo(0, -46); c.lineTo(-8, -26); c.lineTo(8, -26); c.closePath();
    c.fillStyle = "#6b3d1a"; c.fill();
    c.beginPath(); c.arc(0, 2, 35, 0, Math.PI * 2);
    c.fillStyle = rad(c, 0, 2, 4, 40, [[0, "#d9955a"], [0.6, "#a8642f"], [1, "#703c18"]], -10, -12);
    c.fill();
    stroke(c);
    c.save(); c.beginPath(); c.arc(0, 2, 34, 0, Math.PI * 2); c.clip();
    c.beginPath(); c.ellipse(0, 36, 30, 16, 0, 0, Math.PI * 2);
    c.fillStyle = "#e9cf9d"; c.fill(); stroke(c, "rgba(110,70,30,.7)", 2);
    c.strokeStyle = "rgba(60,25,5,.35)"; c.lineWidth = 2;
    for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 9, -30); c.quadraticCurveTo(i * 12, 0, i * 8, 22); c.stroke(); }
    c.restore();
    shine(c, -14, -14, 6, 11, 0.5, 0.5);
  },
  macadamia(c) {
    c.beginPath(); c.arc(0, 0, 36, 0, Math.PI * 2);
    c.fillStyle = rad(c, 0, 0, 4, 42, [[0, "#fff4d6"], [0.55, "#ecc982"], [1, "#b88a3e"]], -12, -14);
    c.fill();
    stroke(c, "rgba(120,80,30,.85)");
    c.beginPath(); c.arc(0, 0, 26, 0.5, 2.1); stroke(c, "rgba(130,85,35,.5)", 2);
    c.beginPath(); c.arc(0, -33, 6, 0, Math.PI * 2); c.fillStyle = "#7a5230"; c.fill();
    shine(c, -14, -15, 9, 5, -0.7, 0.7);
  },
  peanut(c) {
    c.rotate(0.55);
    const body = () => {
      c.beginPath();
      c.moveTo(-20, -40); c.bezierCurveTo(-34, -40, -34, -8, -20, -6);
      c.bezierCurveTo(-30, 0, -36, 34, -18, 40);
      c.bezierCurveTo(-4, 44, 6, 38, 20, 40);
      c.bezierCurveTo(36, 36, 34, 4, 20, -2);
      c.bezierCurveTo(34, -10, 32, -42, 18, -40);
      c.bezierCurveTo(6, -44, -8, -42, -20, -40);
      c.closePath();
    };
    c.save(); c.rotate(-Math.PI / 2); c.scale(1, 0.9); body();
    c.fillStyle = lin(c, -30, -30, 30, 40, [[0, "#f2d9a6"], [0.6, "#d4a763"], [1, "#a97a38"]]);
    c.fill(); stroke(c, "rgba(100,60,20,.9)"); c.restore();
    c.fillStyle = "rgba(120,75,30,.45)";
    for (let i = 0; i < 16; i++) {
      const a = (i * 2.399) % 6.28, r = 8 + (i % 5) * 6;
      c.beginPath(); c.arc(Math.cos(a) * r * 1.3, Math.sin(a) * r * 0.5, 1.8, 0, 7); c.fill();
    }
    shine(c, -18, -10, 14, 4, -0.15, 0.4);
  },
  pecan(c) {
    c.rotate(0.4);
    c.beginPath();
    c.moveTo(0, -46);
    c.bezierCurveTo(30, -26, 34, 18, 0, 40);
    c.bezierCurveTo(-34, 18, -30, -26, 0, -46);
    c.fillStyle = lin(c, -26, -30, 26, 36, [[0, "#b8603a"], [0.5, "#8a3b1c"], [1, "#4f2010"]]);
    c.fill(); stroke(c, "rgba(40,15,5,.9)");
    c.strokeStyle = "rgba(30,10,4,.45)"; c.lineWidth = 2.4;
    for (const o of [-16, -6, 6, 16]) { c.beginPath(); c.moveTo(o * 0.2, -38); c.quadraticCurveTo(o * 1.4, 0, o * 0.4, 34); c.stroke(); }
    shine(c, -13, -12, 5, 17, 0.2, 0.5);
  },
  pistachio(c) {
    c.rotate(-0.4);
    c.beginPath(); c.ellipse(0, 4, 27, 38, 0, 0, Math.PI * 2);
    c.fillStyle = lin(c, -24, -30, 26, 40, [[0, "#f4e4bb"], [1, "#caa66a"]]); c.fill(); stroke(c, "rgba(110,75,30,.9)");
    // split opening with kernel
    c.beginPath(); c.ellipse(0, -2, 15, 27, 0, 0, Math.PI * 2);
    c.fillStyle = "#6e4f2b"; c.fill();
    c.beginPath(); c.ellipse(0, -1, 12, 24, 0, 0, Math.PI * 2);
    c.fillStyle = rad(c, 0, -1, 2, 26, [[0, "#c9e66b"], [0.6, "#8dbb3a"], [1, "#5d8a20"]], -4, -8); c.fill();
    c.beginPath(); c.ellipse(0, -1, 12, 24, 0, 0, Math.PI * 2); stroke(c, "rgba(40,70,10,.7)", 2);
    shine(c, -5, -12, 3, 8, 0.1, 0.65);
  },
  walnut(c) {
    for (const s of [-1, 1]) {
      c.beginPath(); c.ellipse(s * 15, 0, 25, 34, s * 0.12, 0, Math.PI * 2);
      c.fillStyle = rad(c, s * 15, 0, 3, 38, [[0, "#ecc99a"], [0.6, "#c99a62"], [1, "#936636"]], s * 15 - 8, -14);
      c.fill(); stroke(c, "rgba(90,55,20,.9)");
    }
    c.strokeStyle = "rgba(95,60,25,.7)"; c.lineWidth = 2.2;
    for (const s of [-1, 1]) {
      for (const [y, r] of [[-16, 10], [0, 12], [16, 9]]) {
        c.beginPath(); c.arc(s * 17, y, r, s > 0 ? 1.9 : -0.3, s > 0 ? 4.4 : 2.2); c.stroke();
      }
    }
    c.beginPath(); c.moveTo(0, -33); c.quadraticCurveTo(-4, 0, 0, 33); stroke(c, "rgba(70,40,10,.85)", 2.5);
    shine(c, -20, -14, 5, 11, 0.4, 0.4);
  },
  apricot(c) {
    c.rotate(-0.3);
    c.beginPath(); c.ellipse(0, 0, 40, 32, 0, 0, Math.PI * 2);
    c.fillStyle = rad(c, 0, 0, 4, 46, [[0, "#ffc561"], [0.6, "#f08a22"], [1, "#c25a10"]], -10, -12); c.fill();
    stroke(c, "rgba(130,50,5,.8)");
    c.beginPath(); c.ellipse(0, 3, 15, 11, 0, 0, Math.PI * 2);
    c.fillStyle = "rgba(150,60,10,.5)"; c.fill();
    c.beginPath(); c.ellipse(0, 1, 11, 7, 0, 0, Math.PI * 2);
    c.fillStyle = "rgba(255,200,110,.5)"; c.fill();
    c.strokeStyle = "rgba(140,55,8,.45)"; c.lineWidth = 2;
    for (const a of [0.5, 1.4, 2.6, 3.7, 4.8, 5.7]) {
      c.beginPath(); c.arc(0, 0, 28, a, a + 0.5); c.stroke();
    }
    shine(c, -18, -16, 12, 4, -0.5, 0.45);
  },
  fig(c) {
    c.beginPath();
    c.moveTo(-7, -42); c.bezierCurveTo(-7, -22, -38, -10, -36, 12);
    c.bezierCurveTo(-34, 44, 34, 44, 36, 12);
    c.bezierCurveTo(38, -10, 7, -22, 7, -42); c.closePath();
    c.fillStyle = lin(c, -30, -20, 30, 40, [[0, "#9b6177"], [0.55, "#6a3a4d"], [1, "#3f2030"]]); c.fill();
    stroke(c, "rgba(35,15,25,.9)");
    c.fillStyle = "#7d5a3a"; c.fillRect(-5, -48, 10, 10);
    c.strokeStyle = "rgba(230,190,160,.5)"; c.lineWidth = 2;
    for (const [x, a] of [[-14, 0.1], [0, 0], [14, -0.1]] as const) {
      c.beginPath(); c.moveTo(x * 0.6, -22); c.quadraticCurveTo(x * 1.5, 8, x + a * 20, 36); c.stroke();
    }
    c.fillStyle = "rgba(240,215,180,.55)";
    for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(-18 + (i * 13) % 38, 4 + ((i * 17) % 30), 2, 0, 7); c.fill(); }
    shine(c, -16, 2, 4, 14, 0.1, 0.35);
  },
  banana(c) {
    for (const [x, y, r, rot] of [[10, -8, 30, 0.2], [-8, 8, 33, 0]] as const) {
      c.save(); c.translate(x, y); c.rotate(rot);
      c.beginPath(); c.ellipse(0, 0, r, r * 0.97, 0, 0, Math.PI * 2);
      c.fillStyle = rad(c, 0, 0, 4, r + 4, [[0, "#ffe9a0"], [0.7, "#f2c24a"], [1, "#c98a1a"]], -8, -8); c.fill();
      stroke(c, "rgba(130,80,10,.85)");
      c.beginPath(); c.arc(0, 0, r - 7, 0, 7); stroke(c, "rgba(150,100,20,.35)", 2);
      c.fillStyle = "rgba(110,70,20,.75)";
      for (let i = 0; i < 5; i++) { const a = i * 1.257; c.beginPath(); c.arc(Math.cos(a) * 11, Math.sin(a) * 11, 2.2, 0, 7); c.fill(); }
      c.restore();
    }
  },
  mix(c) {
    const bits: [number, number, number, string, string][] = [
      [-18, -14, 15, "#7a2d5b", "#4a1638"],  // raisin
      [16, -16, 14, "#e23a45", "#9a1a28"],   // cranberry
      [-2, 8, 17, "#f5a02a", "#c0690f"],     // apricot
      [24, 14, 13, "#94c93c", "#5f8d1c"],    // kiwi
      [-26, 18, 12, "#e7c47e", "#b38a40"],   // almond sliver
    ];
    for (const [x, y, r, a, b] of bits) {
      c.beginPath(); c.ellipse(x, y, r, r * 0.85, x * 0.05, 0, Math.PI * 2);
      c.fillStyle = rad(c, x, y, 2, r + 4, [[0, a], [1, b]], x - 4, y - 4); c.fill();
      stroke(c, "rgba(40,20,10,.7)", 2.2);
      shine(c, x - r * 0.35, y - r * 0.35, r * 0.28, r * 0.15, -0.6, 0.55);
    }
  },
  kiwi(c) {
    c.beginPath(); c.arc(0, 0, 38, 0, Math.PI * 2);
    c.fillStyle = "#8a6038"; c.fill(); stroke(c, "rgba(60,35,10,.9)");
    c.beginPath(); c.arc(0, 0, 33, 0, Math.PI * 2);
    c.fillStyle = rad(c, 0, 0, 6, 34, [[0, "#e6f59a"], [0.5, "#9bd13d"], [1, "#5ea51e"]]); c.fill();
    c.strokeStyle = "rgba(240,255,190,.55)"; c.lineWidth = 1.6;
    for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; c.beginPath(); c.moveTo(Math.cos(a) * 9, Math.sin(a) * 9); c.lineTo(Math.cos(a) * 28, Math.sin(a) * 28); c.stroke(); }
    c.beginPath(); c.ellipse(0, 0, 10, 9, 0, 0, Math.PI * 2); c.fillStyle = "#f7fbd8"; c.fill();
    c.fillStyle = "#1c1610";
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; c.beginPath(); c.ellipse(Math.cos(a) * 17, Math.sin(a) * 17, 2.2, 3.6, a + 1.57, 0, 7); c.fill(); }
    shine(c, -18, -20, 9, 3.5, -0.7, 0.35);
  },
  raisin(c) {
    // a little pile of wrinkly raisins
    const bits: [number, number, number, number][] = [[-16, 10, 20, 0.5], [14, 12, 19, -0.4], [-2, -14, 21, 0.1]];
    for (const [x, y, r, rot] of bits) {
      c.save(); c.translate(x, y); c.rotate(rot);
      c.beginPath(); c.ellipse(0, 0, r, r * 0.74, 0, 0, Math.PI * 2);
      c.fillStyle = rad(c, 0, 0, 2, r + 4, [[0, "#9a5a86"], [0.6, "#6a2f5c"], [1, "#3c1634"]], -6, -6); c.fill();
      stroke(c, "rgba(35,10,30,.9)", 2.6);
      c.strokeStyle = "rgba(210,150,190,.45)"; c.lineWidth = 1.6;
      for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(-r * 0.6, i * 4); c.quadraticCurveTo(0, i * 4 + 3, r * 0.6, i * 4 - 1); c.stroke(); }
      shine(c, -r * 0.35, -r * 0.3, r * 0.28, r * 0.12, -0.5, 0.5);
      c.restore();
    }
  },
  cranberry(c) {
    for (const [x, y, r] of [[-17, 12, 19], [17, 10, 18], [0, -14, 20]] as const) {
      c.beginPath(); c.ellipse(x, y, r, r * 0.9, 0, 0, Math.PI * 2);
      c.fillStyle = rad(c, x, y, 2, r + 4, [[0, "#ff7a86"], [0.55, "#d92a44"], [1, "#8a1026"]], x - 6, y - 6); c.fill();
      stroke(c, "rgba(70,5,20,.9)", 2.6);
      c.fillStyle = "rgba(255,225,225,.35)";
      for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(x - 8 + ((i * 7) % 17), y - 5 + ((i * 11) % 14), 1.6, 0, 7); c.fill(); }
      c.beginPath(); c.arc(x + r * 0.3, y - r * 0.55, 3, 0, 7); c.fillStyle = "#5a1020"; c.fill();
      shine(c, x - r * 0.4, y - r * 0.4, r * 0.3, r * 0.14, -0.6, 0.6);
    }
  },
  date(c) {
    c.rotate(-0.5);
    c.beginPath();
    c.moveTo(-40, 0); c.bezierCurveTo(-40, -26, -10, -30, 10, -28); c.bezierCurveTo(32, -26, 42, -14, 42, 0);
    c.bezierCurveTo(42, 16, 30, 28, 8, 28); c.bezierCurveTo(-14, 28, -40, 24, -40, 0); c.closePath();
    c.fillStyle = lin(c, -30, -26, 30, 30, [[0, "#b97a46"], [0.5, "#7d4519"], [1, "#4a230a"]]); c.fill();
    stroke(c, "rgba(40,18,5,.92)");
    c.strokeStyle = "rgba(230,175,110,.4)"; c.lineWidth = 1.8;
    for (const y of [-14, -6, 2, 10, 18]) { c.beginPath(); c.moveTo(-30, y + 3); c.bezierCurveTo(-10, y - 4, 14, y + 5, 34, y - 1); c.stroke(); }
    c.fillStyle = "#4a230a"; c.beginPath(); c.ellipse(-38, 0, 4, 6, 0, 0, 7); c.fill();
    shine(c, -12, -15, 16, 3.4, -0.1, 0.4);
  },
  mango(c) {
    c.rotate(-0.35);
    const rr = (x: number, y: number, w: number, h: number, r: number) => {
      c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    };
    rr(-42, -17, 84, 34, 16);
    c.fillStyle = lin(c, 0, -17, 0, 17, [[0, "#ffd95a"], [0.5, "#f7ab1c"], [1, "#d9780b"]]); c.fill();
    stroke(c, "rgba(140,70,5,.85)");
    c.strokeStyle = "rgba(255,240,170,.55)"; c.lineWidth = 2;
    for (const y of [-8, -1, 6, 12]) { c.beginPath(); c.moveTo(-34, y); c.bezierCurveTo(-10, y - 3, 10, y + 3, 34, y); c.stroke(); }
    shine(c, -14, -10, 20, 3, 0, 0.45);
  },
};

export type SpriteSet = {
  food: Record<FoodId, HTMLCanvasElement>;
  golden: Record<FoodId, HTMLCanvasElement>;
  coal: HTMLCanvasElement;
  snow: HTMLCanvasElement;
  star: HTMLCanvasElement;
};

function drawCoal(c: Ctx) {
  const pts: [number, number][] = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    const r = 34 + ((i * 53) % 11) - 3;
    pts.push([Math.cos(a) * r, Math.sin(a) * r * 0.9]);
  }
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fillStyle = rad(c, 0, 0, 4, 44, [[0, "#4a3a36"], [0.6, "#241a18"], [1, "#0c0807"]], -10, -12);
  c.fill();
  stroke(c, "#050303", 3);
  // glowing cracks
  c.save();
  c.shadowColor = "#ff7a00"; c.shadowBlur = 10;
  c.strokeStyle = "#ffae2b"; c.lineWidth = 3; c.lineCap = "round";
  const cracks: [number, number][][] = [
    [[-24, -6], [-10, 2], [-4, 14], [6, 18]],
    [[4, -26], [8, -10], [20, -2], [26, 8]],
    [[-12, 20], [-2, 30]],
  ];
  for (const k of cracks) { c.beginPath(); k.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }
  c.fillStyle = "#ffd36b";
  for (const [x, y] of [[-4, 14], [8, -10], [-24, -6]]) { c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fill(); }
  c.restore();
  shine(c, -14, -16, 8, 3, -0.7, 0.18);
}

function drawSnow(c: Ctx) {
  // a chunky icy snowball: white core, blue rim, a snowflake so it never reads as a nut
  c.beginPath(); c.arc(0, 0, 36, 0, Math.PI * 2);
  c.fillStyle = rad(c, 0, 0, 4, 42, [[0, "#ffffff"], [0.55, "#dff3ff"], [1, "#7fc4f2"]], -10, -12);
  c.fill();
  stroke(c, "#2b5f9e", 3.2);
  c.save();
  c.strokeStyle = "#5aa6e6"; c.lineWidth = 3; c.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    c.beginPath(); c.moveTo(ca * 5, sa * 5); c.lineTo(ca * 21, sa * 21); c.stroke();
    for (const k of [-1, 1]) {
      c.beginPath(); c.moveTo(ca * 14, sa * 14);
      c.lineTo(Math.cos(a + k * 0.7) * 20, Math.sin(a + k * 0.7) * 20); c.stroke();
    }
  }
  c.restore();
  c.fillStyle = "rgba(255,255,255,.9)";
  for (const [x, y, r] of [[-22, 14, 3], [24, -14, 2.6], [10, 26, 2.2]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  shine(c, -16, -20, 9, 3.5, -0.7, 0.55);
}

function drawStar(c: Ctx) {
  c.translate(0, 0);
  c.fillStyle = "#fff";
  c.shadowColor = "#fff"; c.shadowBlur = 8;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 44 : 7;
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath(); c.fill();
}

/** Draws one sprite on a fresh transparent px×px canvas (the art is procedural, so it is crisp at any size). */
function paint(px: number, fn: (c: Ctx) => void): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = cv.height = px;
  const c = cv.getContext("2d")!;
  c.translate(px / 2, px / 2); c.scale(px / 100, px / 100);
  fn(c);
  return cv;
}

/** A food at any size; `golden` = the gold-tinted version used for the golden item. */
export function renderFood(id: FoodId, px: number, golden = false): HTMLCanvasElement {
  const cv = paint(px, draw[id]);
  if (!golden) return cv;
  const gv = document.createElement("canvas");
  gv.width = gv.height = px;
  const g = gv.getContext("2d")!, k = px / SPRITE_PX;
  g.drawImage(cv, 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = lin(g, 0, 20 * k, px, px - 10 * k, [[0, "#fff6b0"], [0.35, "#ffd23a"], [0.7, "#f0a500"], [1, "#fff0a0"]]);
  g.globalAlpha = 0.88; g.fillRect(0, 0, px, px);
  g.globalAlpha = 0.3; g.drawImage(cv, 0, 0);
  g.globalAlpha = 1;
  return gv;
}

/** Coal, snowball or the bonus star at any size. */
export function renderHazard(kind: "coal" | "snow" | "star", px: number): HTMLCanvasElement {
  return paint(px, kind === "coal" ? drawCoal : kind === "snow" ? drawSnow : drawStar);
}

let cache: SpriteSet | null = null;
export function getSprites(): SpriteSet {
  if (cache) return cache;
  const food = {} as SpriteSet["food"];
  const golden = {} as SpriteSet["golden"];
  (Object.keys(draw) as FoodId[]).forEach((id) => {
    food[id] = renderFood(id, SPRITE_PX);
    golden[id] = renderFood(id, SPRITE_PX, true);
  });
  cache = { food, golden, coal: renderHazard("coal", SPRITE_PX), snow: renderHazard("snow", SPRITE_PX), star: renderHazard("star", SPRITE_PX) };
  return cache;
}

/** Small helper for DOM use (legend, menu): returns a data URL of a food sprite. */
export function spriteDataUrl(id: FoodId, golden = false): string {
  const s = getSprites();
  return (golden ? s.golden : s.food)[id].toDataURL();
}
