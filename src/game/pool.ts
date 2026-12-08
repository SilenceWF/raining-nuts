import {
  FOODS, FoodId, WAVES, ITEMS_PER_WAVE, GOLDEN_COUNT, FALL_TIME_START, FALL_TIME_STEP,
  SPAWN_GAP_START, SPAWN_GAP_STEP, LEAD_IN, W, FOOD_BY_ID,
} from "./config";

export interface PoolItem {
  index: number;
  wave: number;
  kind: "food" | "coal";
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
export function buildPool(seed: number): PoolItem[] {
  const rnd = mulberry32(seed);

  // 1. all 72 foods, sorted by value (rare/valuable first). Deterministic.
  const foods: FoodId[] = [];
  for (const f of FOODS) for (let i = 0; i < f.count; i++) foods.push(f.id);
  foods.sort((a, b) => FOOD_BY_ID[b].points - FOOD_BY_ID[a].points || a.localeCompare(b));

  // 2. snake-draft into waves so every wave holds about the same point budget.
  const perWaveFoods = ITEMS_PER_WAVE - 1; // 9
  const waves: FoodId[][] = Array.from({ length: WAVES }, () => []);
  for (let c = 0; c < perWaveFoods; c++) {
    for (let k = 0; k < WAVES; k++) {
      const w = c % 2 === 0 ? k : WAVES - 1 - k;
      waves[w].push(foods[c * WAVES + k]);
    }
  }

  // 3. goldens (5 % of 80 = 4). The golden multiplies the running score, so WHEN it lands matters:
  //    to keep luck out of it, every player gets goldens in the very same waves (2, 4, 6, 8).
  //    Only the slot inside the wave is random.
  const goldenWaves = new Set<number>();
  const blockSize = WAVES / GOLDEN_COUNT;
  for (let b = 0; b < GOLDEN_COUNT; b++) goldenWaves.add(b * blockSize + (blockSize - 1));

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
    list.push({ wave: w, kind: "coal", golden: false });

    let order = shuffle(list, rnd);
    // never open the game with a coal
    if (w === 0) {
      while (order[0].kind === "coal" || order[1].kind === "coal") order = shuffle(list, rnd);
    }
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
