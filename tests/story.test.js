import { describe, expect, test } from "vitest";
import { PREP, WHY, failReason, fillIn, fresh, newStory, pick, prepDone, prepList, tick, why } from "../public/story.js";
import { createHandler } from "../web/understand.js";

const story = (more = {}) => ({ ...fresh(), text: "my samsung was taken", story: "my samsung was taken", ...more });
const READ = { phone: "android", lock: "open", time: "hour", done: ["sim"] };

describe("reading the message", () => {
  test("a corrected answer stays when the same message is read again", () => {
    const s = story();
    fillIn(s, READ);
    pick(s, "ask1", "iphone");
    fillIn(newStory(s), READ);
    expect([s.kind, s.lock, s.ago]).toEqual(["iphone", "open", "hour"]);
  });
  test("a step is only suggested, never marked as done", () => {
    const s = story();
    fillIn(s, READ);
    expect(s.ai.done).toEqual(["sim"]);
    expect(s.done).toEqual({});
  });
  test("only the unknown answers are asked, and an empty reading changes nothing", () => {
    const s = story();
    expect(fillIn(s, { phone: "unknown", lock: "unknown", time: "unknown", done: [] })).toBe(false);
    expect(s).toEqual(story());
    fillIn(s, { ...READ, lock: "unknown" });
    expect(s.qs).toEqual(["ask2"]);
  });
});

describe("a changed message", () => {
  const old = () => story({ kind: "android", picked: ["ask1"], done: { sim: "yes" }, tried: [{ move: "sim_call", problem: "no_answer" }], past: ["x"], family: ["bank"], prep: ["imei"], prepKind: "iphone", practice: true, at: 5 });
  test("starts a new story, but keeps the start time, practice and the Get ready ticks", () => {
    expect(newStory({ ...old(), text: "new words" })).toEqual({ ...fresh(), text: "new words", story: "new words", practice: true, at: 5, prep: ["imei"], prepKind: "iphone" });
  });
  test("the same message keeps everything", () => expect(newStory(old())).toEqual(old()));
});

describe("changing the phone type", () => {
  const s = () => story({ kind: "android", done: { phone: "yes", sim: "no" }, via: { phone: "lock_wait" }, ai: { said: { phone: "yes", sim: "yes" } }, tried: [{ move: "lock_number", problem: "offline" }, { move: "sim_call", problem: "no_answer" }] });
  test("clears only the phone lock and its failures", () => {
    const now = s();
    pick(now, "ask1", "iphone");
    expect(now.tried).toEqual([{ move: "sim_call", problem: "no_answer" }]);
    expect([now.done, now.via, now.ai.said]).toEqual([{ sim: "no" }, {}, { sim: "yes" }]);
  });
  test("choosing the same type again clears nothing", () => {
    const now = s();
    pick(now, "ask1", "android");
    expect(now).toEqual({ ...s(), picked: ["ask1"] });
  });
});

describe("Get ready", () => {
  test("the Android and iPhone locks have separate ticks", () => {
    const s = story();
    for (const id of ["imei", PREP.android[0][0]]) tick(s, id);
    expect([prepDone(s, "android", "phone"), prepDone(s, "iphone", "phone")]).toEqual([true, false]);
    tick(s, "imei");
    expect(prepDone(s, "android", "phone")).toBe(false);
  });
  test.each(["android", "iphone"])("%s has six different parts that cover every door", (kind) => {
    expect(new Set(prepList(kind).map((p) => p[0])).size).toBe(6);
    expect(new Set(prepList(kind).map((p) => p[1])).size).toBe(5);
  });
});

describe("why the AI was not used", () => {
  test.each([
    ["offline", { online: false }],
    ["unreachable", { online: true }],
    ["slow", { online: true, timedOut: true }],
    ["many", { online: true, status: 429, error: "too_many" }],
    ["busy", { online: true, status: 503, error: "no_ai" }],
    ["off", { online: true, status: 503, error: "ai_off" }],
    ["broken", { online: true, status: 200 }],
    ["broken", { online: true, status: 500 }],
  ])("%s: %o", (reason, failure) => {
    expect(failReason(failure)).toBe(reason);
    expect(WHY[reason]).toBeTruthy();
  });
  test("the server says when there is no key", async () => {
    const ask = (getSend) => createHandler({ getSend })(new Request("http://localhost/api/understand", { method: "POST", headers: { "content-type": "application/json" }, body: '{"text":"hi"}' })).then((r) => r.json());
    expect(await ask(() => null)).toEqual({ error: "ai_off" });
    expect(await ask(() => async () => ({ status: 403, body: "" }))).toEqual({ error: "no_ai" });
  });
  test("an old saved reason still gives a sentence", () => expect(why(true)).toBe(WHY.busy));
});
