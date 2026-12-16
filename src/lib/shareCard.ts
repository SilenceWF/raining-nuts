import { W, foodsFor, FoodId, Group } from "@/game/config";
import { TEAMS } from "@/game/teams";
import { renderBackground } from "@/game/scene";
import { skyAt } from "@/game/daytime";
import { getSprites } from "@/game/sprites";
import { bigText, dfont, FONT_BODY } from "@/game/vfx";
import { Lang, tr } from "@/game/i18n";
import { drawHat } from "./hat";
import { loadImage } from "./client";

export interface CardInput {
  nickname: string; avatar: string | null; score: number; place: number | null;
  caught: number; goldens: number; bestStreak: number; lang: Lang; url: string;
  /** team + whether this score is the final's (adds the team pill / FINAL badge) */
  group?: Group | null; final?: boolean;
}

const CW = 1080, CH = 1920;          // 9:16 – perfect for stories / status
const S = CW / W;                    // the 450×800 game scene scaled up 2.4×

const rr = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

function defaultFace(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const g = c.createLinearGradient(x, y - r, x, y + r); g.addColorStop(0, "#ffe0bd"); g.addColorStop(1, "#f2b98c");
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  c.fillStyle = "#3a2a22"; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + s * r * 0.36, y - r * 0.1, r * 0.11, r * 0.15, 0, 0, 7); c.fill(); }
  c.fillStyle = "rgba(255,110,120,.5)"; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * r * 0.58, y + r * 0.26, r * 0.19, 0, 7); c.fill(); }
  c.strokeStyle = "#7a2a2a"; c.lineWidth = r * 0.1; c.lineCap = "round"; c.beginPath(); c.arc(x, y + r * 0.2, r * 0.35, 0.2, Math.PI - 0.2); c.stroke();
  c.fillStyle = "#6b3f24"; c.beginPath(); c.ellipse(x, y - r + r * 0.13, r * 1.06, r * 0.35, 0, 0, 7); c.fill();
}

