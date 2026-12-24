/**
 * A plan is plain JSON: ordered moves with simple conditions.
 * Plans can only name moves that already exist. They cannot create moves or change rules.
 */
import { LINKS } from "./graph.js";
import { ITEM_IDS, type GuardianOption, type ItemId, type Player, type ThiefOption, type View } from "./types.js";

export type Side = "thief" | "guardian";

/** Every condition that is present must be true. */
export interface Conditions {
  minuteAtLeast?: number;
  minuteBelow?: number;
  phoneWasUnlocked?: boolean;
  /** Guardian: all of these are secured. Thief: all of these are controlled now. */
  has?: ItemId[];
  /** None of these are secured (guardian) or controlled (thief). */
  hasNot?: ItemId[];
  /** All of these own moves have failed at least once. */
  failed?: string[];
}
export interface PlanMove {
  move: string;
  if?: Conditions;
}
export interface Plan {
  /** now = repeat a failed move at once. later = first use the moves tried least often. */
  retry: "now" | "later";
  moves: PlanMove[];
}

export const MAX_MOVES = 40;
export const MOVE_IDS: Record<Side, readonly string[]> = {
  thief: LINKS.map((l) => l.id),
  guardian: ITEM_IDS,
};

/** Returns a clean copy of the plan, or throws an error that says what is wrong. */
export function validatePlan(input: unknown, side: Side): Plan {
  const object = (value: unknown, allowed: string[], where: string): Record<string, unknown> => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`${where} must be an object`);
    const extra = Object.keys(value).find((key) => !allowed.includes(key));
    if (extra) throw new Error(`${where} has an unknown field "${extra}"`);
    return value as Record<string, unknown>;
  };
  const list = (value: unknown, allowed: readonly string[], where: string): string[] => {
    if (!Array.isArray(value)) throw new Error(`${where} must be a list`);
    const bad = value.find((v) => !allowed.includes(v));
    if (bad !== undefined) throw new Error(`${where} has an unknown name ${JSON.stringify(bad)}`);
    return [...new Set(value as string[])];
  };

  const plan = object(input, ["retry", "moves"], "plan");
  if (plan.retry !== "now" && plan.retry !== "later") throw new Error('retry must be "now" or "later"');
  if (!Array.isArray(plan.moves) || plan.moves.length < 1 || plan.moves.length > MAX_MOVES) {
    throw new Error(`moves must be a list of 1 to ${MAX_MOVES}`);
  }
  const moves = plan.moves.map((raw, i): PlanMove => {
    const entry = object(raw, ["move", "if"], `move ${i}`);
    const [move] = list([entry.move], MOVE_IDS[side], `move ${i}`);
    if (entry.if === undefined) return { move: move! };

    const given = object(
      entry.if,
      ["minuteAtLeast", "minuteBelow", "phoneWasUnlocked", "has", "hasNot", "failed"],
      `conditions of move ${i}`,
    );
    const conditions: Conditions = {};
    for (const key of ["minuteAtLeast", "minuteBelow"] as const) {
      const value = given[key];
      if (value === undefined) continue;
      if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 60) {
        throw new Error(`${key} of move ${i} must be a whole number from 0 to 60`);
      }
      conditions[key] = value as number;
    }
    if (given.phoneWasUnlocked !== undefined) {
      if (typeof given.phoneWasUnlocked !== "boolean") throw new Error(`phoneWasUnlocked of move ${i} must be true or false`);
      conditions.phoneWasUnlocked = given.phoneWasUnlocked;
    }
    for (const key of ["has", "hasNot", "failed"] as const) {
      if (given[key] === undefined) continue;
      const names = list(given[key], key === "failed" ? MOVE_IDS[side] : ITEM_IDS, `${key} of move ${i}`);
      if (names.length) conditions[key] = names as ItemId[];
    }
    return Object.keys(conditions).length ? { move: move!, if: conditions } : { move: move! };
  });
  return { retry: plan.retry, moves };
}

export function conditionsMet(c: Conditions | undefined, view: View): boolean {
  if (!c) return true;
  return (
    (c.minuteAtLeast === undefined || view.minute >= c.minuteAtLeast) &&
    (c.minuteBelow === undefined || view.minute < c.minuteBelow) &&
    (c.phoneWasUnlocked === undefined || view.phoneWasUnlocked === c.phoneWasUnlocked) &&
    (c.has?.every((id) => view.has.has(id)) ?? true) &&
    !c.hasNot?.some((id) => view.has.has(id)) &&
    (c.failed?.every((id) => view.failed.has(id)) ?? true)
  );
}

function planPlayer<Option>(plan: Plan, name: string, idOf: (option: Option) => string): Player<Option> {
  return {
    name,
    choose(options, _rng, view) {
      if (!view) throw new Error("A plan needs a view of the fight");
      const pick = (moves: PlanMove[]): Option | undefined => {
        let best: Option | undefined;
        let fewest = Infinity;
        for (const { move } of moves) {
          const option = options.find((o) => idOf(o) === move);
          if (!option) continue;
          if (plan.retry === "now") return option;
          const tries = view.tries.get(move) ?? 0;
          if (tries < fewest) [best, fewest] = [option, tries];
        }
        return best;
      };
      // If no condition fits, ignore the conditions. If the plan forgot a move, take the first option.
      return pick(plan.moves.filter((m) => conditionsMet(m.if, view))) ?? pick(plan.moves) ?? options[0]!;
    },
  };
}

export const guardianFrom = (plan: Plan, name = "guardian plan") =>
  planPlayer<GuardianOption>(plan, name, (o) => o.target);
export const thiefFrom = (plan: Plan, name = "thief plan") => planPlayer<ThiefOption>(plan, name, (o) => o.linkId);
