import {
  W, H, BASKET_Y, BASKET_HALF_W, BASKET_MAX_SPEED, KEY_HOP, KEY_HOLD_DELAY, KEY_GLIDE, STUN_TIME, STUN_SPEED_FACTOR, COAL_PENALTY, GOLDEN_MULT,
  POOL_SIZE, TOTAL_ITEMS, ITEMS_PER_WAVE, WAVES, FOOD_BY_ID, FoodId, SNOW_STUN, COMBO_STEP, COMBO_MAX, comboMult,
} from "./config";
import { buildPool, PoolItem } from "./pool";
import type { Skin } from "./config";
import { STRIPES, TEAMS } from "./teams";
import { getSprites, SpriteSet, SPRITE_LOGICAL } from "./sprites";
import { Fx, FONT_DISPLAY, FONT_BODY, XMAS, bigText, drawSpeedLines, easeOutBack, glowBlob } from "./vfx";
import { Scene, GROUND_Y } from "./scene";
import { AudioEngine } from "./audio";
import { Lang, tr } from "./i18n";

type Ctx = CanvasRenderingContext2D;

// roundRect() is missing on older phones (Safari < 16, old Android WebViews) – tiny polyfill.
if (typeof window !== "undefined" && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (this: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[] = 0) {
    const rr = Math.min(Array.isArray(r) ? r[0] : r, w / 2, h / 2);
    this.moveTo(x + rr, y); this.arcTo(x + w, y, x + w, y + h, rr); this.arcTo(x + w, y + h, x, y + h, rr);
    this.arcTo(x, y + h, x, y, rr); this.arcTo(x, y, x + w, y, rr); this.closePath();
  } as CanvasRenderingContext2D["roundRect"];
}

export interface RunResult {
  score: number; caught: number; goldens: number; coalsHit: number; coalsDodged: number;
  missed: number; bestStreak: number; snowHit: number; seed: number;
}

export interface GameOpts {
  canvas: HTMLCanvasElement;
  avatar: CanvasImageSource | null;
  nickname: string;
  lang: Lang;
  audio: AudioEngine;
  seed?: number;
  /** which items fall: a team's own kind, or everything (final) */
  skin?: Skin;
  /** HUD chip + countdown label, e.g. "🥜 Team Nuts" / "THE FINAL" */
  teamLabel?: string;
  reducedMotion?: boolean;
  onEnd: (r: RunResult) => void;
}

interface Faller {
  item: PoolItem; x: number; y: number; rot: number; vr: number;
  state: "fall" | "caught" | "missed"; age: number; trail: number; fromX: number;
}

const SIM_DT = 1 / 120;
const SPAWN_Y = -40;
const MISS_Y = GROUND_Y - 6;
const FALL_DIST = BASKET_Y - SPAWN_Y;
const CATCH_TOL = BASKET_HALF_W - 4;
const COUNTDOWN = 3;

export class Game {
  readonly seed: number;
  readonly skin: Skin;
  pool: PoolItem[];
  state: "countdown" | "playing" | "ending" | "done" = "countdown";
  paused = false;
  gt = 0;                // game time (seconds of play)
  cd = 0;                // countdown timer
  goT = 0;
  spawnIdx = 0;
  resolved = 0;
  fallers: Faller[] = [];
  score = 0;
  shown = 0;
  scorePulse = 0; scoreColor = "#ffd23a";
  streak = 0;
  foodsDone = 0;         // foods resolved (caught or fallen) – drives "items left"
  stats = { caught: 0, goldens: 0, coalsHit: 0, coalsDodged: 0, missed: 0, bestStreak: 0, snowHit: 0 };

  // basket
  bx = W / 2; bvx = 0; target = W / 2;
  squash = 0; squashV = 0; lean = 0;
  stun = 0; ice = 0; iceMax = SNOW_STUN; hits = 0; blink = 0;

  fx = new Fx();
  scene = new Scene();
  sprites!: SpriteSet;
  banner: { text: string; t: number } | null = null;
  endT = 0;
  freeze = 0;
  comboFlash = 0;
  time = 0;
  private acc = 0;
  private last = 0;
  private raf = 0;
  private ctx: Ctx;
  private scale = 1;
  private offX = 0; private offY = 0; private dprK = 1;
  private keys = new Set<string>();
  private lastDir = 0; private keyHeld = 0;
  // adaptive quality: if the device can't hold ~60 fps the combo flames / glow are toned down until it can again
  private frameEma = 1 / 60; private slowT = 0; private fastT = 0; lite = false;
  private dragBase = 0; private dragStart = 0; private dragging = false;
  private ended = false;
  private smokeT = 0;
  private flameT = 0;
  comboTier = 0;         // 0 none · 1 gold flames (x1.5+) · 2 blue flames (x2.0 max)
  private cdTick = -1;
  private cleanup: (() => void)[] = [];
  private t: ReturnType<typeof tr>;

  constructor(private o: GameOpts) {
    this.seed = o.seed ?? ((Math.random() * 2 ** 31) | 0);
    this.skin = o.skin ?? "mixed";
    this.pool = buildPool(this.seed, this.skin);
    this.ctx = o.canvas.getContext("2d")!;
    this.t = tr(o.lang);
    this.fx.reduced = !!o.reducedMotion;
    this.sprites = getSprites();
    this.bindInput();
  }

  // ── lifecycle ──────────────────────────────────────────────
  start() {
    this.resizeToCanvas();
    this.o.audio.play("none");
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
    const onVis = () => { if (document.hidden && this.state === "playing") this.paused = true; };
    document.addEventListener("visibilitychange", onVis);
    this.cleanup.push(() => document.removeEventListener("visibilitychange", onVis));
  }
  destroy() {
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    this.cleanup = [];
  }
  resizeToCanvas() {
    const cv = this.o.canvas;
    this.scale = Math.min(cv.width / W, cv.height / H);
    this.offX = (cv.width - W * this.scale) / 2;
    this.offY = (cv.height - H * this.scale) / 2;
    this.scene.resize(this.scale);
  }
  setTarget(x: number) { this.target = Math.max(BASKET_HALF_W, Math.min(W - BASKET_HALF_W, x)); }

