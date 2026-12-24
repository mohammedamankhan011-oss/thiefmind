/**
 * How much room is there to improve, before adding any AI?
 *
 * ORDER TEST: same settings, but the guardian acts in a better order.
 * FIXES TEST: same checklist guardian, but the person switches on up to 3 fixes.
 *
 * Choices are made on practice fights. Final scores use new fights.
 * Run it with: npm run headroom
 */
import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runFight } from "../src/fight.js";
import { CHECKLIST, checklistGuardian, randomGuardian } from "../src/players.js";
import { formatTable } from "../src/report.js";
import { createRng, randomInt } from "../src/rng.js";
import type { GuardianOption, ItemId, Player, Rng, Settings } from "../src/types.js";

// ASSUMPTION: half of phones are snatched unlocked. This is a guess, not a fact.
// Even seeds are unlocked and odd seeds are locked, so the split is exactly 50/50.
const UNLOCKED_SHARE = 0.5;
const isUnlocked = (seed: number) => seed % 2 === 0;

const FINAL_FIGHTS = 5000;
const FIX_PRACTICE_FIGHTS = 4000;
const RANDOM_ORDERS = 300;
const IMPROVEMENT_TRIES = 150;

// Each stage has its own seeds, so no final fight is ever used for practice.
const seedsFrom = (first: number, count: number) => Array.from({ length: count }, (_, i) => first + i);
const ORDER_SEEDS = seedsFrom(1_000_000, 1000);
const FIX_SEEDS = seedsFrom(2_000_000, FIX_PRACTICE_FIGHTS);
const FINAL_SEEDS = seedsFrom(3_000_000, FINAL_FIGHTS);

type Person = Omit<Settings, "snatchedUnlocked">;
const nothingOn: Person = {
  simPinOn: false,
  previewsHidden: false,
  theftProtectionOn: false,
  codesBy: "sms",
  bankExtraLock: false,
};

// Invented people, not real ones.
const PEOPLE: { name: string; settings: Person }[] = [
  { name: "A: nothing on", settings: nothingOn },
  { name: "B: SIM PIN", settings: { ...nothingOn, simPinOn: true } },
  { name: "C: codes by app", settings: { ...nothingOn, codesBy: "app" } },
  { name: "D: bank lock", settings: { ...nothingOn, bankExtraLock: true } },
  { name: "E: previews + theft", settings: { ...nothingOn, previewsHidden: true, theftProtectionOn: true } },
];

const FIXES: { name: string; change: Partial<Person>; isOn: (p: Person) => boolean }[] = [
  { name: "SIM PIN", change: { simPinOn: true }, isOn: (p) => p.simPinOn },
  { name: "previews", change: { previewsHidden: true }, isOn: (p) => p.previewsHidden },
  { name: "theft prot.", change: { theftProtectionOn: true }, isOn: (p) => p.theftProtectionOn },
  { name: "app codes", change: { codesBy: "app" }, isOn: (p) => p.codesBy === "app" },
  { name: "bank lock", change: { bankExtraLock: true }, isOn: (p) => p.bankExtraLock },
];
type Fix = (typeof FIXES)[number];

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** 95% margin of error for an average. */
function margin(values: number[]): number {
  const m = mean(values);
  const variance = values.reduce((sum, v) => sum + (v - m) ** 2, 0) / (values.length - 1);
  return 1.96 * Math.sqrt(variance / values.length);
}

function losses(person: Person, guardian: Player<GuardianOption>, seeds: number[]): number[] {
  return seeds.map(
    (seed) => runFight({ seed, settings: { ...person, snatchedUnlocked: isUnlocked(seed) }, guardian }).lossPercent,
  );
}

// ---------- Order search ----------

interface Plan {
  order: ItemId[];
  /** later = finish the list before retrying a failure (like the checklist). now = retry at once. */
  retry: "later" | "now";
}

function planGuardian({ order, retry }: Plan): Player<GuardianOption> {
  const rank = new Map(order.map((id, i) => [id, i]));
  return {
    name: "searched order",
    choose: (options) =>
      options.reduce((best, o) => {
        const byTries = retry === "later" ? o.attempts - best.attempts : 0;
        return (byTries || rank.get(o.target)! - rank.get(best.target)!) < 0 ? o : best;
      }),
  };
}

