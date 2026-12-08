// ───────────────────────────────────────────────────────────────
//  All the tunable game rules live here.
// ───────────────────────────────────────────────────────────────

export const BRAND = {
  title: { en: "Dryfo Falling Nuts", el: "Dryfo Falling Nuts" },
  company: "Dryfo",
};

/** Logical (virtual) canvas size – everything is scaled to fit the screen. */
export const W = 450;
export const H = 800;

export type FoodId =
  | "peanut" | "banana" | "walnut" | "hazelnut" | "almond" | "apricot" | "kiwi" | "mix"
  | "brazil" | "cashew" | "fig" | "mango" | "pecan" | "pistachio" | "macadamia";

export interface FoodDef {
  id: FoodId;
  points: number;
  /** how many of this food are inside the pool (rarer = worth more) */
  count: number;
  kind: "nut" | "dried";
  name: { en: string; el: string };
}

// Points follow value / rarity: cheap & common = few points, premium & rare = many points.
export const FOODS: FoodDef[] = [
  { id: "peanut",    points: 10, count: 8, kind: "nut",   name: { en: "Peanut",       el: "Φιστίκι" } },
  { id: "banana",    points: 10, count: 6, kind: "dried", name: { en: "Dried banana", el: "Αποξ. μπανάνα" } },
  { id: "walnut",    points: 15, count: 6, kind: "nut",   name: { en: "Walnut",       el: "Καρύδι" } },
  { id: "hazelnut",  points: 15, count: 6, kind: "nut",   name: { en: "Hazelnut",     el: "Φουντούκι" } },
  { id: "almond",    points: 20, count: 6, kind: "nut",   name: { en: "Almond",       el: "Αμύγδαλο" } },
  { id: "apricot",   points: 20, count: 5, kind: "dried", name: { en: "Apricot",      el: "Βερίκοκο" } },
  { id: "kiwi",      points: 20, count: 5, kind: "dried", name: { en: "Kiwi",         el: "Ακτινίδιο" } },
  { id: "mix",       points: 20, count: 4, kind: "dried", name: { en: "Fruit mix",    el: "Μείγμα φρούτων" } },
  { id: "brazil",    points: 25, count: 5, kind: "nut",   name: { en: "Brazil nut",   el: "Καρύδι Βραζιλίας" } },
  { id: "cashew",    points: 25, count: 4, kind: "nut",   name: { en: "Cashew",       el: "Κάσιους" } },
  { id: "fig",       points: 25, count: 4, kind: "dried", name: { en: "Fig",          el: "Σύκο" } },
  { id: "mango",     points: 30, count: 4, kind: "dried", name: { en: "Mango",        el: "Μάνγκο" } },
  { id: "pecan",     points: 35, count: 3, kind: "nut",   name: { en: "Pecan",        el: "Πεκάν" } },
  { id: "pistachio", points: 40, count: 3, kind: "nut",   name: { en: "Pistachio",    el: "Φιστίκι Αιγίνης" } },
  { id: "macadamia", points: 50, count: 3, kind: "nut",   name: { en: "Macadamia",    el: "Μακαντέμια" } },
];

export const FOOD_BY_ID = Object.fromEntries(FOODS.map((f) => [f.id, f])) as Record<FoodId, FoodDef>;

// ── The pool ─────────────────────────────────────────────────
export const WAVES = 8;
export const ITEMS_PER_WAVE = 10;               // 9 foods + 1 coal
export const POOL_SIZE = WAVES * ITEMS_PER_WAVE; // 80
export const GOLDEN_COUNT = 4;                  // 4 / 80 = 5 %
export const COAL_COUNT = WAVES;                // 8 / 80 = 10 %

export const GOLDEN_MULT = 1.5;                 // whole running score x1.5
export const COAL_PENALTY = 100;                // points lost when a coal hits

// ── Difficulty curve (identical for every player) ────────────
export const FALL_TIME_START = 2.7;   // seconds to fall the screen at wave 1
export const FALL_TIME_STEP = 0.15;   // faster each wave
export const SPAWN_GAP_START = 0.92;  // seconds between spawns at wave 1
export const SPAWN_GAP_STEP = 0.04;
export const LEAD_IN = 0.5;           // seconds before the first item

// ── Basket ───────────────────────────────────────────────────
export const BASKET_MAX_SPEED = 780;  // px/s, same cap on every device
export const BASKET_HALF_W = 60;
export const BASKET_Y = 585;          // rim height (items are caught when they cross it)
export const STUN_TIME = 0.8;         // seconds the basket is slowed after a coal
export const STUN_SPEED_FACTOR = 0.45;

/** Hard upper bound for a legit score (all goldens first, then every food). */
export const MAX_SCORE = (() => {
  const sum = FOODS.reduce((a, f) => a + f.points * f.count, 0);
  return Math.ceil(sum * Math.pow(GOLDEN_MULT, GOLDEN_COUNT)) + 50;
})();

export const NICK_MAX = 14;
