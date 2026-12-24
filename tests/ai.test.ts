import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { CarefulAi, LIMITS, LimitReached, buildPrompt, type Send } from "../src/ai.js";
import { simpleThiefPlan, type Situation } from "../src/learn.js";
import { PEOPLE } from "../src/people.js";

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "thiefmind-"))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const person = PEOPLE[0]!.settings;
const situation = (round = 1): Situation => ({
  side: "thief", round, person, current: simpleThiefPlan(person), currentScore: 30, report: "", history: [],
});
const answer = (text: string) => ({
  status: 200,
  body: JSON.stringify({ status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text }] }] }),
});
const good = answer(JSON.stringify({ lesson: "Be quick.", plans: [simpleThiefPlan(person)] }));

function setup(...replies: Awaited<ReturnType<Send>>[]) {
  const waits: number[] = [];
  let sent = 0;
  const ai = new CarefulAi(
    folder,
    async () => replies[Math.min(sent++, replies.length - 1)]!,
    async (ms) => void waits.push(ms),
  );
  return { ai, waits, sent: () => sent };
}

test("a saved reply is used again without a new call", async () => {
  const first = setup(good);
  const reply = await first.ai.proposer("A")(situation());
  expect(reply.lesson).toBe("Be quick.");
  const second = setup(good);
  expect(await second.ai.proposer("A")(situation())).toEqual(reply);
  expect([first.sent(), second.sent()]).toEqual([1, 0]);
});

test("it waits at least 15 seconds before every call", async () => {
  const { ai, waits } = setup(good);
  for (let round = 1; round <= 3; round++) await ai.proposer("A")(situation(round));
  expect(waits).toHaveLength(3);
  expect(Math.min(...waits)).toBeGreaterThanOrEqual(15_000);
});

test("a limit from Google stops at once, and the call is counted", async () => {
  const { ai, sent } = setup({ status: 429, body: "quota" });
  await expect(ai.proposer("A")(situation())).rejects.toThrow(LimitReached);
  expect(sent()).toBe(1);
  expect(ai.calls()).toHaveLength(1);
});

test("an unusable reply is saved and counted, then asked again", async () => {
  const { ai } = setup(answer("not json"), { status: 503, body: "" }, good);
  await ai.proposer("A")(situation());
  expect(ai.calls()).toHaveLength(3);
  expect(readdirSync(folder)).toHaveLength(4);
});

test("it can never pass 12 calls for one person or 60 in total", async () => {
  const { ai, sent } = setup(answer("not json"));
  const skipped = { plans: [], skipped: true };
  expect(await ai.proposer("A")(situation())).toEqual(skipped);
  expect(sent()).toBe(LIMITS.callsPerPerson);
  for (const key of ["B", "C", "D", "E", "F"]) expect(await ai.proposer(key)(situation())).toEqual(skipped);
  expect(sent()).toBe(60);
  expect(readFileSync(join(folder, "calls.log"), "utf8").trim().split("\n")).toHaveLength(60);
});

test("the thief is never told the owner's settings", () => {
  expect(buildPrompt(situation())).not.toContain("SETTINGS");
  expect(buildPrompt({ ...situation(), side: "guardian" })).toContain("SETTINGS");
});
