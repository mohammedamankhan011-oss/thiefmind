import { describe, expect, test } from "vitest";
import { runFight } from "../src/fight.js";
import { codeProposal, learn, mutate, noAi, simpleThiefPlan, type Situation } from "../src/learn.js";
import { PEOPLE, isUnlocked } from "../src/people.js";
import { conditionsMet, guardianFrom, thiefFrom, validatePlan, type Plan } from "../src/plan.js";
import { CHECKLIST, checklistGuardian } from "../src/players.js";
import { createRng } from "../src/rng.js";
import type { View } from "../src/types.js";
import { risky } from "./helpers.js";

const checklistPlan: Plan = { retry: "later", moves: CHECKLIST.map((move) => ({ move })) };
const seeds = Array.from({ length: 300 }, (_, i) => i + 1);
const view = (change: Partial<View> = {}): View => ({
  minute: 10, phoneWasUnlocked: true, has: new Set(), tries: new Map(), failed: new Set(), ...change,
});

describe("plans", () => {
  test("the checklist written as a plan plays exactly like the real checklist", () => {
    for (const seed of seeds) {
      const play = (guardian: typeof checklistGuardian) => runFight({ seed, settings: risky(), guardian });
      expect(play(guardianFrom(checklistPlan))).toEqual(play(checklistGuardian));
    }
  });

  test("the simple thief written as a plan plays exactly like the real one", () => {
    for (const { settings } of PEOPLE) {
      const thief = thiefFrom(simpleThiefPlan(settings));
      for (const seed of seeds) {
        const input = { seed, settings: { ...settings, snatchedUnlocked: isUnlocked(seed) }, guardian: checklistGuardian };
        expect(runFight({ ...input, thief })).toEqual(runFight(input));
      }
    }
  });

  test("plans cannot create moves, conditions or rules", () => {
    const bad = (plan: unknown) => expect(() => validatePlan(plan, "guardian")).toThrow();
    bad({ retry: "now", moves: [{ move: "callPolice" }] });
    bad({ retry: "now", moves: [{ move: "phone>bank" }] });
    bad({ retry: "now", moves: [{ move: "phone", chance: 1 }] });
    bad({ retry: "now", moves: [{ move: "phone", if: { thiefHas: ["bank"] } }] });
    bad({ retry: "now", moves: [{ move: "phone", if: { minuteAtLeast: 99 } }] });
    bad({ retry: "now", moves: [] });
    bad({ retry: "never", moves: [{ move: "phone" }] });
    bad(null);
    expect(validatePlan(checklistPlan, "guardian")).toEqual(checklistPlan);
  });

  test("every condition works, and all of them must be true", () => {
    expect(conditionsMet({ minuteAtLeast: 10, minuteBelow: 11 }, view())).toBe(true);
    expect(conditionsMet({ minuteBelow: 10 }, view())).toBe(false);
    expect(conditionsMet({ phoneWasUnlocked: false }, view())).toBe(false);
    expect(conditionsMet({ has: ["sim"] }, view())).toBe(false);
    expect(conditionsMet({ has: ["sim"], hasNot: ["bank"] }, view({ has: new Set(["sim"]) }))).toBe(true);
    expect(conditionsMet({ hasNot: ["sim"] }, view({ has: new Set(["sim"]) }))).toBe(false);
    expect(conditionsMet({ failed: ["phone"] }, view({ failed: new Set(["phone"]) }))).toBe(true);
    expect(conditionsMet({ failed: ["phone"], minuteBelow: 5 }, view({ failed: new Set(["phone"]) }))).toBe(false);
  });

  test("the guardian's view holds only the results of its own actions", () => {
    for (const seed of seeds.slice(0, 50)) {
      const started: string[] = [];
      const settings = risky({ snatchedUnlocked: isUnlocked(seed) });
      runFight({
        seed,
        settings,
        guardian: {
          name: "spy",
          choose(options, _rng, v) {
            expect(Object.keys(v!).sort()).toEqual(["failed", "has", "minute", "phoneWasUnlocked", "tries"]);
            expect(v!.phoneWasUnlocked).toBe(settings.snatchedUnlocked);
            for (const id of [...v!.has, ...v!.failed]) expect(started).toContain(id);
            started.push(options[0]!.target);
            return options[0]!;
          },
        },
      });
    }
  });

  test("code changes always give valid plans", () => {
    const rng = createRng(1, "test");
    for (const side of ["thief", "guardian"] as const) {
      let plan = codeProposal(side === "thief" ? simpleThiefPlan(risky()) : checklistPlan, side, 0, rng);
      for (let i = 0; i < 1000; i++) {
        plan = mutate(plan, side, rng);
        expect(validatePlan(plan, side)).toEqual(plan);
      }
    }
  });
});

describe("learning loop", () => {
  const size = { rounds: 2, proposals: 3, improvements: 6, practiceFights: 40, checkFights: 80 };
  const person = PEOPLE[0]!.settings;
  const run = (propose = noAi) => learn(person, checklistPlan, propose, createRng(1, "loop"), size);

  test("it is repeatable, and both versions test the same number of plans", async () => {
    const code = await run();
    expect(await run()).toEqual(code);
    const ai = await run(async () => ({ plans: [checklistPlan, { nonsense: true }], lesson: "hi" }));
    expect(ai.turns.map((t) => t.tests)).toEqual(code.turns.map((t) => t.tests));
  });

  test("a plan is kept only if it does better on separate fights, and no thief is forgotten", async () => {
    const { turns, thieves } = await run();
    for (const t of turns) {
      expect(t.kept).toBe(t.side === "thief" ? t.checkAfter > t.checkBefore : t.checkAfter < t.checkBefore);
    }
    expect(thieves).toHaveLength(1 + turns.filter((t) => t.side === "thief" && t.kept).length);
  });

  test("each side sees only its own memory", async () => {
    const seen: Situation[] = [];
    await run(async (s) => (seen.push(s), { plans: [], lesson: `secret of the ${s.side}` }));
    expect(seen).toHaveLength(4);
    for (const s of seen) {
      const other = s.side === "thief" ? "guardian" : "thief";
      expect(JSON.stringify(s)).not.toContain(`secret of the ${other}`);
      expect(s.history).toHaveLength(s.round - 1);
    }
  });
});
