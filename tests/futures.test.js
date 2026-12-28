import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import * as built from "../public/sim/futures.js";
import { PROFILES } from "../src/config.ts";
import { runFight } from "../src/fight.ts";
import * as src from "../src/futures.ts";
import { PEOPLE } from "../src/people.ts";
import { checklistGuardian, randomGuardian } from "../src/players.ts";
import { ITEM_IDS } from "../src/types.ts";

const { DOORS, DOOR_IDS, THEFTS, futureSettings, itemOrder, runPair, summarize, tellStory } = src;
const seeds = (n) => Array.from({ length: n }, (_, i) => i + 1);
const root = fileURLToPath(new URL("../", import.meta.url));

describe("the simulation did not change", () => {
  test("2,400 old fights give exactly the same results as before Two Futures", () => {
    const hash = createHash("sha256");
    const all = [PROFILES.risky, PROFILES.safer, ...PEOPLE.flatMap((p) => [true, false].map((snatchedUnlocked) => ({ ...p.settings, snatchedUnlocked })))];
    for (const settings of all) for (const guardian of [checklistGuardian, randomGuardian]) for (const seed of seeds(100)) hash.update(JSON.stringify(runFight({ seed, settings, guardian })));
    // Made from the code at the tag "before-two-futures".
    expect(hash.digest("hex")).toBe("4e0c7a83a9e640f02de982da3753b427b8cddec7d3622644cb1b3755c317034a");
  });
  test("watching a fight changes nothing", () => {
    const fight = { seed: 3, settings: PROFILES.risky, guardian: checklistGuardian };
    expect(runFight({ ...fight, watch() {} })).toEqual(runFight(fight));
  });
  test("if nobody acts, the owner does nothing at all", () => {
    for (const seed of seeds(50)) {
      const r = runFight({ seed, settings: PROFILES.risky, guardian: null });
      expect(r.events.filter((e) => e.who === "Owner")).toEqual([]);
      expect(Object.values(r.statuses)).not.toContain("locked");
    }
  });
});

describe("the files for the browser", () => {
  const clean = (text) => text.replaceAll("\r\n", "\n");
  test("are up to date. If this fails, run: npm run sim", () => {
    const out = mkdtempSync(join(tmpdir(), "thiefmind-sim-"));
    try {
      execFileSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", join(root, "tsconfig.sim.json"), "--outDir", out]);
      const files = readdirSync(out).sort();
      expect(readdirSync(join(root, "public/sim")).sort()).toEqual(files);
      for (const file of files) expect(clean(readFileSync(join(root, "public/sim", file), "utf8")), file).toBe(clean(readFileSync(join(out, file), "utf8")));
    } finally {
      rmSync(out, { recursive: true });
    }
  }, 60_000);
  test("give the same results as src", () => {
    for (const open of [true, false]) for (const ready of [true, false]) for (const seed of seeds(40)) {
      const settings = futureSettings(open, ready);
      expect(built.futureSettings(open, ready)).toEqual(settings);
      expect(built.runPair(seed, settings, DOOR_IDS)).toEqual(runPair(seed, settings, DOOR_IDS));
      expect(built.tellStory(seed, settings, DOOR_IDS)).toEqual(tellStory(seed, settings, DOOR_IDS));
    }
  });
});

describe("doors and settings", () => {
  test("the five doors hold all nine items, once each", () => {
    expect(Object.values(DOORS).flat().sort()).toEqual([...ITEM_IDS].sort());
    expect([DOOR_IDS, DOORS.apps.length]).toEqual([["phone", "sim", "bank", "email", "apps"], 5]);
  });
  test("the plan follows the person's order, and adds what is missing", () => {
    expect(itemOrder(["email", "bank"]).slice(0, 4)).toEqual(["mainEmail", "bank", "phone", "sim"]);
    expect(itemOrder(["email", "bank"]).length).toBe(9);
    const first = (doors) => runFight({ seed: 1, settings: PROFILES.risky, guardian: src.planOf(doors) }).events.find((e) => e.who === "Owner" && e.text.includes("... ("))?.text;
    expect(first(["bank"])).toContain("bank");
    expect(first(["email"])).toContain("email");
  });
  test("ready first uses the safer profile, but the person says if the phone was open", () => {
    for (const open of [true, false]) {
      expect(futureSettings(open, true)).toEqual({ ...PROFILES.safer, snatchedUnlocked: open });
      expect(futureSettings(open, false)).toEqual({ ...PROFILES.risky, snatchedUnlocked: open });
    }
  });
});

