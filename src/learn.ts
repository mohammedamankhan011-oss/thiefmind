/**
 * The learning loop. The thief attacks the current best guardian, then the guardian answers.
 *
 * The AI version and the code-only version run exactly this code, with the same number of
 * plan tests. The ONLY difference is where the 3 new plans in each turn come from.
 */
import { runFight } from "./fight.js";
import { LINKS, thiefMoveCost } from "./graph.js";
import { CONFIG } from "./config.js";
import { isUnlocked, type Person } from "./people.js";
import { MAX_MOVES, MOVE_IDS, guardianFrom, thiefFrom, validatePlan, type Conditions, type Plan, type Side } from "./plan.js";
import { randomInt } from "./rng.js";
import { mean, seedsFrom } from "./stats.js";
import { ITEM_IDS, type GuardianOption, type ItemId, type Player, type Rng, type ThiefOption } from "./types.js";

export const LEARNING = {
  rounds: 5,
  /** New plans per turn, from the AI or from code. */
  proposals: 3,
  /** Small code improvements per turn: half start from the best new plan, half from the current plan. */
  improvements: 96,
  practiceFights: 400,
  /** Separate practice fights that decide whether a plan is kept. */
  checkFights: 2000,
};

// Every stage has its own seeds. Last night's test used 1, 2 and 3 million.
const PRACTICE_START = 10_000_000;
const CHECK_START = 20_000_000;

// ---------- Playing fights ----------

export function losses(person: Person, thief: Player<ThiefOption>, guardian: Player<GuardianOption>, seeds: number[]): number[] {
  return seeds.map(
    (seed) => runFight({ seed, settings: { ...person, snatchedUnlocked: isUnlocked(seed) }, guardian, thief }).lossPercent,
  );
}

/** What the thief gains on average. Higher is better for the thief. */
export const thiefScore = (person: Person, thief: Plan, guardian: Plan, seeds: number[]) =>
  mean(losses(person, thiefFrom(thief), guardianFrom(guardian), seeds));

/** Half the average over all strong thieves, half the worst one. Lower is better for the guardian. */
export function guardianScore(person: Person, guardian: Plan, thieves: Plan[], seeds: number[]): number {
  const each = thieves.map((thief) => thiefScore(person, thief, guardian, seeds));
  return (mean(each) + Math.max(...each)) / 2;
}

/** The simple thief always takes the move with the best score, so it can be written as a plan. */
export function simpleThiefPlan(person: Person): Plan {
  const score = (link: (typeof LINKS)[number]) => {
    const { minutes, chance } = thiefMoveCost(link, { ...person, snatchedUnlocked: true });
    return (CONFIG.importance[link.to].value * chance) / minutes;
  };
  return { retry: "now", moves: [...LINKS].sort((a, b) => score(b) - score(a)).map((l) => ({ move: l.id })) };
}

// ---------- Code changes to plans ----------

const pickOne = <T>(rng: Rng, items: readonly T[]): T => items[randomInt(rng, 0, items.length - 1)]!;

function randomCondition(rng: Rng, side: Side): Conditions {
  switch (randomInt(rng, 0, 5)) {
    case 0: return { minuteAtLeast: randomInt(rng, 3, 50) };
    case 1: return { minuteBelow: randomInt(rng, 5, 55) };
    case 2: return { phoneWasUnlocked: rng() < 0.5 };
    case 3: return { has: [pickOne(rng, ITEM_IDS)] };
    case 4: return { hasNot: [pickOne(rng, ITEM_IDS)] };
    default: return { failed: [pickOne(rng, MOVE_IDS[side])] };
  }
}

/** One small random change. The same for the thief, the guardian, the AI version and the code-only version. */
export function mutate(plan: Plan, side: Side, rng: Rng): Plan {
  const next = structuredClone(plan);
  const { moves } = next;
  const at = randomInt(rng, 0, moves.length - 1);
  const insert = (move: Plan["moves"][number], last = moves.length) => moves.splice(randomInt(rng, 0, last), 0, move);
  const roll = rng();
  if (roll < 0.4) {
    insert(moves.splice(at, 1)[0]!);
  } else if (roll < 0.6) {
    // An extra copy of a move that jumps ahead only in some situations.
    if (moves.length < MAX_MOVES) insert({ move: moves[at]!.move, if: randomCondition(rng, side) }, at);
  } else if (roll < 0.75) {
    moves[at]!.if = { ...moves[at]!.if, ...randomCondition(rng, side) };
  } else if (roll < 0.87) {
    const conditional = moves.filter((m) => m.if);
    if (conditional.length) delete pickOne(rng, conditional).if;
  } else if (roll < 0.95) {
    // Remove a move only if the plan still has another copy of it.
    const spare = moves.filter((m) => moves.some((o) => o !== m && o.move === m.move));
    if (spare.length) moves.splice(moves.indexOf(pickOne(rng, spare)), 1);
  } else {
    next.retry = next.retry === "now" ? "later" : "now";
  }
  return next;
}

