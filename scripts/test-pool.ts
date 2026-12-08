import { buildPool, poolEndTime } from "../src/game/pool";
import { FOOD_BY_ID, POOL_SIZE, TOTAL_ITEMS, MAX_SCORE, WAVES, GOLDEN_COUNT, COAL_COUNT, SNOW_COUNT, comboMult } from "../src/game/config";

let fail = 0;
const ok = (c: boolean, msg: string) => { if (!c) { fail++; console.error("FAIL:", msg); } };

const compo = (items: ReturnType<typeof buildPool>) =>
  JSON.stringify(items.map((i) => (i.kind !== "food" ? i.kind : i.food)).sort());
const waveSums = (items: ReturnType<typeof buildPool>) => {
  const s = Array(WAVES).fill(0);
  for (const i of items) if (i.kind === "food") s[i.wave] += FOOD_BY_ID[i.food!].points;
  return s.join(",");
};

const ref = buildPool(1);
const refCompo = compo(ref);
const refSums = waveSums(ref);
let minEnd = 1e9, maxEnd = 0, firstCoal = 99;
const orders = new Set<string>();

for (let seed = 1; seed <= 1000; seed++) {
  const p = buildPool(seed * 7919);
  ok(p.length === TOTAL_ITEMS, "total size");
  ok(p.filter((i) => i.kind === "food").length === POOL_SIZE, "food pool size");
  ok(p.filter((i) => i.golden).length === GOLDEN_COUNT, "golden count");
  ok(p.filter((i) => i.kind === "coal").length === COAL_COUNT, "coal count");
  ok(compo(p) === refCompo, "composition differs for seed " + seed);
  ok(waveSums(p) === refSums, "wave point budget differs for seed " + seed);
  ok(p.filter((i) => i.kind === "snow").length === SNOW_COUNT, "snow count");
  for (let w = 0; w < WAVES; w++) {
    ok(p.filter((i) => i.wave === w && i.kind === "coal").length === COAL_COUNT / WAVES, "coals per wave");
    ok(p.filter((i) => i.wave === w && i.kind === "snow").length === SNOW_COUNT / WAVES, "snow per wave");
    ok(p.filter((i) => i.wave === w && i.golden).length === 1, "1 golden per wave");
  }
  ok(p[0].kind === "food" && p[1].kind === "food" && p[2].kind === "food", "no hazard opening");
  for (let k = 1; k < p.length; k++) ok(!(p[k].kind !== "food" && p[k - 1].kind !== "food"), "hazards back-to-back");
  ok(p.every((i) => i.x >= 20 && i.x <= 430), "x in bounds");
  for (let k = 1; k < p.length; k++) ok(p[k].spawnAt > p[k - 1].spawnAt, "monotonic spawns");
  const e = poolEndTime(p);
  minEnd = Math.min(minEnd, e); maxEnd = Math.max(maxEnd, e);
  orders.add(p.map((i) => i.food ?? "c").join(","));
  firstCoal = Math.min(firstCoal, p.findIndex((i) => i.kind === "coal"));
}
const total = [...Array(1)].map(() => ref.filter((i) => i.kind === "food").reduce((a, i) => a + FOOD_BY_ID[i.food!].points, 0))[0];
console.log("foods total points:", total, "| wave budgets:", refSums);
console.log("max legit score bound:", MAX_SCORE, "| combo at 30 streak:", comboMult(30), "at 9:", comboMult(9));
console.log(`game length: ${minEnd.toFixed(1)}s – ${maxEnd.toFixed(1)}s | distinct orders in 1000 pools: ${orders.size}`);
if (fail) { console.error(fail + " failures"); process.exit(1); }
console.log("✔ pool fairness checks passed");
