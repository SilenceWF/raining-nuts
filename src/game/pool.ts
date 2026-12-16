import {
  TIERS, Skin, FoodId, WAVES, FOODS_PER_WAVE, GOLDEN_COUNT, FALL_TIME_START, FALL_TIME_STEP,
  SPAWN_GAP_START, SPAWN_GAP_STEP, LEAD_IN, W, FOOD_BY_ID, COAL_COUNT, SNOW_COUNT,
} from "./config";

export interface PoolItem {
  index: number;
  wave: number;
  kind: "food" | "coal" | "snow";
  food?: FoodId;
  golden: boolean;
  x: number;        // landing lane x (logical px)
  spawnAt: number;  // seconds since game start
  fallTime: number; // seconds to reach the basket line
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rnd: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const LANES = 7;

/**
 * Builds one player's pool.
 *
 * FAIRNESS: every player gets exactly the same bag (same foods, same number of golden
 * items and coals, same speed curve, same point budget in every wave). Only the ORDER
 * is shuffled (seeded) – so it's a fresh game each time, but nobody is luckier on paper.
 */
export function buildPool(seed: number, skin: Skin = "mixed"): PoolItem[] {
  const rnd = mulberry32(seed);

  // 1. all 160 foods, sorted by value (rare/valuable first). Deterministic.
  //    Every tier of the value ladder is skinned as a nut (Team Nuts), a fruit (Team Fruits) or split 50/50 (final).
  const foods: FoodId[] = [];
  for (const t of TIERS) {
    for (let i = 0; i < t.count; i++) {
      foods.push(skin === "nuts" ? t.nut : skin === "fruits" ? t.fruit : i % 2 === 0 ? t.nut : t.fruit);
    }
  }
  foods.sort((a, b) => FOOD_BY_ID[b].points - FOOD_BY_ID[a].points || a.localeCompare(b));

  // 2. snake-draft into waves so every wave holds about the same point budget.
  const perWaveFoods = FOODS_PER_WAVE; // 20
  const waves: FoodId[][] = Array.from({ length: WAVES }, () => []);
  for (let c = 0; c < perWaveFoods; c++) {
    for (let k = 0; k < WAVES; k++) {
      const w = c % 2 === 0 ? k : WAVES - 1 - k;
      waves[w].push(foods[c * WAVES + k]);
    }
  }

  // 3. goldens (5 % of 160 = 8, exactly one per wave). A golden multiplies the running score, so WHEN
  //    it lands matters: every player gets the golden in the very same waves (all of them).
  //    Only the slot inside the wave is random.
  const goldenWaves = new Set<number>();
  const blockSize = WAVES / GOLDEN_COUNT;
  for (let b = 0; b < GOLDEN_COUNT; b++) goldenWaves.add(b * blockSize + (blockSize - 1));
  const coalsPerWave = COAL_COUNT / WAVES, snowPerWave = SNOW_COUNT / WAVES;
  let prevLastHazard = false;

  // 4. build items, shuffle inside each wave, schedule spawns.
  const laneX = (l: number) => 48 + (l * (W - 96)) / (LANES - 1);
  let deck: number[] = [];
  let lastLane = -1;
  const nextLane = () => {
    if (deck.length === 0) {
      deck = shuffle([...Array(LANES).keys()], rnd);
      if (deck[deck.length - 1] === lastLane) deck.reverse();
    }
    const l = deck.pop()!;
    lastLane = l;
    return l;
  };

  const items: PoolItem[] = [];
  let t = LEAD_IN;
  for (let w = 0; w < WAVES; w++) {
    const list: Omit<PoolItem, "index" | "x" | "spawnAt" | "fallTime">[] = [];
    const sortedWave = waves[w]; // already value-sorted
    const goldenIdx = goldenWaves.has(w) ? Math.floor(sortedWave.length / 2) : -1;
    sortedWave.forEach((id, i) => list.push({ wave: w, kind: "food", food: id, golden: i === goldenIdx }));
    for (let k = 0; k < coalsPerWave; k++) list.push({ wave: w, kind: "coal", golden: false });
    for (let k = 0; k < snowPerWave; k++) list.push({ wave: w, kind: "snow", golden: false });

    // hazards (coals + snowballs) never fall back-to-back, and never open the game
    const isH = (it: { kind: string }) => it.kind !== "food";
    const okOrder = (o: typeof list) => {
      if (w === 0 && (isH(o[0]) || isH(o[1]) || isH(o[2]))) return false;
      if (prevLastHazard && isH(o[0])) return false;
      for (let k = 1; k < o.length; k++) if (isH(o[k]) && isH(o[k - 1])) return false;
      return true;
    };
    let order = shuffle(list, rnd);
    for (let tries = 0; tries < 500 && !okOrder(order); tries++) order = shuffle(list, rnd);
    prevLastHazard = isH(order[order.length - 1]);
    const baseFall = FALL_TIME_START - FALL_TIME_STEP * w;
    const baseGap = SPAWN_GAP_START - SPAN(w);
    for (const it of order) {
      const fall = it.kind === "food" ? baseFall * (1 - (FOOD_BY_ID[it.food!].points - 10) / 40 * 0.1) : baseFall;
      items.push({
        ...it,
        index: items.length,
        x: laneX(nextLane()) + (rnd() - 0.5) * 24,
        spawnAt: t,
        fallTime: fall,
      });
      t += baseGap * (0.9 + rnd() * 0.2);
    }
  }
  return items;
}

function SPAN(w: number) {
  return SPAWN_GAP_STEP * w;
}

export function poolEndTime(items: PoolItem[]) {
  return Math.max(...items.map((i) => i.spawnAt + i.fallTime));
}