function randomPlan(side: Side, rng: Rng): Plan {
  const left = [...MOVE_IDS[side]];
  const moves: Plan["moves"] = [];
  while (left.length) moves.push({ move: left.splice(randomInt(rng, 0, left.length - 1), 1)[0]! });
  return { retry: rng() < 0.5 ? "now" : "later", moves };
}

/** The code-only version of an AI proposal: a bold jump, not a small step. */
export function codeProposal(current: Plan, side: Side, index: number, rng: Rng): Plan {
  let plan = index === 0 ? randomPlan(side, rng) : current;
  for (let i = 0; i < 6; i++) plan = mutate(plan, side, rng);
  return plan;
}

// ---------- One turn ----------

export interface TurnRecord {
  round: number;
  side: Side;
  /** Practice score of each new plan before any code change, and what was wrong with rejected ones. */
  proposals: { score?: number; problem?: string }[];
  currentScore: number;
  tests: number;
  kept: boolean;
  /** Where the winning plan came from. */
  source: "new plan" | "current plan";
  /** Scores on the separate check fights. */
  checkBefore: number;
  checkAfter: number;
  lesson?: string;
  /** True if no AI call was left, so code plans were used in an AI turn. */
  skipped?: true;
}

/** Everything one side may use to think. It never contains the other side's plan or lessons. */
export interface Situation {
  side: Side;
  round: number;
  person: Person;
  current: Plan;
  currentScore: number;
  report: string;
  /** Only this side's own turns. */
  history: TurnRecord[];
}
export interface Proposal {
  plans: unknown[];
  lesson?: string;
  skipped?: true;
}
export type Proposer = (situation: Situation) => Promise<Proposal>;
export const noAi: Proposer = async () => ({ plans: [] });

export interface Learned {
  guardian: Plan;
  /** The simple thief first, then every strong thief that was found. */
  thieves: Plan[];
  turns: TurnRecord[];
}

export async function learn(person: Person, start: Plan, propose: Proposer, rng: Rng, size = LEARNING): Promise<Learned> {
  let guardian = start;
  const thieves = [simpleThiefPlan(person)];
  const turns: TurnRecord[] = [];

  for (let round = 1; round <= size.rounds; round++) {
    const practice = seedsFrom(PRACTICE_START + round * 100_000, size.practiceFights);
    const check = seedsFrom(CHECK_START + round * 100_000, size.checkFights);

    for (const side of ["thief", "guardian"] as const) {
      // For both sides "better" means a higher value here.
      const value = (plan: Plan, seeds: number[]) =>
        side === "thief" ? thiefScore(person, plan, guardian, seeds) : -guardianScore(person, plan, thieves, seeds);

      const current =
        side === "guardian"
          ? guardian
          : thieves.map((plan) => ({ plan, v: value(plan, practice) })).reduce((a, b) => (b.v > a.v ? b : a)).plan;
      const currentValue = value(current, practice);

      const reply = await propose({
        side, round, person, current,
        currentScore: Math.abs(currentValue),
        report: practiceReport(person, side, side === "thief" ? [current] : thieves, guardian, practice),
        history: turns.filter((t) => t.side === side),
      });

      let tests = 0;
      const test = (plan: Plan) => (tests++, { plan, v: value(plan, practice) });
      const proposals: TurnRecord["proposals"] = [];
      const fresh: { plan: Plan; v: number }[] = [];
      for (let i = 0; i < size.proposals; i++) {
        // Only the AI version has replies. A missing or invalid plan is replaced by a code plan.
        let plan: Plan | undefined;
        let problem: string | undefined;
        if (reply.plans[i] !== undefined) {
          try {
            plan = validatePlan(reply.plans[i], side);
          } catch (error) {
            problem = (error as Error).message;
          }
        }
        const tested = test(plan ?? codeProposal(current, side, i, rng));
        fresh.push(tested);
        proposals.push({ score: Math.abs(tested.v), ...(problem && { problem }) });
      }

      const improve = (from: { plan: Plan; v: number }, tries: number) => {
        let best = from;
        for (let i = 0; i < tries; i++) {
          const next = test(mutate(best.plan, side, rng));
          if (next.v > best.v) best = next;
        }
        return best;
      };
      const bestFresh = improve(fresh.reduce((a, b) => (b.v > a.v ? b : a)), size.improvements / 2);
      const bestCurrent = improve({ plan: current, v: currentValue }, size.improvements / 2);
      const source = bestFresh.v > bestCurrent.v ? "new plan" : "current plan";
      const winner = source === "new plan" ? bestFresh : bestCurrent;

      // The final word belongs to separate fights that were not used to choose the winner.
      const before =
        side === "thief" ? Math.max(...thieves.map((plan) => value(plan, check))) : value(guardian, check);
      const after = value(winner.plan, check);
      const kept = after > before;
      if (kept && side === "thief") thieves.push(winner.plan);
      if (kept && side === "guardian") guardian = winner.plan;
      turns.push({
        round, side, proposals, currentScore: Math.abs(currentValue), tests, kept, source,
        checkBefore: Math.abs(before), checkAfter: Math.abs(after),
        ...(reply.lesson && { lesson: reply.lesson }),
        ...(reply.skipped && { skipped: true as const }),
      });
    }
  }
  return { guardian, thieves, turns };
}

