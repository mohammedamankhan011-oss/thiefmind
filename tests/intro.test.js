import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { wantsIntro } from "../public/intro.js";

const tab = ({ hidden = false, reduced = false, blocked = false } = {}) => {
  const kept = new Map();
  vi.stubGlobal("sessionStorage", { getItem: (k) => { if (blocked) throw new Error("blocked"); return kept.get(k) ?? null; }, setItem: (k, v) => kept.set(k, v) });
  vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
  vi.stubGlobal("document", { hidden });
};
beforeEach(() => tab());
afterEach(() => vi.unstubAllGlobals());

test("the opening plays once in a tab", () => expect([wantsIntro(), wantsIntro()]).toEqual([true, false]));
test.each([["reduced motion", { reduced: true }], ["a hidden tab", { hidden: true }], ["no storage", { blocked: true }]])("it does not play with %s", (_, how) => {
  tab(how);
  expect(wantsIntro()).toBe(false);
});