function shuffled(rng: Rng): ItemId[] {
  const order = [...CHECKLIST];
  for (let i = order.length - 1; i > 0; i--) {
    const j = randomInt(rng, 0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

/** Try many random orders briefly, test the best ones longer, then improve the winner step by step. */
function findBestPlan(person: Person, rng: Rng): Plan {
  const score = (plan: Plan, fights: number) => mean(losses(person, planGuardian(plan), ORDER_SEEDS.slice(0, fights)));
  const keepBest = (plans: Plan[], fights: number, keep: number) =>
    plans
      .map((plan) => ({ plan, loss: score(plan, fights) }))
      .sort((a, b) => a.loss - b.loss)
      .slice(0, keep);

  const orders = [[...CHECKLIST], ...Array.from({ length: RANDOM_ORDERS }, () => shuffled(rng))];
  const plans = orders.flatMap((order): Plan[] => [{ order, retry: "later" }, { order, retry: "now" }]);
  const finalists = keepBest(plans, 150, 20).map((r) => r.plan);
  // The checklist always reaches the longer round, so the search can never overlook it.
  finalists.push({ order: [...CHECKLIST], retry: "later" });
  let best = keepBest(finalists, ORDER_SEEDS.length, 1)[0]!;

  for (let i = 0; i < IMPROVEMENT_TRIES; i++) {
    const order = [...best.plan.order];
    const [moved] = order.splice(randomInt(rng, 0, order.length - 1), 1);
    order.splice(randomInt(rng, 0, order.length), 0, moved!);
    const plan: Plan = { order, retry: best.plan.retry };
    const loss = score(plan, ORDER_SEEDS.length);
    if (loss < best.loss) best = { plan, loss };
  }
  return best.plan;
}

// ---------- Fixes search ----------

const applyFixes = (person: Person, fixes: Fix[]): Person => Object.assign({ ...person }, ...fixes.map((f) => f.change));

/** Every group of 0, 1, 2 or 3 fixes. */
function groupsUpTo3(fixes: Fix[]): Fix[][] {
  return fixes
    .reduce<Fix[][]>((groups, fix) => [...groups, ...groups.map((g) => [...g, fix])], [[]])
    .filter((g) => g.length <= 3);
}

function findFixes(person: Person) {
  const available = FIXES.filter((f) => !f.isOn(person));
  const tried = groupsUpTo3(available)
    .map((group) => ({ group, loss: mean(losses(applyFixes(person, group), checklistGuardian, FIX_SEEDS)) }))
    .sort((a, b) => a.loss - b.loss);
  const singles = tried.filter((t) => t.group.length === 1).slice(0, 3).map((t) => t.group[0]!);
  return { best: tried[0]!.group, singles, groupsTried: tried.length };
}

// ---------- One person (each test runs in its own process) ----------

const final = (person: Person, guardian: Player<GuardianOption>) => losses(person, guardian, FINAL_SEEDS);

function orderTest(index: number) {
  const person = PEOPLE[index]!.settings;
  const plan = findBestPlan(person, createRng(index, "order search"));
  return {
    plan,
    random: final(person, randomGuardian),
    checklist: final(person, checklistGuardian),
    retryNow: final(person, planGuardian({ order: [...CHECKLIST], retry: "now" })),
    bestOrder: final(person, planGuardian(plan)),
  };
}

function fixesTest(index: number) {
  const person = PEOPLE[index]!.settings;
  const fixes = findFixes(person);
  return {
    bestFixes: fixes.best.map((f) => f.name),
    singleFixes: fixes.singles.map((f) => f.name),
    groupsTried: fixes.groupsTried,
    withSingles: final(applyFixes(person, fixes.singles), checklistGuardian),
    withBest: final(applyFixes(person, fixes.best), checklistGuardian),
  };
}

const TESTS = { order: orderTest, fixes: fixesTest };
type TestName = keyof typeof TESTS;
type Scores = "random" | "checklist" | "retryNow" | "bestOrder" | "withSingles" | "withBest";

function inOwnProcess<T extends TestName>(test: T, index: number): Promise<ReturnType<(typeof TESTS)[T]>> {
  return new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), [test, String(index)]);
    child.once("message", (result) => resolve(result as ReturnType<(typeof TESTS)[T]>));
    child.once("error", reject);
    child.once("exit", (code) => reject(new Error(`The ${test} test for person ${index} stopped early (code ${code})`)));
  });
}

// ---------- Report ----------

const show = (values: number[]) => `${mean(values).toFixed(1)} ±${margin(values).toFixed(1)}`;
/** Points saved. Both sides use the same seeds, so we compare fight by fight. */
const saved = (before: number[], after: number[]) => before.map((loss, i) => loss - after[i]!);
const showSaved = (values: number[]) => `${mean(values) < 0 ? "" : "+"}${mean(values).toFixed(2)} ±${margin(values).toFixed(2)}`;

