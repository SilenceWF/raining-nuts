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
  { id: "peanut",    points: 10, count: 20, kind: "nut",   name: { en: "Peanut",       el: "Φιστίκι" } },
  { id: "banana",    points: 10, count: 14, kind: "dried", name: { en: "Dried banana", el: "Αποξ. μπανάνα" } },
  { id: "walnut",    points: 15, count: 14, kind: "nut",   name: { en: "Walnut",       el: "Καρύδι" } },
  { id: "hazelnut",  points: 15, count: 14, kind: "nut",   name: { en: "Hazelnut",     el: "Φουντούκι" } },
  { id: "almond",    points: 20, count: 13, kind: "nut",   name: { en: "Almond",       el: "Αμύγδαλο" } },
  { id: "apricot",   points: 20, count: 11, kind: "dried", name: { en: "Apricot",      el: "Βερίκοκο" } },
  { id: "kiwi",      points: 20, count: 11, kind: "dried", name: { en: "Kiwi",         el: "Ακτινίδιο" } },
  { id: "mix",       points: 20, count: 9, kind: "dried", name: { en: "Fruit mix",    el: "Μείγμα φρούτων" } },
  { id: "brazil",    points: 25, count: 11, kind: "nut",   name: { en: "Brazil nut",   el: "Καρύδι Βραζιλίας" } },
  { id: "cashew",    points: 25, count: 9, kind: "nut",   name: { en: "Cashew",       el: "Κάσιους" } },
  { id: "fig",       points: 25, count: 8, kind: "dried", name: { en: "Fig",          el: "Σύκο" } },
  { id: "mango",     points: 30, count: 8, kind: "dried", name: { en: "Mango",        el: "Μάνγκο" } },
  { id: "pecan",     points: 35, count: 6, kind: "nut",   name: { en: "Pecan",        el: "Πεκάν" } },
  { id: "pistachio", points: 40, count: 6, kind: "nut",   name: { en: "Pistachio",    el: "Φιστίκι Αιγίνης" } },
  { id: "macadamia", points: 50, count: 6, kind: "nut",   name: { en: "Macadamia",    el: "Μακαντέμια" } },
];

export const FOOD_BY_ID = Object.fromEntries(FOODS.map((f) => [f.id, f])) as Record<FoodId, FoodDef>;

// ── The pool ─────────────────────────────────────────────────
// POOL_SIZE counts only the FOODS ("items left" in the HUD). Coals and snowballs are hazards on top.
export const WAVES = 8;
export const FOODS_PER_WAVE = 20;
export const POOL_SIZE = WAVES * FOODS_PER_WAVE;      // 160 foods
export const COAL_COUNT = 16;                         // 2 per wave
export const SNOW_COUNT = 16;                         // 2 per wave
export const ITEMS_PER_WAVE = FOODS_PER_WAVE + (COAL_COUNT + SNOW_COUNT) / WAVES; // 24
export const TOTAL_ITEMS = WAVES * ITEMS_PER_WAVE;    // 192 things fall in total
export const GOLDEN_COUNT = 8;                        // 8 / 160 = 5 %, one per wave
export const GOLDEN_MULT = 1.25;                      // whole running score x1.25 (x8 => ~x6 overall, like v1)
export const COAL_PENALTY = 100;                      // points lost when a coal hits

// ── Combo ────────────────────────────────────────────────────
export const COMBO_STEP = 3;     // every 3 catches in a row ...
export const COMBO_INC = 0.1;    // ... the multiplier grows by 0.1
export const COMBO_MAX = 2.0;    // cap (reached after 30 catches in a row)
export const comboMult = (streak: number) => Math.min(COMBO_MAX, 1 + COMBO_INC * Math.floor(streak / COMBO_STEP));

// ── Difficulty curve (identical for every player) ────────────
export const FALL_TIME_START = 2.25;  // seconds to fall the screen at wave 1 (v1: 2.7, now 1.2x faster)
export const FALL_TIME_STEP = 0.125;  // faster each wave
export const SPAWN_GAP_START = 0.77;  // seconds between spawns at wave 1
export const SPAWN_GAP_STEP = 0.033;
export const LEAD_IN = 0.5;           // seconds before the first item

// ── Basket ───────────────────────────────────────────────────
export const BASKET_MAX_SPEED = 940;  // px/s, same cap on every device
export const BASKET_HALF_W = 60;
export const BASKET_Y = 585;          // rim height (items are caught when they cross it)
export const STUN_TIME = 0.8;         // seconds the basket is slowed after a coal
export const STUN_SPEED_FACTOR = 0.45;
export const SNOW_STUN = 0.75;        // seconds the basket is frozen solid by a snowball (no points lost)

/** Hard upper bound for a legit score (every food at max combo, all goldens counted first). */
export const MAX_SCORE = (() => {
  const sum = FOODS.reduce((a, f) => a + f.points * f.count, 0);
  return Math.ceil(sum * COMBO_MAX * Math.pow(GOLDEN_MULT, GOLDEN_COUNT)) + 50;
})();

export const NICK_MAX = 14;
