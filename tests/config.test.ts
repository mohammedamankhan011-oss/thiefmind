import { expect, test } from "vitest";
import { CONFIG, type Sourced } from "../src/config.js";

function collect(node: object, path = ""): [string, Sourced][] {
  if ("source" in node) return [[path, node as Sourced]];
  return Object.entries(node).flatMap(([key, child]) => {
    if (typeof child !== "object" || child === null) throw new Error(`${path}/${key} has no source label`);
    return collect(child, `${path}/${key}`);
  });
}
const values = collect(CONFIG);

test("every number is labelled, and official ones have a link", () => {
  expect(values.length).toBeGreaterThan(50);
  for (const [path, v] of values) {
    expect(v.note, path).not.toBe("");
    if (v.source === "official source") expect(v.url, path).toMatch(/^https:\/\//);
    else expect(v.source, path).toBe("assumption");
  }
});

test("chances are from 0 to 1 and moves take whole minutes", () => {
  for (const [path, v] of values) {
    if (/chance|factor|share/i.test(path)) {
      expect(v.value, path).toBeGreaterThanOrEqual(0);
      expect(v.value, path).toBeLessThanOrEqual(1);
    }
    if (/minutes$/i.test(path)) {
      expect(Number.isInteger(v.value), path).toBe(true);
      expect(v.value, path).toBeGreaterThan(0);
    }
  }
});

test("importance weights add up to 100", () => {
  expect(Object.values(CONFIG.importance).reduce((sum, w) => sum + w.value, 0)).toBe(100);
});
