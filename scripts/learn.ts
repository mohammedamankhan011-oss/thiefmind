/**
 * The learning test: a thief and a guardian that keep answering each other.
 *
 *   npm run learn          AI with code, code-only learning, then the final test
 *   npm run learn -- code  only code-only learning (no AI calls)
 *
 * AI replies are saved in data/ai, so running it again repeats no calls.
 */
import { fork } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CarefulAi, LIMITS, LimitReached, geminiSender } from "../src/ai.js";
import { LEARNING, findToughThief, learn, losses, noAi, simpleThiefPlan, type Learned } from "../src/learn.js";
import { PEOPLE } from "../src/people.js";
import { guardianFrom, thiefFrom, validatePlan, type Plan } from "../src/plan.js";
import { checklistGuardian, randomGuardian } from "../src/players.js";
import { formatTable } from "../src/report.js";
import { createRng } from "../src/rng.js";
import { margin, mean, saved, seedsFrom, show, showSaved } from "../src/stats.js";
import type { GuardianOption, Player } from "../src/types.js";

const root = new URL("../", import.meta.url);
const path = (name: string) => fileURLToPath(new URL(name, root));
const KEYS = PEOPLE.map((p) => p.name[0]!);

// ---------- Rules of the final test, fixed before the AI was run ----------

const FINAL_SEEDS = seedsFrom(40_000_000, 5000);
const TOUGH_THIEF_START = 30_000_000;
/** B asks for at least this many points. */
const GOAL_POINTS = 3;
/** C: closer than this counts as a match. */
const MATCH_POINTS = 1;
/** The first code-only run is the main one. The others only show how much learning luck matters. */
const CODE_RUNS = 5;

const GUARDIANS = ["random", "checklist", "lastNight", "code", "ai"] as const;
type GuardianName = (typeof GUARDIANS)[number];
const TITLES: Record<GuardianName, string> = {
  random: "Random",
  checklist: "Checklist",
  lastNight: "Last night's order",
  code: "Code-only learning",
  ai: "AI with code",
};
/** These two learned, so thieves made against them are left out when comparing learning luck. */
const NEUTRAL: GuardianName[] = ["random", "checklist", "lastNight"];

interface PersonLearned {
  code: Learned[];
  ai: Learned;
}

function lastNight(index: number): Plan {
  const orders = JSON.parse(readFileSync(path("data/last-night.json"), "utf8")) as Record<string, string[]>;
  return validatePlan({ retry: "now", moves: orders[KEYS[index]!]!.map((move) => ({ move })) }, "guardian");
}

function guardianNamed(name: GuardianName, index: number, learned: PersonLearned): Player<GuardianOption> {
  if (name === "random") return randomGuardian;
  if (name === "checklist") return checklistGuardian;
  if (name === "lastNight") return guardianFrom(lastNight(index));
  return guardianFrom(name === "ai" ? learned.ai.guardian : learned.code[0]!.guardian);
}

// ---------- Work that runs in its own process ----------

const jobs = {
  /** One full code-only learning run. */
  code: (index: number, run: number) =>
    learn(PEOPLE[index]!.settings, lastNight(index), noAi, createRng(index, `code learning ${run}`)),

  /** One held-out thief, built to hurt one guardian. */
  tough: async (index: number, target: number) =>
    findToughThief(
      PEOPLE[index]!.settings,
      guardianNamed(GUARDIANS[target]!, index, readLearned()[index]!),
      createRng(index, `tough thief ${target}`),
      TOUGH_THIEF_START + target * 100_000,
    ),
};
type Jobs = typeof jobs;

function inOwnProcess<T extends keyof Jobs>(job: T, a: number, b: number): Promise<Awaited<ReturnType<Jobs[T]>>> {
  return new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), [job, String(a), String(b)]);
    child.once("message", (result) => resolve(result as Awaited<ReturnType<Jobs[T]>>));
    child.once("error", reject);
    child.once("exit", (code) => reject(new Error(`${job} ${a} ${b} stopped early (code ${code})`)));
  });
}
const each = <T>(count: number, make: (i: number) => Promise<T>) => Promise.all(Array.from({ length: count }, (_, i) => make(i)));

