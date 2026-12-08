// Real-time scenery: the sky, hills, trees and ground follow the player's local clock.
// Snow, string lights and the Christmas look stay on at every hour.
// Test any hour with  ?time=14.5  (or ?time=22) in the URL.

export interface Palette {
  top: string; mid: string; low: string; hor: string;
  farHill: string; farTree: string; midHill: string;
  treeA: string; treeB: string; treeC: string;
  gTop: string; gMid: string; gBot: string;
  /** 1 = deep night (stars, aurora, moon) … 0 = full day */
  night: number;
}
export interface Sky extends Palette {
  hour: number;
  body: "sun" | "moon";
  /** 0 → 1 across the sky (sunrise→sunset / moonrise→moonset) */
  bodyP: number;
  label: "night" | "dawn" | "day" | "sunset" | "dusk";
}

const NIGHT: Palette = {
  top: "#070b26", mid: "#16256a", low: "#3c5aa6", hor: "#c98fb0",
  farHill: "#7f96cf", farTree: "#27406f", midHill: "#c6d6f2",
  treeA: "#0f4a3d", treeB: "#14594a", treeC: "#0e4337",
  gTop: "#ffffff", gMid: "#e3eeff", gBot: "#a9c1ea", night: 1,
};
const DAWN: Palette = {
  top: "#3a3f8f", mid: "#8a6fb0", low: "#f08a8a", hor: "#ffc98a",
  farHill: "#a58fc0", farTree: "#43508a", midHill: "#e8d6ea",
  treeA: "#17594a", treeB: "#1d6a58", treeC: "#165244",
  gTop: "#ffffff", gMid: "#fbeaf0", gBot: "#c8b8e0", night: 0.35,
};
const DAY: Palette = {
  top: "#2f86e0", mid: "#5eaef2", low: "#9fd4fa", hor: "#d8f0ff",
  farHill: "#8fb4e0", farTree: "#2f6f66", midHill: "#f2f8ff",
  treeA: "#1b6b52", treeB: "#218062", treeC: "#1a634c",
  gTop: "#ffffff", gMid: "#f4f9ff", gBot: "#c9ddf5", night: 0,
};
const SUNSET: Palette = {
  top: "#35479a", mid: "#b0589a", low: "#ff8f66", hor: "#ffd08a",
  farHill: "#9c7fb8", farTree: "#4a4a82", midHill: "#f6dcdc",
  treeA: "#17594a", treeB: "#1d6a58", treeC: "#165244",
  gTop: "#ffffff", gMid: "#ffeee8", gBot: "#e0bcd0", night: 0.3,
};
const DUSK: Palette = {
  top: "#12184a", mid: "#3a2f7a", low: "#8a4f9a", hor: "#e07a8a",
  farHill: "#6f78b8", farTree: "#34407a", midHill: "#b9bfe6",
  treeA: "#0f4a3d", treeB: "#14594a", treeC: "#0e4337",
  gTop: "#f6f6ff", gMid: "#dfe4fb", gBot: "#a3b0e0", night: 0.75,
};

const TIMELINE: [number, Palette, Sky["label"]][] = [
  [0, NIGHT, "night"], [5, NIGHT, "night"], [7, DAWN, "dawn"], [9.5, DAY, "day"],
  [15.5, DAY, "day"], [17.5, SUNSET, "sunset"], [19.5, DUSK, "dusk"], [21, NIGHT, "night"], [24, NIGHT, "night"],
];

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixHex = (a: string, b: string, k: number) => {
  const x = hex(a), y = hex(b);
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("");
};

/** Local hour as a fraction (14.5 = 14:30). `?time=` overrides it, handy for testing. */
export function getHour(): number {
  if (typeof window !== "undefined") {
    const q = new URLSearchParams(window.location.search).get("time");
    if (q !== null && q !== "" && isFinite(Number(q))) return ((Number(q) % 24) + 24) % 24;
  }
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}

export function skyAt(hour: number = getHour()): Sky {
  let i = 0;
  while (i < TIMELINE.length - 2 && hour >= TIMELINE[i + 1][0]) i++;
  const [h0, p0, l0] = TIMELINE[i], [h1, p1, l1] = TIMELINE[i + 1];
  const k = Math.min(1, Math.max(0, (hour - h0) / (h1 - h0)));
  const p = {} as Palette;
  for (const key of Object.keys(p0) as (keyof Palette)[]) {
    if (key === "night") p.night = p0.night + (p1.night - p0.night) * k;
    else (p as unknown as Record<string, string>)[key] = mixHex(p0[key] as string, p1[key] as string, k);
  }
  const sun = hour >= 6.5 && hour < 18.5;
  const bodyP = sun ? (hour - 6.5) / 12 : ((hour < 6.5 ? hour + 24 : hour) - 18.5) / 12;
  return { ...p, hour, body: sun ? "sun" : "moon", bodyP, label: k < 0.5 ? l0 : l1 };
}
