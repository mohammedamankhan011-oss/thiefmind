import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { PLEDGE, READY_MEANS, averageLine, doorLook, exampleLine, newsLine } from "../public/futures.js";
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

test("the README shows the real averages", () => {
  const readme = readFileSync(join(root, "README.md"), "utf8");
  for (const open of [true, false]) for (const ready of [false, true]) {
    const sum = summarize(seeds(THEFTS).map((seed) => runPair(seed, futureSettings(open, ready), DOOR_IDS)));
    expect(readme).toContain(`| ${open ? "Open" : "Locked"} | ${ready ? "Yes" : "No"} | ${sum.nobody.toFixed(1)} | ${sum.plan.toFixed(1)} |`);
  }
  expect(readme).toContain(PLEDGE);
});

describe("the words on the page", () => {
  const view = (more) => ({ taken: 0, danger: 0, safe: 0, wonBack: 0, total: 1, ...more });
  test("it always says that this is a simulation", () => {
    expect(PLEDGE).toBe("This is a simulation with guessed values. It is not a prediction.");
    expect(readFileSync(join(root, "public/futures.js"), "utf8")).toContain("<p><b>${PLEDGE}</b></p>");
  });
  test("every state has a word or a clear meaning, not only a colour", () => {
    expect(doorLook(view({ taken: 1 }))).toEqual(["taken", "Taken"]);
    expect(doorLook(view({ safe: 1 }))).toEqual(["safe", "Safe"]);
    expect(doorLook(view({ safe: 1, wonBack: 1 }))).toEqual(["back", "Won back"]);
    expect(doorLook(view({ total: 5, safe: 5, wonBack: 3 }))).toEqual(["back", "3 of 5 won back"]);
    expect(doorLook(view({ danger: 1 }))).toEqual(["danger", "In danger"]);
    expect(doorLook(view({ total: 5, taken: 2, safe: 3 }))).toEqual(["taken", "2 of 5 taken"]);
  });
  test("a plan that helps a little, not at all, or makes it worse is said as it is", () => {
    expect(averageLine({ nobody: 83.4, saved: 35 })).toBe("On average, your plan cut the loss by 35 points.");
    expect(averageLine({ nobody: 5, saved: 1.9 })).toBe("On average, your plan helped only a little: 1.9 points.");
    expect(averageLine({ nobody: 5, saved: 1.9 }, true)).toContain("Getting ready had already done most of the work.");
    expect(averageLine({ nobody: 50, saved: 0 })).toBe("On average, your plan did not help here.");
    expect(averageLine({ nobody: 50, saved: -4 })).toContain("worse by 4 points");
    expect(exampleLine({ nobody: 50, plan: 57.5 })).toContain("Your plan did worse, by 7.5 points.");
    expect(exampleLine({ nobody: 0, plan: 0 })).toContain("Both futures ended the same.");
  });
  test("the news uses door names only, for every theft shown", () => {
    for (const open of [true, false]) for (const seed of seeds(30)) for (const doors of [null, DOOR_IDS]) {
      const story = tellStory(seed, futureSettings(open, false), doors);
      story.news.forEach((n, i) => expect(newsLine(n, story.minutes[i])).toMatch(/^(No door has fallen yet|(Phone|SIM|Bank|Email): (taken|safe|won back)|Other: (\d of 5 taken|1 safe|1 won back))\.$/));
    }
  });
  test("the page uses no AI, sends nothing, and never loads how a thief does something onto the page", () => {
    const page = readFileSync(join(root, "public/futures.js"), "utf8");
    expect(page).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|\/api\/|\.events|description/);
  });
  test("the protections it names are the ones in the safer profile", () => {
    expect(PROFILES.safer).toEqual({ snatchedUnlocked: false, simPinOn: true, previewsHidden: true, theftProtectionOn: true, codesBy: "app", bankExtraLock: true });
    for (const word of ["SIM PIN", "hidden message text", "theft protection", "codes from an app", "extra bank lock"]) expect(READY_MEANS).toContain(word);
  });
});
