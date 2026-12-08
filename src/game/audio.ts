// Synthesised music + SFX (WebAudio). Zero audio files → nothing to download or license.
// Themes: "Jingle Bells" (in game) and "We Wish You a Merry Christmas" (menu) – both public domain.

type Track = "menu" | "game" | "none";

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
// note name helper: C4 = 60
const N: Record<string, number> = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
const n = (s: string) => {
  const m = /^([A-G]#?)(\d)$/.exec(s)!;
  return 12 * (parseInt(m[2]) + 1) + N[m[1]];
};

type Ev = [beat: number, note: string, dur: number];
function seq(list: [string, number][], start = 0): { evs: Ev[]; len: number } {
  let b = start;
  const evs: Ev[] = [];
  for (const [note, d] of list) {
    if (note !== "-") evs.push([b, note, d]);
    b += d;
  }
  return { evs, len: b };
}

// ── Jingle Bells (4/4, C major), 16 bars ─────────────────────
const JB_A: [string, number][] = [
  ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["E5", 1], ["E5", 2],
  ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5], ["E5", 4],
];
const JB_B1: [string, number][] = [
  ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5], ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 0.5], ["E5", 0.5],
  ["E5", 1], ["D5", 1], ["D5", 1], ["E5", 1], ["D5", 2], ["G5", 2],
];
const JB_B2: [string, number][] = [
  ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5], ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 0.5], ["E5", 0.5],
  ["G5", 1], ["G5", 1], ["F5", 1], ["D5", 1], ["C5", 4],
];
const JB = (() => {
  const parts = [JB_A, JB_B1, JB_A, JB_B2];
  const evs: Ev[] = [];
  let b = 0;
  for (const p of parts) { const s = seq(p, b); evs.push(...s.evs); b = s.len; }
  // bass: root on beats 1 & 3, chord stab on 2 & 4
  const roots = ["C3", "C3", "C3", "G2", "C3", "F2", "F2", "C3", "C3", "G2", "G2", "C3", "C3", "C3", "G2", "C3"];
  const bass: Ev[] = [];
  const chords: { beat: number; notes: string[] }[] = [];
  for (let bar = 0; bar < 16; bar++) {
    const r = roots[bar];
    const chord = r.startsWith("F") ? ["A4", "C5", "F4"] : r.startsWith("G") ? ["G4", "B4", "D5"] : ["E4", "G4", "C5"];
    bass.push([bar * 4, r, 0.9], [bar * 4 + 2, r, 0.9]);
    chords.push({ beat: bar * 4 + 1, notes: chord }, { beat: bar * 4 + 3, notes: chord });
  }
  return { mel: evs, bass, chords, len: 64 };
})();

// ── We Wish You a Merry Christmas (3/4, G major) ─────────────
const WW = (() => {
  const l: [string, number][] = [
    ["D4", 1],
    ["G4", 1], ["G4", 0.5], ["A4", 0.5], ["G4", 0.5], ["F#4", 0.5],
    ["E4", 1], ["E4", 1], ["E4", 1],
    ["A4", 1], ["A4", 0.5], ["B4", 0.5], ["A4", 0.5], ["G4", 0.5],
    ["F#4", 1], ["D4", 1], ["D4", 1],
    ["B4", 1], ["B4", 0.5], ["C5", 0.5], ["B4", 0.5], ["A4", 0.5],
    ["G4", 1], ["E4", 1], ["D4", 0.5], ["D4", 0.5],
    ["E4", 1], ["A4", 1], ["F#4", 1],
    ["G4", 3],
  ];
  const s = seq(l);
  const len = Math.ceil(s.len / 3) * 3 + 3;
  const roots = ["G2", "G2", "C3", "C3", "D3", "G2", "G2", "C3", "D3", "G2", "G2"];
  const bass: Ev[] = [];
  const chords: { beat: number; notes: string[] }[] = [];
  for (let bar = 0; bar < Math.ceil(len / 3); bar++) {
    const r = roots[(bar + 10) % roots.length];
    const chord = r.startsWith("C") ? ["E4", "G4", "C5"] : r.startsWith("D") ? ["F#4", "A4", "D5"] : ["D4", "G4", "B4"];
    bass.push([bar * 3, r, 0.9]);
    chords.push({ beat: bar * 3 + 1, notes: chord }, { beat: bar * 3 + 2, notes: chord });
  }
  return { mel: s.evs, bass, chords, len };
})();

