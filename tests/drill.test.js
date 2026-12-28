import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { ANSWERS, PLACES, QUESTIONS, cardHTML, doorOf, drillState, failedWords, gapFor, gaps, guessPlace, newDrill, nextQuestion, placeHTML, question } from "../public/drill.js";
import { MOVES, PROBLEMS, brokenRules, checkGuardian, checkState, codePlan, movesFor } from "../public/moves.js";
import { fresh, keep, newStory } from "../public/story.js";
import { createGuardianHandler } from "../web/guardian.js";

const KINDS = ["android", "iphone"], STEPS = ["signin", "proof", "number", "code"];
const drill = (kind, bad = []) => ({ ...newDrill(kind), a: Object.fromEntries(QUESTIONS.map((id) => [id, bad.includes(id) ? "no" : "yes"])) });
/** Every mix of weak answers that has at least one failed step. */
const mixes = KINDS.flatMap((kind) => Array.from({ length: 15 }, (_, n) => [kind, STEPS.filter((_, k) => (n + 1) & (1 << k))]));

describe("the questions", () => {
  test("come in order, and end", () => {
    const d = newDrill("android"), seen = [];
    for (let id; (id = nextQuestion(d)); d.a[id] = "yes") seen.push(id);
    expect(seen).toEqual(QUESTIONS);
    expect(gaps(d)).toEqual([]);
  });
  test.each(KINDS)("%s: each has three answers, a fix and a room that exists", (kind) => {
    for (const id of QUESTIONS) {
      expect(question(id, kind).a.map(([v]) => v)).toEqual(ANSWERS);
      const g = gapFor(id, kind);
      expect(g.stuck && g.fix && g.how).toBeTruthy();
      if (g.move) expect([MOVES[g.move].job, PROBLEMS[MOVES[g.move].job].includes(g.problem)]).toEqual([doorOf(id), true]);
    }
  });
  test("not sure counts as a gap", () => {
    const d = drill("iphone");
    d.a.imei = "unsure";
    expect(gaps(d).map((g) => g.id)).toEqual(["imei"]);
    expect(failedWords(d)).toEqual([]);
  });
});

describe("the rescue around the gaps", () => {
  test.each(mixes)("%s %j: the server accepts it, and a safe plan without the failed moves exists", (kind, bad) => {
    const { state } = drillState(drill(kind, bad)), plan = codePlan(state);
    expect(checkState(state)).toEqual(state);
    expect(state.tried).toHaveLength(bad.length);
    expect(plan).toHaveLength(5);
    expect(brokenRules(plan, state)).toEqual([]);
    for (const t of state.tried) {
      expect(plan).not.toContain(t.move);
      expect(movesFor(state, MOVES[t.move].job).length).toBeGreaterThan(0);
    }
  });
  test("the page accepts the server's own plan when there is no AI", async () => {
    const { state, note } = drillState(drill("android", ["signin", "number"]));
    const handler = createGuardianHandler({ getSend: () => async () => ({ status: 503, body: "" }), timeoutMs: 50 });
    const reply = await handler(new Request("http://localhost/api/guardian", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ state, note }) }));
    expect(reply.status).toBe(200);
    expect(checkGuardian(await reply.json(), state)).toMatchObject({ planBy: "code", problem: "other" });
  });
  test("a note is sent only for the bank's number, and only if it is the last gap", () => {
    expect(drillState(drill("android", ["number"])).note).toContain("bank");
    expect(drillState(drill("android", ["number", "code"])).note).toBe("");
  });
});

describe("the card and the countries", () => {
  test("the card has only empty lines, and warns about passwords", () => {
    const card = cardHTML(["Lock your phone"]);
    expect(card.match(/<dd><\/dd>/g)).toHaveLength(4);
    expect(card).toContain("Never write a password or a PIN");
  });
  test("every link is https and is in the README", () => {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    const links = [...Object.values(PLACES).flatMap(([, , ...l]) => l), ...KINDS.flatMap((k) => QUESTIONS.map((id) => gapFor(id, k).link).filter(Boolean))].map(([, url]) => url);
    for (const url of links) { expect(url.startsWith("https://")).toBe(true); if (!url.includes("immobilise")) expect(readme).toContain(url); }
  });
  test("the country is guessed from the language, and can be changed", () => {
    expect(["en-IN", "pt-BR", "en-GB", "fr-FR", "en", ""].map(guessPlace)).toEqual(["IN", "BR", "GB", "", "", ""]);
    expect(placeHTML("BR", () => "")).toContain('value="BR" selected');
    expect(placeHTML("", () => "")).toContain("Another country");
  });
});

test("a new story keeps the drill and the country", () => {
  const mine = { drill: drill("android", ["code"]), place: "US", prep: ["imei"], prepKind: "android" };
  expect(keep(newStory({ ...fresh(), ...mine, story: "old", text: "new" }))).toEqual(mine);
});