/** A short summary of practice fights. The other side's plan is never shown. */
function practiceReport(person: Person, side: Side, thieves: Plan[], guardian: Plan, seeds: number[]): string {
  return thieves
    .map((thief, t) => {
      const fights = seeds.map((seed) =>
        runFight({
          seed,
          settings: { ...person, snatchedUnlocked: isUnlocked(seed) },
          thief: thiefFrom(thief),
          guardian: guardianFrom(guardian),
        }),
      );
      const loss = (unlocked: boolean) => mean(fights.filter((f) => isUnlocked(f.seed) === unlocked).map((f) => f.lossPercent));
      const percent = (test: (f: (typeof fights)[number], id: ItemId) => boolean, id: ItemId) =>
        `${((100 * fights.filter((f) => test(f, id)).length) / fights.length).toFixed(0)}%`;
      const items = ITEM_IDS.map(
        (id) =>
          `  ${id}: thief got it in ${percent((f) => f.everTaken.includes(id), id)}, still had it at the end in ${percent((f) => f.statuses[id] === "taken", id)}`,
      );
      return [
        side === "guardian" ? `Against strong thief ${t + 1} of ${thieves.length}:` : "Your best plan against the current guardian:",
        `  average loss ${mean(fights.map((f) => f.lossPercent)).toFixed(1)} (phone was unlocked: ${loss(true).toFixed(1)}, locked: ${loss(false).toFixed(1)})`,
        ...items,
      ].join("\n");
    })
    .join("\n");
}

// ---------- Thieves for the final test ----------

/** A separate, longer search for the thief that hurts one guardian the most. Never used in learning. */
export function findToughThief(person: Person, guardian: Player<GuardianOption>, rng: Rng, seedStart: number, effort = 1): Plan {
  const score = (plan: Plan, fights: number) => mean(losses(person, thiefFrom(plan), guardian, seedsFrom(seedStart, fights)));
  const short = 200 * effort;
  const long = 1000 * effort;
  const starts = [simpleThiefPlan(person), ...Array.from({ length: 150 * effort }, () => randomPlan("thief", rng))]
    .map((plan) => ({ plan, v: score(plan, short) }))
    .sort((a, b) => b.v - a.v)
    .slice(0, 3)
    .map((s) => s.plan);
  // The simple thief always takes part, so the search can never end up weaker than it on these fights.
  const climbed = [simpleThiefPlan(person), ...starts].map((start) => {
    let best = { plan: start, v: score(start, long) };
    for (let i = 0; i < 200 * effort; i++) {
      const plan = mutate(best.plan, "thief", rng);
      const v = score(plan, long);
      if (v > best.v) best = { plan, v };
    }
    return best;
  });
  return climbed.reduce((a, b) => (b.v > a.v ? b : a)).plan;
}