export class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  musicBus!: GainNode;
  sfxBus!: GainNode;
  muted = false;
  private noiseBuf: AudioBuffer | null = null;
  private track: Track = "none";
  private timer: number | null = null;
  private nextBeatTime = 0;
  private beat = 0;
  private bpm = 120;
  private targetBpm = 120;

  constructor() {
    if (typeof localStorage !== "undefined") this.muted = localStorage.getItem("nc.muted") === "1";
  }

  /** must be called from a user gesture */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      this.master.connect(comp).connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = 0.85; this.musicBus.connect(this.master);
      this.sfxBus = this.ctx.createGain(); this.sfxBus.gain.value = 0.9; this.sfxBus.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    try { localStorage.setItem("nc.muted", m ? "1" : "0"); } catch { /* ignore */ }
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.03);
  }

  // ── primitives ─────────────────────────────────────────────
  private tone(f: number, t: number, dur: number, type: OscillatorType, gain: number, bus: GainNode, endF?: number, attack = 0.005) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (endF) o.frequency.exponentialRampToValueAtTime(endF, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  /** glassy music-box / celesta voice */
  private bell(f: number, t: number, dur: number, gain: number, bus: GainNode) {
    this.tone(f, t, dur, "sine", gain, bus);
    this.tone(f * 2, t, dur * 0.6, "sine", gain * 0.35, bus);
    this.tone(f * 3.01, t, dur * 0.25, "triangle", gain * 0.12, bus);
  }
  private noise(t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, gain: number, bus: GainNode, q = 1) {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf!;
    s.loop = true;
    const fl = c.createBiquadFilter();
    fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t);
    fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(bus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }
  private sleighBell(t: number, gain = 0.25) {
    this.noise(t, 0.09, "highpass", 6500, 9000, gain, this.musicBus, 3);
    this.tone(4200, t, 0.1, "sine", gain * 0.18, this.musicBus);
    this.tone(5600, t, 0.08, "sine", gain * 0.12, this.musicBus);
  }

  // ── music sequencer ────────────────────────────────────────
  play(track: Track, bpm?: number) {
    if (!this.ctx) return;
    if (track === this.track && this.timer !== null) { if (bpm) this.targetBpm = bpm; return; }
    this.stopMusic();
    if (track === "none") return;
    this.track = track;
    this.bpm = this.targetBpm = bpm ?? (track === "game" ? 128 : 112);
    this.beat = 0;
    this.nextBeatTime = this.ctx.currentTime + 0.08;
    this.timer = window.setInterval(() => this.pump(), 40);
    this.pump();
  }
  setTempo(bpm: number) { this.targetBpm = bpm; }
  stopMusic() {
    if (this.timer !== null) { clearInterval(this.timer); this.timer = null; }
    this.track = "none";
  }
  private pump() {
    const c = this.ctx!;
    const data = this.track === "game" ? JB : WW;
    const per = this.track === "game" ? 4 : 3;
    const step = 0.5; // schedule in half-beats
    while (this.nextBeatTime < c.currentTime + 0.18) {
      this.bpm += (this.targetBpm - this.bpm) * 0.1;
      const spb = 60 / this.bpm;
      const t = this.nextBeatTime;
      const b = this.beat;
      const loopB = b % data.len;
      for (const [eb, note, dur] of data.mel) if (eb === loopB) this.bell(midi(n(note)), t, Math.max(0.5, dur * spb * 1.4), this.track === "game" ? 0.2 : 0.17, this.musicBus);
      for (const [eb, note, dur] of data.bass) if (eb === loopB) {
        this.tone(midi(n(note)), t, dur * spb * 0.9, "triangle", 0.28, this.musicBus);
      }
      for (const ch of data.chords) if (ch.beat === loopB) for (const note of ch.notes) this.tone(midi(n(note) - 12), t, spb * 0.5, "sine", 0.06, this.musicBus, undefined, 0.01);
      // sleigh bells: every half-beat, accent on the beat
      if (this.track === "game") this.sleighBell(t, b % 1 === 0 ? 0.2 : 0.09);
      else if (b % 1 === 0) this.sleighBell(t, b % per === 0 ? 0.16 : 0.08);
      this.beat += step;
      this.nextBeatTime += step * spb;
    }
  }

  // ── SFX ────────────────────────────────────────────────────
  private ok() { return !!this.ctx && !this.muted; }
  private T() { return this.ctx!.currentTime; }

  click() { if (!this.ok()) return; const t = this.T(); this.tone(880, t, 0.07, "triangle", 0.18, this.sfxBus, 1320); }
  tick(final = false) {
    if (!this.ok()) return; const t = this.T();
    if (final) { [523, 659, 784, 1047].forEach((f, i) => this.bell(f, t + i * 0.02, 0.8, 0.22, this.sfxBus)); this.noise(t, 0.35, "bandpass", 800, 6000, 0.25, this.sfxBus, 0.8); }
    else this.tone(660, t, 0.16, "square", 0.12, this.sfxBus);
  }
  private static SCALE = [72, 74, 76, 79, 81, 84, 86, 88]; // C major pentatonic from C5
  catchFood(points: number, streak = 0) {
    if (!this.ok()) return; const t = this.T();
    const idx = Math.min(AudioEngine.SCALE.length - 1, Math.max(0, Math.round(points / 8) - 1 + Math.min(2, Math.floor(streak / 4))));
    const f = midi(AudioEngine.SCALE[idx]);
    this.bell(f, t, 0.5, 0.32, this.sfxBus);
    this.tone(150, t, 0.1, "sine", 0.35, this.sfxBus, 70); // thump into the basket
    this.noise(t, 0.05, "bandpass", 3000, 1200, 0.12, this.sfxBus, 1.5);
  }
  golden() {
    if (!this.ok()) return; const t = this.T();
    [72, 76, 79, 84, 88, 91, 96].forEach((m, i) => this.bell(midi(m), t + i * 0.055, 1.1, 0.26, this.sfxBus));
    this.tone(300, t, 0.5, "sawtooth", 0.06, this.sfxBus, 2400);
    this.noise(t, 0.7, "highpass", 4000, 9000, 0.18, this.sfxBus, 2);
    this.tone(90, t, 0.4, "sine", 0.5, this.sfxBus, 45);
  }
  coal() {
    if (!this.ok()) return; const t = this.T();
    this.tone(95, t, 0.45, "sine", 0.7, this.sfxBus, 38);
    this.tone(180, t, 0.3, "sawtooth", 0.18, this.sfxBus, 60);
    this.noise(t, 0.7, "lowpass", 3500, 200, 0.55, this.sfxBus, 0.8);
    this.noise(t + 0.05, 0.9, "highpass", 5000, 7000, 0.12, this.sfxBus, 1); // sizzle
    this.tone(311, t, 0.4, "square", 0.08, this.sfxBus, 233); // sour tritone-ish "womp"
    this.tone(220, t, 0.4, "square", 0.08, this.sfxBus, 165);
  }
  /** snowball hit: glassy shatter + a cold downward shimmer */
  freeze() {
    if (!this.ok()) return; const t = this.T();
    [96, 91, 88, 84, 79].forEach((m, i) => this.bell(midi(m), t + i * 0.045, 0.9, 0.16, this.sfxBus));
    this.noise(t, 0.35, "highpass", 6000, 9500, 0.28, this.sfxBus, 3);
    this.noise(t, 0.12, "bandpass", 2500, 900, 0.3, this.sfxBus, 4);
    this.tone(140, t, 0.25, "sine", 0.4, this.sfxBus, 60);
  }
  thaw() { if (!this.ok()) return; const t = this.T(); this.noise(t, 0.16, "bandpass", 1500, 3500, 0.14, this.sfxBus, 3); this.tone(520, t, 0.14, "triangle", 0.1, this.sfxBus, 900); }
  /** combo multiplier stepped up – the higher the level, the higher the chime */
  comboUp(level: number) {
    if (!this.ok()) return; const t = this.T();
    const base = 79 + Math.min(12, level);
    [0, 4, 7, 12].forEach((o, i) => this.bell(midi(base + o), t + i * 0.04, 0.6, 0.2, this.sfxBus));
    this.noise(t, 0.12, "highpass", 5000, 9000, 0.08, this.sfxBus, 2);
  }
  dodge() { if (!this.ok()) return; const t = this.T(); this.noise(t, 0.22, "bandpass", 2500, 500, 0.16, this.sfxBus, 2); }
  miss() { if (!this.ok()) return; const t = this.T(); this.tone(170, t, 0.12, "sine", 0.14, this.sfxBus, 80); }
  wave(final = false) {
    if (!this.ok()) return; const t = this.T();
    this.noise(t, 0.5, "bandpass", 400, 4500, 0.22, this.sfxBus, 1.2);
    const base = final ? [67, 71, 74, 79] : [72, 76, 79];
    base.forEach((m, i) => this.bell(midi(m), t + 0.12 + i * 0.07, 0.9, 0.2, this.sfxBus));
  }
  fanfare(great: boolean) {
    if (!this.ok()) return; const t = this.T();
    const notes = great ? [72, 76, 79, 84, 88, 91, 96, 100] : [72, 76, 79, 84];
    notes.forEach((m, i) => this.bell(midi(m), t + i * 0.1, 1.4, 0.28, this.sfxBus));
    [48, 55, 60].forEach((m) => this.tone(midi(m), t + notes.length * 0.1 - 0.1, 1.2, "triangle", 0.2, this.sfxBus));
    if (great) for (let i = 0; i < 10; i++) this.sleighBell(t + 0.8 + i * 0.07, 0.25);
  }
  pop() { if (!this.ok()) return; const t = this.T(); this.noise(t, 0.12, "bandpass", 1800, 400, 0.3, this.sfxBus, 1); this.tone(300, t, 0.1, "sine", 0.3, this.sfxBus, 90); }
  firework() {
    if (!this.ok()) return; const t = this.T();
    this.tone(500, t, 0.25, "sine", 0.12, this.sfxBus, 1800);
    this.noise(t + 0.25, 0.5, "lowpass", 3000, 300, 0.45, this.sfxBus, 0.7);
    this.noise(t + 0.3, 0.6, "highpass", 5000, 8000, 0.1, this.sfxBus, 1);
  }
}

let shared: AudioEngine | null = null;
export function getAudio() {
  if (!shared) shared = new AudioEngine();
  return shared;
}
