import { describe, expect, test } from "vitest";
import { CONFIG, PROFILES } from "../src/config.js";
import { calculateLoss, runFight } from "../src/fight.js";
import { CHECKLIST, checklistGuardian, randomGuardian } from "../src/players.js";
import { runMany } from "../src/report.js";
import { ITEM_IDS, type GuardianOption } from "../src/types.js";
import { life, risky } from "./helpers.js";

const seeds = Array.from({ length: 100 }, (_, i) => i + 1);

describe("loss score", () => {
  test("nothing taken is 0 and everything taken is 100", () => {
    expect(calculateLoss(life(), new Set())).toBe(0);
    const all = Object.fromEntries(ITEM_IDS.map((id) => [id, "taken"])) as ReturnType<typeof life>;
    expect(calculateLoss(all, new Set(ITEM_IDS))).toBe(100);
  });

  test("important items count more, and a won-back item counts half", () => {
    expect(calculateLoss(life({ bank: "taken" }), new Set(["bank"]))).toBe(20);
    expect(calculateLoss(life({ social: "taken" }), new Set(["social"]))).toBe(7);
    expect(calculateLoss(life({ bank: "locked" }), new Set(["bank"]))).toBe(10);
  });
});

describe("fight rules", () => {
  test("the same seed repeats a fight exactly, and different seeds differ", () => {
    for (const guardian of [randomGuardian, checklistGuardian]) {
      const play = (seed: number) => runFight({ seed, settings: risky(), guardian });
      expect(play(42)).toEqual(play(42));
      expect(new Set(seeds.map((s) => JSON.stringify(play(s).events))).size).toBeGreaterThan(90);
    }
  });

  test("both guardians get the same owner delay for the same seed", () => {
    for (const seed of seeds) {
      const a = runFight({ seed, settings: risky(), guardian: randomGuardian });
      const b = runFight({ seed, settings: risky(), guardian: checklistGuardian });
      expect(a.ownerReadyMinute).toBe(b.ownerReadyMinute);
    }
  });

  test("the owner notices within the allowed delay and never acts before having a device", () => {
    for (const seed of seeds) {
      const r = runFight({ seed, settings: risky(), guardian: checklistGuardian });
      expect(r.noticeMinute).toBeGreaterThanOrEqual(CONFIG.owner.noticeMinMinutes.value);
      expect(r.noticeMinute).toBeLessThanOrEqual(CONFIG.owner.noticeMaxMinutes.value);
      const firstMove = r.events.find((e) => e.who === "Owner" && e.text.includes("... ("));
      expect(firstMove!.minute).toBeGreaterThanOrEqual(r.ownerReadyMinute);
    }
  });

  test("events are in time order and stay within 60 minutes", () => {
    for (const seed of seeds) {
      const minutes = runFight({ seed, settings: risky(), guardian: randomGuardian }).events.map((e) => e.minute);
      expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
      expect(minutes.at(-1)).toBe(60);
    }
  });

  test("an unlocked phone starts taken, and a locked phone does not", () => {
    const start = (snatchedUnlocked: boolean) => {
      let first: string[] = [];
      runFight({
        seed: 1,
        settings: risky({ snatchedUnlocked }),
        guardian: checklistGuardian,
        thief: {
          name: "spy",
          choose(options) {
            if (!first.length) first = options.map((o) => o.linkId);
            return options[0]!;
          },
        },
      });
      return first;
    };
    expect(start(true)).toContain("phone>bank");
    expect(start(false)).not.toContain("phone>bank");
  });

  test("theft protection sometimes locks the phone during the snatch", () => {
    const locked = seeds.filter((seed) =>
      runFight({ seed, settings: risky({ theftProtectionOn: true }), guardian: checklistGuardian }).events.some((e) =>
        e.text.startsWith("Theft protection"),
      ),
    ).length;
    expect(locked).toBeGreaterThan(0);
    expect(locked).toBeLessThan(100);
  });
});

describe("guardians", () => {
  const option = (target: GuardianOption["target"], attempts = 0): GuardianOption => ({
    target, attempts, description: "", minutes: 1,
  });

  test("the checklist covers every item once", () => {
    expect([...CHECKLIST].sort()).toEqual([...ITEM_IDS].sort());
  });

  test("the checklist follows its order, and retries failures last", () => {
    const pick = (options: GuardianOption[]) => checklistGuardian.choose(options, () => 0).target;
    expect(pick([option("chats"), option("sim"), option("phone")])).toBe("phone");
    expect(pick([option("phone", 1), option("chats"), option("sim")])).toBe("sim");
  });

  test("the random guardian can choose any option", () => {
    const options = ITEM_IDS.map((id) => option(id));
    const picks = options.map((_, i) => randomGuardian.choose(options, () => i / options.length).target);
    expect(picks).toEqual([...ITEM_IDS]);
  });
});

test("100 fights give a sensible summary, and safer settings lose less", () => {
  const riskyRun = runMany(PROFILES.risky, checklistGuardian);
  const saferRun = runMany(PROFILES.safer, checklistGuardian);
  expect(riskyRun.fights).toBe(100);
  expect(riskyRun.bestLoss).toBeLessThanOrEqual(riskyRun.averageLoss);
  expect(riskyRun.worstLoss).toBeGreaterThanOrEqual(riskyRun.averageLoss);
  expect(saferRun.averageLoss).toBeLessThan(riskyRun.averageLoss);
});