const LEARNED_FILE = path("data/learned.json");
const readLearned = () => JSON.parse(readFileSync(LEARNED_FILE, "utf8")) as PersonLearned[];

// ---------- Learning ----------

function readKey(): string {
  const file = path(".env.local");
  const line = existsSync(file) ? readFileSync(file, "utf8").match(/^\s*GEMINI_API_KEY[ \t]*=[ \t]*(.*)$/m)?.[1] : "";
  const key = (line ?? "").trim().replace(/^["']|["']$/g, "");
  if (!key) throw new Error("There is no GEMINI_API_KEY in .env.local");
  return key;
}

async function learnWithAi(): Promise<Learned[]> {
  // The key is read only when a call is really needed.
  let send: ReturnType<typeof geminiSender> | undefined;
  const ai = new CarefulAi(path("data/ai"), (p, s) => (send ??= geminiSender(readKey()))(p, s), undefined, console.log);
  const results: Learned[] = [];
  for (const [i, person] of PEOPLE.entries()) {
    console.log(`\nAI with code: person ${person.name}`);
    results.push(await learn(person.settings, lastNight(i), ai.proposer(KEYS[i]!), createRng(i, "ai learning")));
  }
  return results;
}

// ---------- Final test ----------

async function finalTest(learned: PersonLearned[]) {
  const out: string[] = [];
  const print = (text = "") => {
    out.push(text);
    console.log(text);
  };

  const results = await each(PEOPLE.length, async (i) => {
    const person = PEOPLE[i]!.settings;
    const tough = await each(GUARDIANS.length, (target) => inOwnProcess("tough", i, target));
    const play = (guardian: Player<GuardianOption>, thief: Plan) => losses(person, thiefFrom(thief), guardian, FINAL_SEEDS);
    const against = Object.fromEntries(
      GUARDIANS.map((name) => [name, tough.map((thief) => play(guardianNamed(name, i, learned[i]!), thief))]),
    ) as Record<GuardianName, number[][]>;
    const order = guardianFrom(lastNight(i));
    const firstAttack = learned[i]!.ai.turns[0]!;
    return {
      tough,
      against,
      simple: Object.fromEntries(
        GUARDIANS.map((name) => [name, play(guardianNamed(name, i, learned[i]!), simpleThiefPlan(person))]),
      ) as Record<GuardianName, number[]>,
      // The thief the AI and code made in round 1, when they attacked last night's order.
      aiThiefVsLastNight: play(order, learned[i]!.ai.thieves[firstAttack.kept ? 1 : 0]!),
      codeRuns: learned[i]!.code.map((run) => NEUTRAL.map((n) => play(guardianFrom(run.guardian), tough[GUARDIANS.indexOf(n)]!))),
    };
  });
  type Result = (typeof results)[number];

  /** Average several lists fight by fight. They share seeds, so this keeps the margin honest. */
  const average = (lists: number[][]) => lists[0]!.map((_, s) => mean(lists.map((l) => l[s]!)));
  const overall = (pick: (r: Result) => number[]) => average(results.map(pick));
  const rows = (cells: ((r: Result) => number[])[], format = show) => [
    ...results.map((r, i) => [PEOPLE[i]!.name, ...cells.map((c) => format(c(r)))]),
    ["AVERAGE", ...cells.map((c) => format(overall(c)))],
  ];
  const heldOut = (name: GuardianName) => (r: Result) => average(r.against[name]);
  const own = (name: GuardianName) => (r: Result) => r.against[name][GUARDIANS.indexOf(name)]!;
  const difference = (a: (r: Result) => number[], b: (r: Result) => number[]) => (r: Result) => saved(a(r), b(r));

  print("LEARNING TEST: what happens when the thief is smart and keeps changing?");
  print("Loss is the percent of the digital life lost. Lower is better for the owner.");
  print(`${FINAL_SEEDS.length} new fights per person, repeated against each of ${GUARDIANS.length} held-out thieves.`);
  print("Each held-out thief was built by code to hurt one of the five guardians. None was used in learning.");
  print("± is the 95% margin of error. ASSUMPTION: 50% of phones are snatched unlocked.");

  print("\n1. MAIN RESULT: average loss against all held-out thieves\n");
  print(formatTable(["Person", ...GUARDIANS.map((g) => TITLES[g])], rows(GUARDIANS.map(heldOut))));

  print("\n2. HARDEST CASE: each guardian against the held-out thief built against it\n");
  print(formatTable(["Person", ...GUARDIANS.map((g) => TITLES[g])], rows(GUARDIANS.map(own))));

  print("\n3. EASY CASE: against the old simple thief\n");
  print(formatTable(["Person", ...GUARDIANS.map((g) => TITLES[g])], rows(GUARDIANS.map((g) => (r) => r.simple[g]))));

  const simple = (r: Result) => r.simple.lastNight;
  print("\n4. QUESTION A: extra loss for last night's order when the thief is smart, compared with the simple thief\n");
  print(
    formatTable(
      ["Person", "Held-out thief built against it", "First AI + code thief", "All held-out thieves"],
      rows([difference(own("lastNight"), simple), difference((r) => r.aiThiefVsLastNight, simple), difference(heldOut("lastNight"), simple)], showSaved),
    ),
  );

  print("\n5. QUESTIONS B AND C: points saved by AI with code (minus means AI is worse), all held-out thieves\n");
  print(
    formatTable(
      ["Person", "vs checklist", "vs last night's order", "vs code-only"],
      rows((["checklist", "lastNight", "code"] as const).map((g) => difference(heldOut(g), heldOut("ai"))), showSaved),
    ),
  );

  const aiNeutral = overall((r) => average(NEUTRAL.map((n) => r.against.ai[GUARDIANS.indexOf(n)]!)));
  const codeNeutral = Array.from({ length: CODE_RUNS }, (_, run) => overall((r) => average(r.codeRuns[run]!)));
  print("\n6. LEARNING LUCK: the same code-only learning, run 5 times with different luck");
  print("   (only the 3 held-out thieves that were not built against a learned guardian)\n");
  print(
    formatTable(
      ["Guardian", "Average loss"],
      [...codeNeutral.map((l, i) => [`Code-only run ${i + 1}${i ? "" : " (main)"}`, show(l)]), ["AI with code (1 run)", show(aiNeutral)]],
    ),
  );

  const turns = learned.flatMap((p) => p.ai.turns);
  const codeTurns = learned.flatMap((p) => p.code[0]!.turns);
  const count = (list: typeof turns, side: string) => {
    const mine = list.filter((t) => t.side === side);
    const kept = mine.filter((t) => t.kept);
    return [mine.length, kept.length, kept.filter((t) => t.source === "new plan").length].map(String);
  };
  const answered = turns.filter((t) => !t.skipped);
  const proposals = answered.flatMap((t) => t.proposals);
  print("\n7. WHAT HAPPENED DURING LEARNING\n");
  print(
    formatTable(
      ["", "Turns", "Kept a plan", "Kept one that began as a new plan"],
      [
        ["AI with code, thief", ...count(turns, "thief")],
        ["AI with code, guardian", ...count(turns, "guardian")],
        ["Code-only, thief", ...count(codeTurns, "thief")],
        ["Code-only, guardian", ...count(codeTurns, "guardian")],
      ],
    ),
  );
  const tests = (list: typeof turns) => list.reduce((sum, t) => sum + t.tests, 0);
  print(`\nPlan tests used: AI with code ${tests(turns)}, code-only ${tests(codeTurns)}.`);
  print(`AI turns with a real AI reply: ${answered.length} of ${turns.length}. In the others no AI call was left, so code plans were used.`);
  print(`AI plans rejected as invalid: ${proposals.filter((p) => p.problem).length} of ${proposals.length}.`);

  const a = overall(difference(own("lastNight"), simple));
  const b = overall(difference(heldOut("checklist"), heldOut("ai")));
  const c = overall(difference(heldOut("code"), heldOut("ai")));
  const low = (v: number[]) => mean(v) - margin(v);
  const high = (v: number[]) => mean(v) + margin(v);
  print("\n8. ANSWERS (rules were fixed before the AI was run)\n");
  print(`A. Does a smart thief hurt last night's order? ${low(a) > 0 ? "YES" : "NO"}: ${showSaved(a)} points more loss.`);
  print(`B. Does AI with code beat the checklist by at least ${GOAL_POINTS} points? ${low(b) >= GOAL_POINTS ? "YES" : high(b) < GOAL_POINTS ? "NO" : "NOT CLEAR"}: ${showSaved(b)} points.`);
  const verdict = low(c) > 0 && mean(c) >= MATCH_POINTS ? "It BEATS it" : mean(c) > -MATCH_POINTS ? "It MATCHES it" : "NO";
  print(`C. Does AI with code match or beat code-only? ${verdict}: ${showSaved(c)} points. (Closer than ${MATCH_POINTS} point counts as a match.)`);
  print("\nMargins cover luck in the fights only. They do not cover wrong assumptions or luck in learning.");

  writeFileSync(path("data/results.txt"), out.join("\n") + "\n");
  writeFileSync(path("data/held-out-thieves.json"), JSON.stringify(results.map((r) => r.tough)) + "\n");
}

// ---------- Start ----------

async function main() {
  mkdirSync(path("data"), { recursive: true });
  const start = performance.now();
  const seconds = () => `${((performance.now() - start) / 1000).toFixed(0)} seconds`;

  const codeOnly = () => each(PEOPLE.length, (i) => each(CODE_RUNS, (run) => inOwnProcess("code", i, run)));
  if (process.argv[2] === "code") {
    for (const [i, runs] of (await codeOnly()).entries()) {
      console.log(PEOPLE[i]!.name);
      for (const t of runs[0]!.turns) {
        console.log(`  round ${t.round} ${t.side.padEnd(8)} ${t.checkBefore.toFixed(1)} -> ${t.checkAfter.toFixed(1)} ${t.kept ? "kept" : "not kept"} (${t.source})`);
      }
    }
    console.log(`Finished in ${seconds()}.`);
    return;
  }

  console.log(`At most ${LIMITS.totalCalls} AI calls in total, with at least ${LIMITS.waitMs / 1000} seconds between them.`);
  let ai: Learned[];
  try {
    ai = await learnWithAi();
  } catch (error) {
    if (!(error instanceof LimitReached)) throw error;
    console.log(`\nSTOPPED: ${error.message}`);
    console.log("All replies so far are saved. Run the same command later to continue from here.");
    process.exitCode = 2;
    return;
  }
  console.log(`\nAI learning finished after ${seconds()}. Now code-only learning (${CODE_RUNS} runs, ${LEARNING.rounds} rounds each).`);
  const code = await codeOnly();
  const learned = ai.map((result, i): PersonLearned => ({ ai: result, code: code[i]! }));
  writeFileSync(LEARNED_FILE, JSON.stringify(learned) + "\n");
  console.log(`Learning finished after ${seconds()}. Now building held-out thieves and running the final test.\n`);
  await finalTest(learned);
  console.log(`Finished in ${seconds()}.`);
}

if (process.send) {
  const [job, a, b] = process.argv.slice(2);
  const result = await jobs[job as keyof Jobs](Number(a), Number(b));
  process.send(result, () => process.disconnect());
} else {
  await main();
}
