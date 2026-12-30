import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { changeUnder, closeOnBack, openWindow } from "../public/win.js";

/** A small browser: a list of steps, and two windows. */
let steps, at, windows;
const makeWindow = (id) => {
  const heard = [];
  return { id, open: false, dataset: {}, querySelector: () => null, addEventListener: (_, f) => heard.push(f),
    showModal() { this.open = true; }, close() { if (this.open) { this.open = false; heard.forEach((f) => f()); } } };
};
const move = (n) => { at += n; closeOnBack(); };
beforeEach(() => {
  steps = [{ state: null, url: "#tell" }]; at = 0; windows = [makeWindow("sheet"), makeWindow("help")];
  vi.stubGlobal("document", { getElementById: (id) => windows.find((d) => d.id === id), querySelectorAll: () => windows.filter((d) => d.open) });
  vi.stubGlobal("history", {
    get state() { return steps[at].state; }, back: () => move(-1),
    pushState: (state, _, url = steps[at].url) => { steps.splice(++at, Infinity, { state, url }); },
    replaceState: (state, _, url = steps[at].url) => { steps[at] = { state, url }; },
  });
});
afterEach(() => vi.unstubAllGlobals());

test("Back closes the window, and closing it takes its step away", () => {
  const help = windows[1];
  openWindow(help); expect([help.open, at]).toEqual([true, 1]);
  move(-1); expect([help.open, at]).toEqual([false, 0]);
  openWindow(help); help.close(); expect(at).toBe(0);
});
test("after Forward or a reload, Back still closes a window that is opened again", () => {
  const [sheet, help] = windows;
  openWindow(help); move(-1); move(1);
  openWindow(help); move(-1); expect([help.open, at]).toEqual([false, 0]);
  move(1); openWindow(sheet); move(-1); expect([sheet.open, at]).toEqual([false, 0]);
});
test("a page that changes under an open window keeps the window and its own step", () => {
  const help = windows[1];
  openWindow(help); history.back(); history.pushState(null, "", "#ask1"); openWindow(help);
  changeUnder(help, "#understood", () => {});
  expect(help.open).toBe(true);
  move(-1); expect([help.open, steps[at].url]).toEqual([false, "#understood"]);
});