/** Renders the share image (PNG blob): night/day scene for the player's local time, selfie with a Santa hat, score & place. */
export async function makeShareCard(i: CardInput): Promise<Blob> {
  const t = tr(i.lang);
  await Promise.race([
    Promise.all([document.fonts.load('120px "Bangers"', "Aa0"), document.fonts.load('700 30px "Fredoka Variable"', "Aa0"), document.fonts.load('700 30px "Comfortaa"', "Αα")]),
    new Promise((r) => setTimeout(r, 1500)),
  ]).catch(() => null);
  const avatar = i.avatar ? await loadImage(i.avatar).catch(() => null) : null;

  const cv = document.createElement("canvas"); cv.width = CW; cv.height = CH;
  const c = cv.getContext("2d")!;

  // scene (same landscape as the game, for the player's real time of day)
  c.drawImage(renderBackground(1, S, skyAt()), 0, 0, CW, CH);
  const shade = c.createLinearGradient(0, 0, 0, CH);
  shade.addColorStop(0, "rgba(6,10,45,.55)"); shade.addColorStop(0.5, "rgba(6,10,45,.12)"); shade.addColorStop(1, "rgba(6,10,45,0)");
  c.fillStyle = shade; c.fillRect(0, 0, CW, CH);

  // snow + decorative nuts around the edges
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  c.fillStyle = "#fff";
  for (let k = 0; k < 90; k++) { c.globalAlpha = 0.35 + rnd() * 0.5; c.beginPath(); c.arc(rnd() * CW, rnd() * CH * 0.92, 2 + rnd() * 5, 0, 7); c.fill(); }
  c.globalAlpha = 1;
  const sp = getSprites();
  const ids = foodsFor(i.final || !i.group ? "mixed" : i.group).map((f) => f.id) as FoodId[];
  const deco: [number, number, number, number, boolean][] = [
    [110, 640, 150, -0.4, false], [960, 560, 170, 0.5, true], [90, 1240, 160, 0.3, false], [985, 1180, 150, -0.6, false],
    [150, 960, 120, 0.8, true], [930, 880, 130, -0.2, false],
  ];
  deco.forEach(([x, y, size, rot, gold], n) => {
    const id = ids[(n * 3 + 2) % ids.length];
    c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha = 0.95;
    if (gold) { const g = c.createRadialGradient(0, 0, 10, 0, 0, size); g.addColorStop(0, "rgba(255,236,140,.7)"); g.addColorStop(1, "rgba(255,200,40,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, size, 0, 7); c.fill(); }
    c.drawImage((gold ? sp.golden : sp.food)[id], -size / 2, -size / 2, size, size); c.restore();
  });

  // header
  c.font = `700 36px ${FONT_BODY}`; c.textAlign = "center"; c.textBaseline = "middle";
  const tag = t.partyTag.toUpperCase(), tw = c.measureText(tag).width + 70;
  c.fillStyle = "rgba(255,255,255,.2)"; rr(c, CW / 2 - tw / 2, 128, tw, 64, 32); c.fill();
  c.fillStyle = "#e6f4ff"; c.fillText(tag, CW / 2, 161);
  bigText(c, t.appTitle.toUpperCase(), CW / 2, 280, 124, "#ffffff", "#ffd23a", -0.02);

  // team / final pill
  if (i.group || i.final) {
    const m = i.group ? TEAMS[i.group] : null;
    const label = i.final ? `${m ? m.emoji + " " : ""}${t.phaseFinal}` : `${m!.emoji} ${m!.name[i.lang]}`;
    c.font = `700 40px ${FONT_BODY}`;
    const pw = c.measureText(label).width + 90, py = 930;
    c.fillStyle = i.final ? "#ffd23a" : m!.dark; rr(c, CW / 2 - pw / 2, py, pw, 68, 34); c.fill();
    c.strokeStyle = i.final ? "#fff" : m!.color; c.lineWidth = 6; c.stroke();
    c.fillStyle = i.final ? "#5a2b00" : "#fff"; c.fillText(label, CW / 2, py + 36);
  }

  // selfie with a Santa hat
  const ax = CW / 2, ay = 700, ar = 190;
  c.save(); c.shadowColor = "rgba(0,0,30,.5)"; c.shadowBlur = 40; c.shadowOffsetY = 14;
  c.fillStyle = "#ffd23a"; c.beginPath(); c.arc(ax, ay, ar + 22, 0, 7); c.fill(); c.restore();
  c.fillStyle = "#fff"; c.beginPath(); c.arc(ax, ay, ar + 10, 0, 7); c.fill();
  c.save(); c.beginPath(); c.arc(ax, ay, ar, 0, 7); c.clip();
  if (avatar) { const m = Math.min(avatar.naturalWidth, avatar.naturalHeight); c.drawImage(avatar, (avatar.naturalWidth - m) / 2, (avatar.naturalHeight - m) / 2, m, m, ax - ar, ay - ar, ar * 2, ar * 2); }
  else defaultFace(c, ax, ay, ar);
  c.restore();
  drawHat(c, ax + 30, ay - ar + 6, ar * 1.5, -0.2);

  // nickname + score
  bigText(c, i.nickname, CW / 2, 1075, 92, "#ffffff", "#cfe9ff", 0);
  c.font = `700 40px ${FONT_BODY}`; c.fillStyle = "rgba(255,255,255,.95)"; c.strokeStyle = "rgba(10,20,60,.7)"; c.lineWidth = 8; c.lineJoin = "round";
  c.strokeText(t.cardScore, CW / 2 - (i.place ? 150 : 0), 1160); c.fillText(t.cardScore, CW / 2 - (i.place ? 150 : 0), 1160);
  c.font = dfont(260, String(i.score));
  const sx = CW / 2 - (i.place ? 150 : 0);
  c.lineWidth = 34; c.strokeStyle = "#2a0a24"; c.strokeText(String(i.score), sx, 1320);
  const sg = c.createLinearGradient(0, 1200, 0, 1440); sg.addColorStop(0, "#ffffff"); sg.addColorStop(1, "#ffc21f");
  c.fillStyle = sg; c.fillText(String(i.score), sx, 1320);

  // place badge
  if (i.place) {
    const bx = CW / 2 + (c.measureText(String(i.score)).width / 2) + 40, by = 1300;
    const medal = i.place <= 3;
    const bw = 230, bh = 240, x0 = Math.min(bx, CW - bw - 50);
    c.fillStyle = medal ? "#ffd23a" : "rgba(255,255,255,.22)"; rr(c, x0, by - bh / 2, bw, bh, 40); c.fill();
    c.strokeStyle = "#fff"; c.lineWidth = 6; c.stroke();
    c.fillStyle = medal ? "#5a2b00" : "#e6f4ff"; c.font = `700 ${i.final ? 27 : 34}px ${FONT_BODY}`; c.fillText(i.final ? t.finalPlace.toUpperCase() : t.cardPlace, x0 + bw / 2, by - 70);
    c.font = dfont(120, `#${i.place}`); c.fillStyle = medal ? "#7a1020" : "#ffd23a"; c.fillText(`#${i.place}`, x0 + bw / 2, by + 10);
    if (medal) { c.font = `70px ${FONT_BODY}`; c.fillText(["🥇", "🥈", "🥉"][i.place - 1], x0 + bw / 2, by + 85); }
  }

  // stats
  const stats: [number, string][] = [[i.caught, t.cardCaught], [i.goldens, t.cardGoldens], [i.bestStreak, t.cardStreak]];
  const cw3 = 290, gap = 30, x00 = (CW - (cw3 * 3 + gap * 2)) / 2;
  stats.forEach(([n, label], k) => {
    const x = x00 + k * (cw3 + gap);
    c.fillStyle = "rgba(10,20,70,.62)"; rr(c, x, 1500, cw3, 170, 36); c.fill();
    c.strokeStyle = "rgba(255,255,255,.3)"; c.lineWidth = 4; c.stroke();
    c.fillStyle = "#ffd23a"; c.font = dfont(84, String(n)); c.fillText(String(n), x + cw3 / 2, 1560);
    c.fillStyle = "#fff"; c.font = `700 30px ${FONT_BODY}`; c.fillText(label, x + cw3 / 2, 1634);
  });

  // call to action + link (on the snow)
  bigText(c, i.lang === "el" ? "ΜΠΟΡΕΙΣ ΝΑ ΜΕ ΝΙΚΗΣΕΙΣ;" : "CAN YOU BEAT ME?", CW / 2, 1745, 70, "#ffffff", "#ffd23a", -0.02);
  c.font = `700 44px ${FONT_BODY}`; c.fillStyle = "#14206a";
  c.fillText(i.url.replace(/^https?:\/\//, "").replace(/\/$/, ""), CW / 2, 1850);

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), "image/png"));
}
