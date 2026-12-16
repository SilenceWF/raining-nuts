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
  | "peanut" | "walnut" | "hazelnut" | "almond" | "brazil" | "cashew" | "pecan" | "pistachio" | "macadamia"
  | "banana" | "raisin" | "cranberry" | "apricot" | "kiwi" | "fig" | "mango" | "date" | "mix";

/** The two teams. A team only gets its own kind of item in qualifying; the final mixes both. */
export type Group = "nuts" | "fruits";
export type Skin = Group | "mixed";
export const GROUPS: Group[] = ["nuts", "fruits"];
export const isGroup = (v: unknown): v is Group => v === "nuts" || v === "fruits";

export interface FoodDef {
  id: FoodId;
  points: number;
  kind: "nut" | "dried";
  tier: number;
  name: { en: string; el: string };
}

// ── The value ladder ─────────────────────────────────────────
// Every team pool has EXACTLY the same ladder (same points, same counts); only the picture differs.
// That keeps a Team Nuts score and a Team Fruits score directly comparable, and the mixed final just as fair.
// Cheap & common = few points, premium & rare = many points.
export interface Tier { points: number; count: number; nut: FoodId; fruit: FoodId }
export const TIERS: Tier[] = [
  { points: 10, count: 38, nut: "peanut",    fruit: "banana" },
  { points: 15, count: 22, nut: "walnut",    fruit: "raisin" },
  { points: 15, count: 22, nut: "hazelnut",  fruit: "cranberry" },
  { points: 20, count: 22, nut: "almond",    fruit: "apricot" },
  { points: 25, count: 14, nut: "brazil",    fruit: "kiwi" },
  { points: 25, count: 12, nut: "cashew",    fruit: "fig" },
  { points: 35, count: 10, nut: "pecan",     fruit: "mango" },
  { points: 40, count: 10, nut: "pistachio", fruit: "date" },
  { points: 50, count: 10, nut: "macadamia", fruit: "mix" },
];

const N = (en: string, el: string) => ({ en, el });
const NAMES: Record<FoodId, { en: string; el: string }> = {
  peanut: N("Peanut", "Φιστίκι"), walnut: N("Walnut", "Καρύδι"), hazelnut: N("Hazelnut", "Φουντούκι"), almond: N("Almond", "Αμύγδαλο"),
  brazil: N("Brazil nut", "Καρύδι Βραζιλίας"), cashew: N("Cashew", "Κάσιους"), pecan: N("Pecan", "Πεκάν"),
  pistachio: N("Pistachio", "Φιστίκι Αιγίνης"), macadamia: N("Macadamia", "Μακαντέμια"),
  banana: N("Dried banana", "Αποξ. μπανάνα"), raisin: N("Raisins", "Σταφίδες"), cranberry: N("Cranberries", "Κράνμπερι"),
  apricot: N("Apricot", "Βερίκοκο"), kiwi: N("Kiwi", "Ακτινίδιο"), fig: N("Fig", "Σύκο"), mango: N("Mango", "Μάνγκο"),
  date: N("Date", "Χουρμάς"), mix: N("Fruit mix", "Μείγμα φρούτων"),
};

export const FOODS: FoodDef[] = TIERS.flatMap((t, i) => [
  { id: t.nut, points: t.points, kind: "nut" as const, tier: i, name: NAMES[t.nut] },
  { id: t.fruit, points: t.points, kind: "dried" as const, tier: i, name: NAMES[t.fruit] },
]);
export const FOOD_BY_ID = Object.fromEntries(FOODS.map((f) => [f.id, f])) as Record<FoodId, FoodDef>;
/** the foods a given pool shows (used by the "points" legend) */
export const foodsFor = (skin: Skin): FoodDef[] =>
  FOODS.filter((f) => skin === "mixed" || (skin === "nuts") === (f.kind === "nut")).sort((a, b) => b.points - a.points);

// ── The pool ─────────────────────────────────────────────────
// POOL_SIZE counts only the foods ("items left" in the HUD). Coals and snowballs are hazards on top.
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
// keyboard: a tap hops a little, holding the key glides at a calm constant speed (never above BASKET_MAX_SPEED)
export const KEY_HOP = 56;          // px per tap
export const KEY_HOLD_DELAY = 0.13;  // s before a held key starts gliding
export const KEY_GLIDE = 520;        // px/s while gliding
export const BASKET_Y = 585;          // rim height (items are caught when they cross it)
export const STUN_TIME = 0.8;         // seconds the basket is slowed after a coal
export const STUN_SPEED_FACTOR = 0.45;
export const SNOW_STUN = 0.75;        // seconds the basket is frozen solid by a snowball (no points lost)

/** Hard upper bound for a legit score (every food at max combo, all goldens counted first). */
export const MAX_SCORE = (() => {
  const sum = TIERS.reduce((a, t) => a + t.points * t.count, 0);
  return Math.ceil(sum * COMBO_MAX * Math.pow(GOLDEN_MULT, GOLDEN_COUNT)) + 50;
})();

export const NICK_MAX = 14;