async function main() {
  // Safety check: our order player, given the checklist's own order, must match the real checklist.
  const copy = planGuardian({ order: [...CHECKLIST], retry: "later" });
  const sample = ORDER_SEEDS.slice(0, 200);
  if (String(losses(nothingOn, copy, sample)) !== String(losses(nothingOn, checklistGuardian, sample))) {
    throw new Error("The order player does not match the real checklist.");
  }

  const start = performance.now();
  const results = await Promise.all(
    PEOPLE.map(async (_, i) => {
      const [order, fixes] = await Promise.all([inOwnProcess("order", i), inOwnProcess("fixes", i)]);
      return { ...order, ...fixes };
    }),
  );
  /** Average the 5 people for each seed, so the margin stays honest: they share the same seeds. */
  const everyone = (key: Scores) => FINAL_SEEDS.map((_, s) => mean(results.map((r) => r[key][s]!)));
  const all = {
    random: everyone("random"),
    checklist: everyone("checklist"),
    retryNow: everyone("retryNow"),
    bestOrder: everyone("bestOrder"),
    withSingles: everyone("withSingles"),
    withBest: everyone("withBest"),
  };
  const rows = (make: (r: Record<Scores, number[]>) => string[]) => [
    ...results.map((r, i) => [PEOPLE[i]!.name, ...make(r)]),
    ["AVERAGE", ...make(all)],
  ];

  console.log(`\nHEADROOM TEST: how much could be improved?`);
  console.log(`Loss is the percent of the digital life lost. Lower is better.`);
  console.log(`ASSUMPTION: ${100 * UNLOCKED_SHARE}% of phones are snatched unlocked.`);
  console.log(`Final scores: ${FINAL_FIGHTS} new fights per person. ± is the 95% margin of error.`);

  console.log(`\n1. ORDER TEST: no new fixes, only a different order\n`);
  console.log(
    formatTable(
      ["Person", "Random", "Checklist", "Best order", "Saved vs checklist"],
      rows((r) => [show(r.random), show(r.checklist), show(r.bestOrder), showSaved(saved(r.checklist, r.bestOrder))]),
    ),
  );
  console.log(`\nBest order found for each person (from about ${2 * RANDOM_ORDERS + IMPROVEMENT_TRIES} plans tried):`);
  results.forEach((r, i) =>
    console.log(`  ${PEOPLE[i]!.name}\n    ${r.plan.order.join(" > ")}\n    retry failures: ${r.plan.retry}`),
  );

  console.log(`\n2. FIXES TEST: same checklist guardian, up to 3 new fixes\n`);
  console.log(
    formatTable(
      ["Person", "No fixes", "Top 3 singles", "Best group", "Group saves", "Group vs singles"],
      rows((r) => [
        show(r.checklist),
        show(r.withSingles),
        show(r.withBest),
        showSaved(saved(r.checklist, r.withBest)),
        showSaved(saved(r.withSingles, r.withBest)),
      ]),
    ),
  );
  console.log(`\nFixes chosen on practice fights:`);
  results.forEach((r, i) => {
    console.log(`  ${PEOPLE[i]!.name} (${r.groupsTried} groups tried)`);
    console.log(`    top 3 singles: ${r.singleFixes.join(", ")}`);
    console.log(`    best group:    ${r.bestFixes.join(", ")}`);
  });

  console.log(`\n3. SIDE BY SIDE (average of the 5 people, points of loss saved)\n`);
  console.log(
    formatTable(
      ["Change", "Points saved"],
      [
        ["Checklist instead of random", showSaved(saved(all.random, all.checklist))],
        ["Checklist order, but retry at once", showSaved(saved(all.checklist, all.retryNow))],
        ["Best order instead of checklist", showSaved(saved(all.checklist, all.bestOrder))],
        ["Top 3 single fixes", showSaved(saved(all.checklist, all.withSingles))],
        ["Best group of fixes", showSaved(saved(all.checklist, all.withBest))],
      ],
    ),
  );
  console.log(`\nMargins cover luck in the fights only. They do not cover wrong assumptions.`);
  console.log(`Finished in ${((performance.now() - start) / 1000).toFixed(0)} seconds.\n`);
}

if (process.send) {
  const [test, index] = process.argv.slice(2);
  process.send(TESTS[test as TestName](Number(index)), () => process.disconnect());
} else {
  await main();
}