describe("the two stories", () => {
  const cases = [true, false].flatMap((open) => [true, false].map((ready) => futureSettings(open, ready)));
  test("the same seed always gives the same story", () => {
    for (const settings of cases) for (const seed of seeds(20)) expect(tellStory(seed, settings, DOOR_IDS)).toEqual(tellStory(seed, settings, DOOR_IDS));
  });
  test("both sides are the same theft until the owner starts to act", () => {
    for (const settings of cases) for (const seed of seeds(60)) {
      const nobody = tellStory(seed, settings, null), plan = tellStory(seed, settings, DOOR_IDS);
      expect(nobody.startMinute).toBeNull();
      expect(plan.minutes.slice(0, plan.startMinute + 1)).toEqual(nobody.minutes.slice(0, plan.startMinute + 1));
    }
  });
  test("the story ends exactly like the fight in the engine", () => {
    for (const settings of cases) for (const seed of seeds(60)) for (const doors of [null, DOOR_IDS]) {
      const story = tellStory(seed, settings, doors), fight = runFight({ seed, settings, guardian: doors && src.planOf(doors) });
      expect([story.loss, story.minutes.length, story.news.length]).toEqual([fight.lossPercent, 61, 61]);
      for (const door of DOOR_IDS) {
        const ids = DOORS[door], end = story.minutes[60][door], count = (status) => ids.filter((id) => fight.statuses[id] === status).length;
        expect([end.taken, end.danger, end.safe, end.total]).toEqual([count("taken"), count("exposed"), count("locked"), ids.length]);
        expect(end.wonBack).toBe(ids.filter((id) => fight.statuses[id] === "locked" && fight.everTaken.includes(id)).length);
      }
    }
  });
});

describe("the averages and the example", () => {
  test("the averages match the engine", () => {
    const settings = futureSettings(true, false), pairs = seeds(THEFTS).map((seed) => runPair(seed, settings, DOOR_IDS)), sum = summarize(pairs);
    const mean = (guardian) => seeds(500).reduce((total, seed) => total + runFight({ seed, settings, guardian }).lossPercent, 0) / 500;
    expect(sum.thefts).toBe(500);
    expect(sum.nobody).toBeCloseTo(mean(null), 9);
    expect(sum.plan).toBeCloseTo(mean(src.planOf(DOOR_IDS)), 9);
    expect(sum.saved).toBeCloseTo(sum.nobody - sum.plan, 9);
    // The example is the closest to the average, not the best-looking one.
    const gap = (p) => Math.abs(p.nobody - p.plan - sum.saved);
    expect(gap(sum.example)).toBe(Math.min(...pairs.map(gap)));
    expect(sum.example.nobody - sum.example.plan).toBeLessThan(Math.max(...pairs.map((p) => p.nobody - p.plan)));
  });
  test("the lowest seed wins a tie, and a case where the plan did worse can be chosen", () => {
    const pair = (seed, nobody, plan) => ({ seed, nobody, plan });
    expect(summarize([pair(3, 50, 40), pair(1, 90, 80), pair(2, 60, 50)]).example.seed).toBe(1);
    expect(summarize([pair(1, 50, 90), pair(2, 50, 55), pair(3, 50, 20)])).toMatchObject({ example: { seed: 2 }, worse: 2 });
  });
});