  private bindInput() {
    const cv = this.o.canvas;
    const lx = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return (((e.clientX - r.left) * (cv.width / r.width)) - this.offX) / this.scale; };
    const down = (e: PointerEvent) => {
      if (this.paused) { this.paused = false; return; }
      this.dragging = true; this.dragStart = lx(e); this.dragBase = this.bx;
      if (e.pointerType === "mouse") this.setTarget(lx(e));
      cv.setPointerCapture?.(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "mouse") this.setTarget(lx(e));
      else if (this.dragging) this.setTarget(this.dragBase + (lx(e) - this.dragStart) * 1.2);
    };
    const up = () => { this.dragging = false; };
    const dirOf = (k: string) => (k === "arrowleft" || k === "a" ? -1 : k === "arrowright" || k === "d" ? 1 : 0);
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (e.key === "Escape" && this.state === "playing") this.paused = !this.paused;
      if (["arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      const dir = dirOf(k);
      if (dir && !e.repeat && !this.paused) {   // a tap = one small hop; holding it on starts the glide (see updateBasket)
        this.lastDir = dir; this.keyHeld = 0;
        this.setTarget(this.bx + dir * KEY_HOP);
      }
    };
    const ku = (e: KeyboardEvent) => {
      this.keys.delete(e.key.toLowerCase());
      if (!dirOf(e.key.toLowerCase())) return;
      const d = this.keyDir();
      if (!d) { if (this.keyHeld > KEY_HOLD_DELAY) this.setTarget(this.bx); }   // let go while gliding → stop right here, no sliding (a quick tap finishes its hop)
      else { this.lastDir = d; this.keyHeld = Math.max(this.keyHeld, KEY_HOLD_DELAY); }
    };
    const blur = () => { this.keys.clear(); this.setTarget(this.bx); };
    cv.addEventListener("pointerdown", down); cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku); window.addEventListener("blur", blur);
    this.cleanup.push(() => {
      cv.removeEventListener("pointerdown", down); cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerup", up); cv.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); window.removeEventListener("blur", blur);
    });
  }

  // ── main frame ─────────────────────────────────────────────
  private frame(dt: number) {
    this.time += dt;
    this.adaptQuality(dt);
    if (this.paused) { this.render(); return; }
    if (this.freeze > 0) { this.freeze -= dt; this.render(); return; }
    this.acc += dt;
    while (this.acc >= SIM_DT) { this.acc -= SIM_DT; this.step(SIM_DT); }
    this.render();
  }

  private adaptQuality(dt: number) {
    if (this.paused || this.state === "countdown") return;
    this.frameEma += (dt - this.frameEma) * 0.06;
    if (this.frameEma > 0.024) { this.slowT += dt; this.fastT = 0; } else if (this.frameEma < 0.019) { this.fastT += dt; this.slowT = 0; }
    if (!this.lite && this.slowT > 1.0) { this.lite = true; this.fx.fireCap = 36; }
    else if (this.lite && this.fastT > 5) { this.lite = false; this.fx.fireCap = 90; }
  }

  private step(dt: number) {
    this.scene.update(dt);
    this.updateBasket(dt);
    this.fx.update(dt);
    this.shown += (this.score - this.shown) * Math.min(1, dt * 10);
    if (Math.abs(this.score - this.shown) < 0.5) this.shown = this.score;
    this.scorePulse = Math.max(0, this.scorePulse - dt * 4);
    this.comboFlash = Math.max(0, this.comboFlash - dt * 3);
    if (this.banner) { this.banner.t += dt; if (this.banner.t > 1.7) this.banner = null; }

    if (this.state === "countdown") {
      this.cd += dt;
      const tick = Math.floor(this.cd);
      if (tick !== this.cdTick && tick < COUNTDOWN) { this.cdTick = tick; this.o.audio.tick(false); }
      if (this.cd >= COUNTDOWN) {
        this.state = "playing"; this.goT = 0.9;
        this.o.audio.tick(true);
        this.o.audio.play("game", 124);
        this.fx.ring(W / 2, 380, 260, "#ffd23a", 0.7, 14);
        this.fx.speed = 0.35; this.fx.speedColor = "#fff";
      }
      return;
    }
    this.goT = Math.max(0, this.goT - dt);

    if (this.state === "playing") {
      this.gt += dt;
      while (this.spawnIdx < TOTAL_ITEMS && this.pool[this.spawnIdx].spawnAt <= this.gt) this.spawn(this.pool[this.spawnIdx++]);
      this.updateFallers(dt);
      if (this.spawnIdx >= TOTAL_ITEMS && this.resolved >= TOTAL_ITEMS) this.finish();
    } else {
      this.updateFallers(dt);
      this.endT += dt;
      if (Math.random() < dt * 14) this.fx.confetti(Math.random() * W, 120 + Math.random() * 200, 4, XMAS, 320);
      if (this.endT > 2.1 && !this.ended) { this.ended = true; this.state = "done"; this.o.onEnd(this.result()); }
    }

    this.comboFlames(dt);

    // smoke from the damaged basket
    if (this.hits >= 2 && !this.fx.reduced) {
      this.smokeT -= dt;
      if (this.smokeT <= 0) { this.smokeT = 0.18; this.fx.add({ kind: "smoke", x: this.bx + (Math.random() - 0.5) * 70, y: BASKET_Y + 2, vy: -50, vx: (Math.random() - 0.5) * 20, life: 1, max: 1, size: 8, color: "#3a2a2a", grow: 18 }); }
    }
  }

  /** Flames licking out of the basket while a big combo is alive. */
  private comboFlames(dt: number) {
    const max = COMBO_STEP * 10, mid = COMBO_STEP * 5;
    this.comboTier = this.state === "playing" ? (this.streak >= max ? 2 : this.streak >= mid ? 1 : 0) : 0;
    if (!this.comboTier || this.fx.reduced) return;
    this.flameT -= dt;
    if (this.flameT > 0) return;
    const hot = this.comboTier === 2;
    this.flameT = (hot ? 0.016 : 0.045) * (this.lite ? 2 : 1);
    for (let i = 0; i < (hot && !this.lite ? 2 : 1); i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.fx.add({
        kind: "cfire", color: hot ? "blue" : "gold",
        x: this.bx + side * (20 + Math.random() * 38), y: BASKET_Y - 2 + Math.random() * 6,
        vx: this.bvx * 0.12 + (Math.random() - 0.5) * 26, vy: -(hot ? 150 : 100) - Math.random() * (hot ? 130 : 80),
        life: hot ? 0.55 : 0.4, max: hot ? 0.55 : 0.4, size: hot ? 15 + Math.random() * 10 : 10 + Math.random() * 6, drag: 0.6,
      });
    }
    if (hot && Math.random() < 0.2) this.fx.add({ kind: "star", x: this.bx + (Math.random() - 0.5) * 90, y: BASKET_Y - 10, vx: (Math.random() - 0.5) * 80, vy: -140 - Math.random() * 90, life: 0.55, max: 0.55, size: 5 + Math.random() * 4, rot: Math.random() * 6, vr: 5, color: "#bfeaff" });
  }

  /** a big combo going out: puff of smoke where the flames were */
  private lostCombo() {
    if (this.streak < COMBO_STEP * 5) return;
    this.fx.puff(this.bx, BASKET_Y - 6, 12);
    this.fx.pop(this.t.comboLost, this.bx, BASKET_Y - 150, 34, "#e2ecf8", "#8da6c8", { time: 0.9, vy: -30 });
  }

  private result(): RunResult {
    return { score: Math.round(this.score), caught: this.stats.caught, goldens: this.stats.goldens, coalsHit: this.stats.coalsHit, coalsDodged: this.stats.coalsDodged, missed: this.stats.missed, bestStreak: this.stats.bestStreak, snowHit: this.stats.snowHit, seed: this.seed };
  }

  private finish() {
    this.state = "ending"; this.endT = 0;
    this.o.audio.fanfare(this.score >= 1500);
    this.o.audio.stopMusic();
    this.fx.confetti(W / 2, 420, 90, XMAS, 700);
    this.fx.ring(W / 2, 400, 360, "#ffd23a", 0.9, 16);
    this.fx.flash = 0.5; this.fx.flashColor = "#fff7c8";
  }

  // ── basket ─────────────────────────────────────────────────
  /** -1 / 0 / 1 from the held keys (the most recent one wins when both are down) */
  private keyDir(): number {
    const L = this.keys.has("arrowleft") || this.keys.has("a"), R = this.keys.has("arrowright") || this.keys.has("d");
    return L === R ? (L ? this.lastDir : 0) : R ? 1 : -1;
  }

  private updateBasket(dt: number) {
    const dir = this.keyDir();
    if (dir) {
      this.keyHeld += dt;
      if (this.keyHeld > KEY_HOLD_DELAY) {      // held: glide, with the target never far ahead of the basket
        const nt = this.target + dir * KEY_GLIDE * dt;
        this.setTarget(dir > 0 ? Math.min(nt, this.bx + 40) : Math.max(nt, this.bx - 40));
      }
    }
    const target = this.target;
    this.stun = Math.max(0, this.stun - dt);
    if (this.ice > 0) {
      this.ice = Math.max(0, this.ice - dt);
      if (this.ice === 0 && this.state === "playing") this.thawFx();
    }
    const maxV = this.ice > 0 ? 0 : BASKET_MAX_SPEED * (this.stun > 0 ? STUN_SPEED_FACTOR : 1);
    const want = Math.max(-maxV, Math.min(maxV, (target - this.bx) * 16));
    this.bvx += (want - this.bvx) * Math.min(1, dt * (this.ice > 0 ? 60 : 24));
    this.bx = Math.max(BASKET_HALF_W, Math.min(W - BASKET_HALF_W, this.bx + this.bvx * dt));
    this.lean += ((this.bvx / BASKET_MAX_SPEED) * 0.16 - this.lean) * Math.min(1, dt * 12);
    // squash spring
    this.squashV += (-260 * this.squash - 14 * this.squashV) * dt;
    this.squash += this.squashV * dt;
    this.blink = Math.max(0, this.blink - dt);
  }

  // ── items ──────────────────────────────────────────────────
  private spawn(item: PoolItem) {
    this.fallers.push({ item, x: item.x, y: SPAWN_Y, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 3.2, state: "fall", age: 0, trail: 0, fromX: item.x });
    if (item.index % ITEMS_PER_WAVE === 0 && item.wave >= 1) {
      const final = item.wave === WAVES - 1;
      this.banner = { text: final ? this.t.finalWave : `${this.t.wave} ${item.wave + 1}`, t: 0 };
      this.o.audio.wave(final);
      this.o.audio.setTempo(124 + item.wave * 5);
      this.fx.speed = 0.4; this.fx.speedColor = final ? "#ffd23a" : "#fff";
    }
  }

  private updateFallers(dt: number) {
    for (let i = this.fallers.length - 1; i >= 0; i--) {
      const f = this.fallers[i];
      f.age += dt;
      if (f.state === "fall") {
        const u = (this.gt - f.item.spawnAt) / f.item.fallTime;
        const prevY = f.y;
        f.y = SPAWN_Y + FALL_DIST * u;
        f.rot += f.vr * dt;
        this.trail(f, dt);
        if (prevY < BASKET_Y && f.y >= BASKET_Y && Math.abs(f.x - this.bx) <= CATCH_TOL) { this.onCatch(f); continue; }
        if (f.y >= MISS_Y) this.onGround(f);
      } else if (f.state === "caught") {
        f.y += 160 * dt; f.x += (this.bx - f.x) * Math.min(1, dt * 10);
        if (f.age > 0.2) this.fallers.splice(i, 1);
      } else if (f.age > 0.55) this.fallers.splice(i, 1);
    }
  }

  private trail(f: Faller, dt: number) {
    f.trail -= dt;
    if (f.trail > 0 || this.fx.reduced) return;
    if (f.item.golden) {
      f.trail = 0.045;
      this.fx.add({ kind: "star", x: f.x + (Math.random() - 0.5) * 40, y: f.y + (Math.random() - 0.5) * 40, vx: (Math.random() - 0.5) * 30, vy: 20, life: 0.5, max: 0.5, size: 6 + Math.random() * 5, rot: Math.random() * 6, vr: 4, color: Math.random() < 0.5 ? "#fff3a0" : "#ffc01f" });
    } else if (f.item.kind === "snow") {
      f.trail = 0.05;
      this.fx.add({ kind: "puff", x: f.x + (Math.random() - 0.5) * 26, y: f.y - 8, vx: (Math.random() - 0.5) * 30, vy: -20, life: 0.45, max: 0.45, size: 4 + Math.random() * 4, color: "#e6f6ff", grav: 40, drag: 1.5 });
      if (Math.random() < 0.35) this.fx.add({ kind: "star", x: f.x + (Math.random() - 0.5) * 40, y: f.y + (Math.random() - 0.5) * 30, vx: 0, vy: 20, life: 0.5, max: 0.5, size: 4 + Math.random() * 4, rot: Math.random() * 6, vr: 3, color: "#aee4ff" });
    } else if (f.item.kind === "coal") {
      f.trail = 0.03;
      this.fx.add({ kind: "flame", x: f.x + (Math.random() - 0.5) * 20, y: f.y - 16, vx: (Math.random() - 0.5) * 36, vy: -50, life: 0.4, max: 0.4, size: 11 + Math.random() * 6 });
      if (Math.random() < 0.3) this.fx.add({ kind: "ember", x: f.x + (Math.random() - 0.5) * 30, y: f.y - 10, vx: (Math.random() - 0.5) * 70, vy: -80, life: 0.7, max: 0.7, size: 2.4, color: "#ffb347", grav: -20 });
    }
  }

  private thawFx() {
    this.fx.shards(this.bx, BASKET_Y - 10, 18, 300);
    this.fx.ring(this.bx, BASKET_Y, 100, "#ffffff", 0.3, 5);
    this.o.audio.thaw();
  }

  private onCatch(f: Faller) {
    const it = f.item;
    f.state = "caught"; f.age = 0; this.resolved++;
    if (it.kind !== "snow" && it.kind !== "coal") this.foodsDone++;
    if (it.kind === "snow") {
      this.stats.snowHit++;
      this.ice = SNOW_STUN; this.iceMax = SNOW_STUN; this.bvx = 0;
      this.fallers.splice(this.fallers.indexOf(f), 1);
      const x = this.bx, y = BASKET_Y;
      this.fx.shards(x, y + 10, 30);
      this.fx.sparks(x, y, 14, ["#ffffff", "#bfe9ff", "#7fd0ff"], 300);
      this.fx.ring(x, y, 150, "#9ad8ff", 0.5, 12); this.fx.ring(x, y, 90, "#ffffff", 0.35, 6);
      this.fx.pop(this.t.frozen, W / 2, 300, 84, "#ffffff", "#5ec8ff", { time: 0.95, vy: -10, rot: -0.08 });
      this.fx.pop("0", x, y - 50, 52, "#e6f6ff", "#5ec8ff", { vy: -50 });
      this.fx.flash = 0.35; this.fx.flashColor = "#cfeeff"; this.fx.vignette = 0.7; this.fx.vignetteColor = "rgba(70,160,255,.9)"; this.fx.shake = 8;
      this.fx.speed = 0.2; this.fx.speedColor = "#bfe9ff";
      this.freeze = 0.05; this.squashV = -8;
      this.o.audio.freeze();
      return;
    }
    if (it.kind === "coal") {
      this.stats.coalsHit++; this.hits++; this.lostCombo(); this.streak = 0;
      const lost = Math.min(COAL_PENALTY, this.score);
      this.score -= lost;
      this.stun = STUN_TIME; this.blink = STUN_TIME;
      this.fallers.splice(this.fallers.indexOf(f), 1);
      const x = this.bx, y = BASKET_Y;
      this.fx.embers(x, y, 34);
      this.fx.ring(x, y, 130, "#ff6a1f", 0.5, 12); this.fx.ring(x, y, 80, "#ffd36b", 0.35, 6);
      this.fx.pop(lost > 0 ? `-${lost}` : "0", x, y - 50, 64, "#ffb4a0", "#ff2a1f", { vy: -60 });
      this.fx.pop(this.t.ouch, W / 2, 300, 88, "#ffe3a0", "#ff3b1f", { time: 1, vy: -10, rot: -0.1 });
      this.fx.impact = 0.09; this.fx.vignette = 0.8; this.fx.vignetteColor = "rgba(255,40,0,.9)"; this.fx.shake = 16;
      this.fx.speed = 0.3; this.fx.speedColor = "#ff7a2a";
      this.freeze = 0.07;
      this.squashV = -10;
      this.scorePulse = 1; this.scoreColor = "#ff6a5a";
      this.o.audio.coal();
      return;
    }
    // food
    const def = FOOD_BY_ID[it.food!];
    this.stats.caught++; this.streak++; this.stats.bestStreak = Math.max(this.stats.bestStreak, this.streak);
    const mult = comboMult(this.streak);
    const gain = Math.round(def.points * mult);
    this.score += gain;
    const stepUp = this.streak % COMBO_STEP === 0 && this.streak / COMBO_STEP <= (COMBO_MAX - 1) / 0.1 + 1e-9;
    const x = this.bx, y = BASKET_Y;
    this.squashV = 9 + def.points / 10;
    this.scorePulse = 1; this.scoreColor = "#ffd23a";
    if (it.golden) {
      this.stats.goldens++;
      const before = this.score;
      this.score = Math.round(this.score * GOLDEN_MULT);
      this.fx.pop(`+${gain}`, x - 40, y - 30, 50, "#fff", "#ffd23a", { vy: -60 });
      this.fx.pop(`×${String(GOLDEN_MULT).replace(".", this.t.langName === "EL" ? "," : ".")}`, x + 10, y - 90, 96, "#fffbd0", "#ffb000", { delay: 0.12, time: 1.3, vy: -50 });
      this.fx.pop(`${this.t.golden}`, W / 2, 280, 92, "#fff9c0", "#ff9a00", { time: 1.3, vy: -10, rot: -0.07 });
      this.fx.ray(x, y, "rgba(255,214,70,1)", 1.0, 800);
      this.fx.sparks(x, y, 34, ["#fff3a0", "#ffd23a", "#ffffff", "#ffb000"], 420);
      this.fx.confetti(x, y, 56, ["#ffd23a", "#fff3a0", "#ffb000", "#ffffff"], 620);
      this.fx.ring(x, y, 220, "#ffe27a", 0.7, 14); this.fx.ring(x, y, 140, "#ffffff", 0.45, 8);
      this.fx.flash = 0.7; this.fx.flashColor = "#fff6c0"; this.fx.tint = 1; this.fx.tintColor = "#ffcf33";
      this.fx.speed = 0.7; this.fx.speedColor = "#ffe27a"; this.fx.shake = 11; this.freeze = 0.09;
      this.scoreColor = "#fff6a0"; this.scorePulse = 1.4;
      this.o.audio.golden();
      void before;
    } else {
      const tier = def.points >= 40 ? 3 : def.points >= 25 ? 2 : def.points >= 15 ? 1 : 0;
      const cols = [["#ffffff", "#bfe6ff"], ["#fff6b0", "#ffd23a"], ["#ffe0a0", "#ff9a1f"], ["#ffc4f0", "#ff4fa8"]][tier];
      this.fx.pop(`+${gain}`, x + (Math.random() - 0.5) * 30, y - 40, 44 + tier * 8, cols[0], cols[1]);
      this.fx.sparks(x + (Math.random() - 0.5) * 40, y - 6, 8 + tier * 4, def.kind === "nut" ? ["#ffd23a", "#ffb347", "#fff3a0"] : ["#ff8fd0", "#ffb347", "#ffe27a"], 220 + tier * 40);
      this.fx.ring(x, y - 4, 60 + tier * 16, tier >= 2 ? "#ffd23a" : "#ffffff", 0.35, 5 + tier);
      if (tier >= 2) { this.fx.shake = 4 + tier * 2; this.fx.speed = 0.12; this.fx.speedColor = "#fff"; }
      if (tier === 3) this.fx.sparks(x, y, 10, XMAS, 360);
      this.o.audio.catchFood(def.points, this.streak);
    }
    if (stepUp) {
      const m = comboMult(this.streak);
      const label = `${this.t.combo} ×${m.toFixed(1).replace(".", this.t.langName === "EL" ? "," : ".")}`;
      this.comboFlash = 1;
      this.fx.pop(label, this.bx, y - 125, 54, "#d8f6ff", "#3fb6ff", { time: 1, vy: -40 });
      this.fx.ring(this.bx, y - 10, 110 + this.streak * 2, "#7fd0ff", 0.45, 8);
      this.fx.sparks(this.bx, y - 20, 10 + Math.min(14, this.streak / 2), ["#ffffff", "#9ad8ff", "#ffd23a"], 300);
      this.o.audio.comboUp(this.streak / COMBO_STEP);
      if (this.streak === COMBO_STEP * 10) {
        this.fx.pop(this.t.maxCombo, W / 2, 262, 66, "#ffffff", "#5ec8ff", { time: 1.4, vy: -8, rot: -0.06 });
        this.fx.ring(this.bx, BASKET_Y, 260, "#7fd0ff", 0.7, 14); this.fx.sparks(this.bx, BASKET_Y, 30, ["#ffffff", "#7fd0ff", "#ffd23a"], 420);
        this.fx.flash = 0.35; this.fx.flashColor = "#cfeeff"; this.fx.speed = 0.4; this.fx.speedColor = "#9ad8ff";
      }
    }
  }

  private onGround(f: Faller) {
    f.state = "missed"; f.age = 0; f.y = MISS_Y; this.resolved++;
    if (f.item.kind === "food") this.foodsDone++;
    this.fx.puff(f.x, GROUND_Y - 2, 8);
    if (f.item.kind === "snow") {
      this.fx.shards(f.x, GROUND_Y - 10, 6, 200);
      this.o.audio.dodge();
    } else if (f.item.kind === "coal") {
      this.stats.coalsDodged++;
      this.fx.embers(f.x, GROUND_Y - 8, 6, 140);
      this.o.audio.dodge();
    } else {
      this.stats.missed++; this.lostCombo(); this.streak = 0;
      this.o.audio.miss();
    }
  }

  // ── rendering ──────────────────────────────────────────────
  private render() {
    const c = this.ctx;
    const cv = this.o.canvas;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = this.scene.sky.top; c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = this.scene.sky.gBot; c.fillRect(0, this.offY + H * this.scale - 2, cv.width, cv.height);
    c.setTransform(this.scale, 0, 0, this.scale, this.offX, this.offY);
    c.save();
    if (this.fx.shake > 0 && !this.fx.reduced) c.translate((Math.random() - 0.5) * this.fx.shake, (Math.random() - 0.5) * this.fx.shake);
    this.scene.drawBack(c);
    this.fx.drawBack(c);
    this.drawFallers(c, false);
    this.drawCollector(c); // also draws items dropping into the basket
    this.fx.drawParticles(c);
    this.scene.drawFront(c);
    this.fx.drawPops(c);
    c.restore();
    this.drawHud(c);
    this.fx.drawOverlay(c, W, H, this.time);
    this.drawBanners(c);
  }

  private drawFallers(c: Ctx, caughtLayer: boolean) {
    for (const f of this.fallers) {
      const isCaught = f.state === "caught";
      if (isCaught !== caughtLayer) continue;
      const it = f.item;
      const sp = it.kind === "coal" ? this.sprites.coal : it.kind === "snow" ? this.sprites.snow : (it.golden ? this.sprites.golden : this.sprites.food)[it.food!];
      c.save();
      c.translate(f.x, f.y);
      if (f.state === "missed") {
        const k = Math.min(1, f.age / 0.5);
        c.globalAlpha = 1 - k; c.translate(0, k * 14); c.scale(1 + k * 0.2, 1 - k * 0.5);
      } else if (isCaught) {
        const k = Math.min(1, f.age / 0.2);
        c.scale(1 - k * 0.5, 1 - k * 0.5);
      }
      if (f.state === "fall" || isCaught) {
        if (it.golden) {
          const p = 0.75 + 0.25 * Math.sin(this.time * 9);
          c.save(); c.globalCompositeOperation = "lighter";
          const g = c.createRadialGradient(0, 0, 4, 0, 0, 62);
          g.addColorStop(0, `rgba(255,236,140,${0.75 * p})`); g.addColorStop(1, "rgba(255,200,40,0)");
          c.fillStyle = g; c.beginPath(); c.arc(0, 0, 62, 0, 7); c.fill();
          // twinkles
          c.rotate(this.time * 1.6);
          c.globalAlpha = 0.9;
          for (let i = 0; i < 4; i++) {
            c.save(); c.rotate((i * Math.PI) / 2); c.translate(40, 0); c.rotate(this.time * 4 + i);
            const s = 9 + 5 * Math.sin(this.time * 7 + i * 1.7);
            c.drawImage(this.sprites.star, -s, -s, s * 2, s * 2); c.restore();
          }
          c.restore();
        } else if (it.kind === "snow") {
          const p = 0.7 + 0.3 * Math.sin(this.time * 8 + f.x);
          c.save(); c.globalCompositeOperation = "lighter";
          const g = c.createRadialGradient(0, 0, 4, 0, 0, 56);
          g.addColorStop(0, `rgba(170,225,255,${0.6 * p})`); g.addColorStop(0.5, `rgba(90,170,255,${0.25 * p})`); g.addColorStop(1, "rgba(60,140,255,0)");
          c.fillStyle = g; c.beginPath(); c.arc(0, 0, 56, 0, 7); c.fill(); c.restore();
        } else if (it.kind === "coal") {
          const p = 0.7 + 0.3 * Math.sin(this.time * 14 + f.x);
          c.save(); c.globalCompositeOperation = "lighter";
          const g = c.createRadialGradient(0, -6, 4, 0, -6, 58);
          g.addColorStop(0, `rgba(255,150,30,${0.7 * p})`); g.addColorStop(0.5, `rgba(255,70,10,${0.3 * p})`); g.addColorStop(1, "rgba(255,40,0,0)");
          c.fillStyle = g; c.beginPath(); c.arc(0, -6, 58, 0, 7); c.fill(); c.restore();
        }
      }
      c.rotate(f.rot * (it.kind === "coal" || it.kind === "snow" ? 0.5 : 1));
      const S = SPRITE_LOGICAL * (it.kind === "coal" || it.kind === "snow" ? 1.02 : 1);
      c.drawImage(sp, -S / 2, -S / 2, S, S);
      if (it.golden && f.state === "fall") {
        // moving shine band
        c.globalCompositeOperation = "source-atop";
      }
      c.restore();
    }
  }

  private drawCollector(c: Ctx) {
    const bx = this.bx, y = BASKET_Y;
    const feet = GROUND_Y + 14;
    c.save();
    if (this.blink > 0 && Math.floor(this.blink * 18) % 2 === 0) c.globalAlpha = 0.55;
    // ground shadow
    c.fillStyle = "rgba(20,30,70,.28)"; c.beginPath(); c.ellipse(bx, feet - 4, 52, 9, 0, 0, 7); c.fill();
    c.translate(bx, feet); c.rotate(this.lean);
    c.scale(1 + this.squash * 0.07, 1 - this.squash * 0.09);
    c.translate(-bx, -feet);

    // boots
    c.fillStyle = "#1d1620";
    for (const s of [-1, 1]) { c.beginPath(); c.roundRect(bx + s * 17 - 13, feet - 12, 26, 13, 6); c.fill(); }
    // coat
    const coat = c.createLinearGradient(bx - 40, 700, bx + 40, 770);
    coat.addColorStop(0, "#e8283f"); coat.addColorStop(1, "#a50f26");
    c.fillStyle = coat;
    c.beginPath(); c.moveTo(bx - 32, 704); c.lineTo(bx + 32, 704); c.quadraticCurveTo(bx + 46, 745, bx + 40, feet - 10); c.lineTo(bx - 40, feet - 10); c.quadraticCurveTo(bx - 46, 745, bx - 32, 704); c.closePath(); c.fill();
    // fur trim + belt
    c.fillStyle = "#fff"; c.beginPath(); c.roundRect(bx - 42, feet - 20, 84, 11, 6); c.fill();
    c.fillStyle = "#1d1620"; c.fillRect(bx - 40, 738, 80, 9);
    c.fillStyle = "#ffd23a"; c.beginPath(); c.roundRect(bx - 7, 736, 14, 13, 3); c.fill();
    c.fillStyle = "#1d1620"; c.fillRect(bx - 3, 740, 6, 5);
    // arms
    c.lineCap = "round";
    for (const s of [-1, 1]) {
      c.strokeStyle = "#c8102e"; c.lineWidth = 17;
      c.beginPath(); c.moveTo(bx + s * 25, 716); c.quadraticCurveTo(bx + s * 56, 690, bx + s * 52, y + 44); c.stroke();
      c.strokeStyle = "#fff"; c.lineWidth = 17;
      c.beginPath(); c.moveTo(bx + s * 53, y + 58); c.lineTo(bx + s * 52, y + 48); c.stroke();
    }
    // scarf
    c.fillStyle = "#2ea84f"; c.beginPath(); c.ellipse(bx, 708, 31, 10, 0, 0, 7); c.fill();
    c.strokeStyle = "#fff"; c.lineWidth = 3;
    for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(bx + i * 12 - 3, 700); c.lineTo(bx + i * 12 + 3, 716); c.stroke(); }
    // head (selfie)
    const hy = 674, hr = 31;
    c.fillStyle = "#fff"; c.beginPath(); c.arc(bx, hy, hr + 4, 0, 7); c.fill();
    c.save(); c.beginPath(); c.arc(bx, hy, hr, 0, 7); c.clip();
    if (this.o.avatar) {
      const a = this.o.avatar as HTMLImageElement | HTMLCanvasElement;
      const sw = (a as HTMLImageElement).naturalWidth || (a as HTMLCanvasElement).width;
      const sh = (a as HTMLImageElement).naturalHeight || (a as HTMLCanvasElement).height;
      const m = Math.min(sw, sh);
      c.drawImage(a, (sw - m) / 2, (sh - m) / 2, m, m, bx - hr, hy - hr, hr * 2, hr * 2);
    } else this.drawDefaultFace(c, bx, hy, hr);
    c.restore();
    // damage flash on face
    if (this.stun > 0) { c.fillStyle = `rgba(255,60,20,${Math.min(0.35, this.stun)})`; c.beginPath(); c.arc(bx, hy, hr, 0, 7); c.fill(); }

    this.drawBasket(c, bx, y);
    c.restore();
    if (this.comboTier && !this.lite) {
      const hot = this.comboTier === 2, p = 0.75 + 0.25 * Math.sin(this.time * 16);
      c.save(); c.globalCompositeOperation = "lighter";
      const r = hot ? 110 : 80;
      c.globalAlpha = p; c.drawImage(glowBlob(hot, true), bx - r, y + 10 - r, r * 2, r * 2); c.restore();
    }

    // ice block
    if (this.ice > 0) {
      const k = this.ice / this.iceMax;
      const a = Math.min(1, k * 4);
      c.save(); c.globalAlpha = a;
      const x0 = bx - 66, y0 = 636, w = 132, h = 142;
      const g = c.createLinearGradient(x0, y0, x0 + w, y0 + h);
      g.addColorStop(0, "rgba(235,250,255,.78)"); g.addColorStop(0.5, "rgba(150,210,255,.55)"); g.addColorStop(1, "rgba(90,170,245,.6)");
      c.fillStyle = g; c.beginPath(); c.roundRect(x0, y0, w, h, 22); c.fill();
      c.strokeStyle = "rgba(255,255,255,.95)"; c.lineWidth = 4; c.stroke();
      c.strokeStyle = "rgba(60,130,210,.7)"; c.lineWidth = 2; c.beginPath(); c.roundRect(x0 + 5, y0 + 5, w - 10, h - 10, 18); c.stroke();
      c.strokeStyle = "rgba(255,255,255,.8)"; c.lineWidth = 3; c.lineCap = "round";
      c.beginPath(); c.moveTo(x0 + 16, y0 + 30); c.lineTo(x0 + 16, y0 + 70); c.moveTo(x0 + 24, y0 + 18); c.lineTo(x0 + 48, y0 + 18); c.stroke();
      // cracks grow as it melts
      c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = 2;
      const cr = 1 - k;
      if (cr > 0.25) { c.beginPath(); c.moveTo(bx - 30, y0 + 20); c.lineTo(bx - 10, y0 + 60); c.lineTo(bx - 28, y0 + 96); c.stroke(); }
      if (cr > 0.55) { c.beginPath(); c.moveTo(bx + 34, y0 + 30); c.lineTo(bx + 14, y0 + 78); c.lineTo(bx + 32, y0 + 120); c.stroke(); }
      c.restore();
    }
    // stun stars
    if (this.stun > 0) {
      for (let i = 0; i < 3; i++) {
        const a = this.time * 7 + (i * Math.PI * 2) / 3;
        const s = 9;
        c.drawImage(this.sprites.star, bx + Math.cos(a) * 44 - s, y - 30 + Math.sin(a) * 9 - s, s * 2, s * 2);
      }
    }
  }

  private drawDefaultFace(c: Ctx, x: number, y: number, r: number) {
    const g = c.createLinearGradient(x, y - r, x, y + r);
    g.addColorStop(0, "#ffe0bd"); g.addColorStop(1, "#f2b98c");
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    c.fillStyle = "#3a2a22";
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + s * 11, y - 3, 3.4, 4.6, 0, 0, 7); c.fill(); }
    c.fillStyle = "rgba(255,110,120,.5)";
    for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * 18, y + 8, 6, 0, 7); c.fill(); }
    c.strokeStyle = "#7a2a2a"; c.lineWidth = 3; c.lineCap = "round";
    c.beginPath(); c.arc(x, y + 6, 11, 0.2, Math.PI - 0.2); c.stroke();
    c.fillStyle = "#6b3f24"; c.beginPath(); c.ellipse(x, y - r + 4, r + 2, 11, 0, 0, 7); c.fill();
  }

  private drawBasket(c: Ctx, bx: number, y: number) {
    // interior (back)
    c.fillStyle = "#3a1f0c"; c.beginPath(); c.ellipse(bx, y, 56, 9, 0, 0, 7); c.fill();
    // items dropping in sit between interior and the front wall
    this.drawFallers(c, true);
    // wicker body
    const body = c.createLinearGradient(bx - 58, y, bx + 58, y + 52);
    body.addColorStop(0, "#e6b36a"); body.addColorStop(0.5, "#c98a40"); body.addColorStop(1, "#97601f");
    c.fillStyle = body;
    c.beginPath(); c.moveTo(bx - 58, y); c.lineTo(bx + 58, y); c.lineTo(bx + 43, y + 50); c.quadraticCurveTo(bx, y + 60, bx - 43, y + 50); c.closePath(); c.fill();
    c.save(); c.clip();
    c.strokeStyle = "rgba(90,50,12,.45)"; c.lineWidth = 2;
    for (let yy = y + 9; yy < y + 56; yy += 10) { c.beginPath(); c.moveTo(bx - 60, yy); c.quadraticCurveTo(bx, yy + 6, bx + 60, yy); c.stroke(); }
    c.strokeStyle = "rgba(255,225,160,.35)";
    for (let i = -6; i <= 6; i++) { c.beginPath(); c.moveTo(bx + i * 10, y); c.lineTo(bx + i * 7.5, y + 56); c.stroke(); }
    // cracks & burn marks
    if (this.hits > 0) {
      c.strokeStyle = "#2a1408"; c.lineWidth = 2.6; c.lineJoin = "round";
      const cr: [number, number][][] = [
        [[-20, 2], [-12, 14], [-18, 24], [-8, 36]],
        [[22, 4], [14, 16], [24, 26], [16, 40]],
        [[0, 10], [6, 22], [-2, 32], [4, 46]],
      ];
      for (let i = 0; i < Math.min(3, this.hits); i++) { c.beginPath(); cr[i].forEach(([dx, dy], k) => (k ? c.lineTo(bx + dx, y + dy) : c.moveTo(bx + dx, y + dy))); c.stroke(); }
      if (this.hits >= 2) { c.fillStyle = "rgba(20,10,5,.4)"; c.beginPath(); c.ellipse(bx + 26, y + 30, 16, 12, 0.4, 0, 7); c.fill(); }
      if (this.hits >= 3) { c.fillStyle = "rgba(20,10,5,.45)"; c.beginPath(); c.ellipse(bx - 28, y + 24, 14, 10, -0.3, 0, 7); c.fill(); }
    }
    c.restore();
    // ribbon
    c.fillStyle = this.skin === "mixed" ? "#d6182f" : TEAMS[this.skin].dark; c.beginPath(); c.moveTo(bx - 50, y + 20); c.lineTo(bx + 50, y + 20); c.lineTo(bx + 46, y + 31); c.quadraticCurveTo(bx, y + 40, bx - 46, y + 31); c.closePath(); c.fill();
    c.fillStyle = this.skin === "mixed" ? "#ff5a6c" : TEAMS[this.skin].color; c.fillRect(bx - 50, y + 21, 100, 2);
    // bow
    c.fillStyle = this.skin === "mixed" ? "#e8283f" : TEAMS[this.skin].color;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(bx, y + 28); c.quadraticCurveTo(bx + s * 22, y + 12, bx + s * 24, y + 30); c.quadraticCurveTo(bx + s * 18, y + 40, bx, y + 28); c.fill(); }
    c.fillStyle = "#a50f26"; c.beginPath(); c.arc(bx, y + 29, 5, 0, 7); c.fill();
    // front rim
    c.strokeStyle = "#8a5522"; c.lineWidth = 9; c.lineCap = "round";
    c.beginPath(); c.ellipse(bx, y, 60, 9, 0, 0, Math.PI); c.stroke();
    c.strokeStyle = "#e8b878"; c.lineWidth = 3;
    c.beginPath(); c.ellipse(bx, y - 1, 60, 9, 0, 0.1, Math.PI - 0.1); c.stroke();
    c.strokeStyle = "#a8692c"; c.lineWidth = 7;
    c.beginPath(); c.ellipse(bx, y, 60, 9, 0, Math.PI, Math.PI * 2); c.stroke();
    // holly
    c.fillStyle = "#1f8f3f";
    for (const [dx, rot] of [[-50, -0.6], [-40, -0.1]] as const) { c.save(); c.translate(bx + dx, y - 3); c.rotate(rot); c.beginPath(); c.ellipse(0, -5, 4.5, 11, 0, 0, 7); c.fill(); c.restore(); }
    c.fillStyle = "#e8283f";
    for (const [dx, dy] of [[-48, -2], [-42, 1], [-45, -7]] as const) { c.beginPath(); c.arc(bx + dx, y + dy, 3.4, 0, 7); c.fill(); }
    // mittens
    for (const s of [-1, 1]) {
      c.fillStyle = "#fff"; c.beginPath(); c.arc(bx + s * 52, y + 42, 10, 0, 7); c.fill();
      c.strokeStyle = "rgba(0,0,0,.12)"; c.lineWidth = 2; c.stroke();
    }
  }

  private drawHud(c: Ctx) {
    c.setTransform(this.scale, 0, 0, this.scale, this.offX, this.offY);
    const t = this.t;
    c.save();
    // score
    c.textBaseline = "alphabetic"; c.textAlign = "left";
    const label = (str: string, x: number) => { c.lineJoin = "round"; c.strokeStyle = "rgba(10,20,60,.75)"; c.lineWidth = 3.5; c.strokeText(str, x, 46); c.fillStyle = "rgba(255,255,255,.95)"; c.fillText(str, x, 46); };
    c.font = `700 12px ${FONT_BODY}`;
    label(t.score, 22);
    const sc = Math.round(this.shown);
    const pulse = 1 + this.scorePulse * 0.22;
    c.save(); c.translate(20, 94); c.scale(pulse, pulse);
    c.font = `54px ${FONT_DISPLAY}`; c.lineJoin = "round"; c.miterLimit = 2;
    c.strokeStyle = "#2a0a24"; c.lineWidth = 9; c.strokeText(String(sc), 0, 0);
    const g = c.createLinearGradient(0, -44, 0, 0); g.addColorStop(0, "#ffffff"); g.addColorStop(1, this.scorePulse > 0.05 ? this.scoreColor : "#ffd23a");
    c.fillStyle = g; c.fillText(String(sc), 0, 0); c.restore();
    // pool
    c.textAlign = "right";
    c.font = `700 12px ${FONT_BODY}`; label(t.itemsLeft, W - 22);
    const left = Math.max(0, POOL_SIZE - this.foodsDone);
    c.font = `44px ${FONT_DISPLAY}`; c.strokeStyle = "#2a0a24"; c.lineWidth = 8; c.lineJoin = "round";
    c.strokeText(String(left), W - 20, 92); c.fillStyle = "#fff"; c.fillText(String(left), W - 20, 92);
    const wd = c.measureText(String(left)).width;
    const ix = W - 20 - wd - 40;
    if (this.skin === "mixed") { c.drawImage(this.sprites.food.almond, ix - 16, 58, 32, 32); c.drawImage(this.sprites.food.apricot, ix + 8, 62, 32, 32); }
    else c.drawImage(this.sprites.food[this.skin === "fruits" ? "apricot" : "almond"], ix, 56, 36, 36);
    // progress bar
    const bx = 20, by = 108, bw = W - 40, bh = 10;
    c.fillStyle = "rgba(10,15,50,.55)"; c.beginPath(); c.roundRect(bx, by, bw, bh, 5); c.fill();
    const prog = Math.min(1, this.resolved / TOTAL_ITEMS);
    if (prog > 0) {
      c.save(); c.beginPath(); c.roundRect(bx, by, bw * prog, bh, 5); c.clip();
      for (let x = bx - 20 + ((this.time * 20) % 20); x < bx + bw; x += 20) {
        c.fillStyle = STRIPES[this.skin][0]; c.fillRect(x, by, 10, bh); c.fillStyle = STRIPES[this.skin][1]; c.fillRect(x + 10, by, 10, bh);
      }
      c.restore();
    }
    c.strokeStyle = "rgba(255,255,255,.7)"; c.lineWidth = 1.5; c.beginPath(); c.roundRect(bx, by, bw, bh, 5); c.stroke();
    c.fillStyle = "rgba(255,255,255,.5)";
    for (let i = 1; i < WAVES; i++) c.fillRect(bx + (bw * i) / WAVES - 0.5, by, 1, bh);
    // wave label
    const wv = Math.min(WAVES, Math.floor(Math.min(this.spawnIdx, TOTAL_ITEMS - 1) / ITEMS_PER_WAVE) + 1);
    c.textAlign = "center"; c.font = `700 11px ${FONT_BODY}`;
    label(`${t.wave} ${wv}/${WAVES}`, W / 2);
    if (this.o.teamLabel) {
      const col = this.skin === "mixed" ? "#ffd23a" : TEAMS[this.skin].color;
      c.font = `700 12px ${FONT_BODY}`;
      const tw = c.measureText(this.o.teamLabel).width + 22;
      c.fillStyle = "rgba(10,15,50,.6)"; c.beginPath(); c.roundRect(W / 2 - tw / 2, 130, tw, 22, 11); c.fill();
      c.strokeStyle = col; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = "#fff"; c.textAlign = "center"; c.fillText(this.o.teamLabel, W / 2, 145);
    }
    // combo chip: multiplier + 3 pips that fill up towards the next +0.1
    const mult = comboMult(this.streak);
    const hot = this.streak >= COMBO_STEP;
    const cx0 = 22, cy0 = 154;
    c.textAlign = "left";
    c.save(); c.translate(cx0, cy0); const cp = 1 + this.comboFlash * 0.35; c.scale(cp, cp);
    const lbl = `×${mult.toFixed(1)}`;
    c.font = `30px ${FONT_DISPLAY}`; c.lineJoin = "round"; c.miterLimit = 2;
    c.strokeStyle = "#0b1b3a"; c.lineWidth = 6; c.strokeText(lbl, 0, 0);
    c.fillStyle = hot ? (mult >= COMBO_MAX ? "#ffd23a" : "#9fe0ff") : "rgba(255,255,255,.6)"; c.fillText(lbl, 0, 0);
    c.restore();
    c.font = `700 10px ${FONT_BODY}`; c.lineWidth = 3; c.strokeStyle = "rgba(10,20,60,.75)"; const cl = (mult >= COMBO_MAX ? "🔥 " : "") + t.combo.toUpperCase(); c.strokeText(cl, cx0 + 58, cy0 - 14); c.fillStyle = mult >= COMBO_MAX ? "#ffe27a" : "#fff"; c.fillText(cl, cx0 + 58, cy0 - 14);
    const into = mult >= COMBO_MAX ? COMBO_STEP : this.streak % COMBO_STEP;
    for (let i = 0; i < COMBO_STEP; i++) {
      c.fillStyle = i < into ? (mult >= COMBO_MAX ? "#ffd23a" : "#7fd0ff") : "rgba(255,255,255,.22)";
      c.beginPath(); c.arc(cx0 + 64 + i * 15, cy0 - 3, 5, 0, 7); c.fill();
    }
    if (this.ice > 0) {
      c.textAlign = "center"; c.font = `22px ${FONT_DISPLAY}`; c.fillStyle = "#bfe9ff"; c.strokeStyle = "#0b1b3a"; c.lineWidth = 5;
      c.strokeText(`❄ ${this.ice.toFixed(1)}`, W / 2, 152); c.fillText(`❄ ${this.ice.toFixed(1)}`, W / 2, 152);
    }
    c.restore();
  }

  private drawBanners(c: Ctx) {
    c.setTransform(this.scale, 0, 0, this.scale, this.offX, this.offY);
    const t = this.t;
    if (this.state === "countdown") {
      const k = this.cd;
      const n = Math.floor(k);
      const f = k - n;
      const txt = String(COUNTDOWN - n);
      const s = easeOutBack(Math.min(1, f / 0.25));
      bigText(c, txt, W / 2, 360, 220, "#ffffff", "#ffd23a", -0.05, 1 - Math.max(0, f - 0.75) * 4, s, s);
      c.save(); c.textAlign = "center"; c.font = `700 17px ${FONT_BODY}`; c.fillStyle = "#fff"; c.globalAlpha = 0.9;
      c.fillText(this.o.nickname, W / 2, 470);
      if (this.o.teamLabel) { c.font = `700 22px ${FONT_BODY}`; c.fillStyle = this.skin === "mixed" ? "#ffd23a" : TEAMS[this.skin].color; c.strokeStyle = "rgba(10,15,50,.8)"; c.lineWidth = 5; c.strokeText(this.o.teamLabel, W / 2, 250); c.fillText(this.o.teamLabel, W / 2, 250); }
      c.restore();
      if (f < 0.2) drawSpeedLines(c, W / 2, 360, Math.floor(this.time * 30), 0.35, "#fff", 170, 40, W, H);
    } else if (this.goT > 0) {
      const f = 1 - this.goT / 0.9;
      const s = easeOutBack(Math.min(1, f / 0.2));
      bigText(c, t.go, W / 2, 360, 150, "#fff7c0", "#ff9a1f", 0.04, Math.min(1, this.goT * 3), s, s);
    }
    if (this.banner) {
      const bt = this.banner.t;
      const inK = Math.min(1, bt / 0.28), outK = Math.max(0, (bt - 1.35) / 0.3);
      const x = inK < 1 ? (-W * (1 - easeOutBack(inK))) : outK * W * 1.1;
      c.save(); c.translate(x, 0);
      // candy ribbon
      // sits just under the HUD, high above the action, so it never hides the falling nuts
      const y = 214;
      c.save(); c.globalAlpha = 0.92; c.rotate(-0.03);
      c.fillStyle = STRIPES[this.skin][0]; c.fillRect(-20, y - 30, W + 40, 60);
      c.save(); c.beginPath(); c.rect(-20, y - 30, W + 40, 60); c.clip();
      c.fillStyle = "rgba(255,255,255,.14)";
      for (let i = -10; i < 30; i++) { c.beginPath(); c.moveTo(i * 40, y - 30); c.lineTo(i * 40 + 20, y - 30); c.lineTo(i * 40 - 10, y + 30); c.lineTo(i * 40 - 30, y + 30); c.fill(); }
      c.restore();
      c.fillStyle = "#ffd23a"; c.fillRect(-20, y - 34, W + 40, 4); c.fillRect(-20, y + 30, W + 40, 4);
      c.restore();
      bigText(c, this.banner.text, W / 2, y, 52, "#ffffff", "#ffe9a8", -0.03);
      c.restore();
    }
    if (this.state === "ending" || this.state === "done") {
      const s = easeOutBack(Math.min(1, this.endT / 0.35));
      bigText(c, t.allDone, W / 2, 330, 110, "#fff7c0", "#ff9a1f", -0.05, 1, s, s);
    }
    if (this.paused) {
      c.fillStyle = "rgba(5,8,30,.72)"; c.fillRect(-600, -1200, W + 1200, H + 2400);
      bigText(c, t.paused, W / 2, 340, 100, "#fff", "#9fd8ff");
      c.save(); c.textAlign = "center"; c.font = `700 20px ${FONT_BODY}`; c.fillStyle = "#fff"; c.fillText(t.tapResume, W / 2, 420); c.restore();
    }
  }

  // helper for the UI: food id list currently in flight (tests)
  debugState() {
    return { state: this.state, gt: this.gt, score: this.score, stats: { ...this.stats }, hits: this.hits, bx: this.bx, resolved: this.resolved, streak: this.streak, ice: this.ice, foodsLeft: POOL_SIZE - this.foodsDone, fallers: this.fallers.filter((f) => f.state === "fall").map((f) => ({ x: f.x, y: f.y, kind: f.item.kind, food: f.item.food as FoodId | undefined, golden: f.item.golden })) };
  }
}
