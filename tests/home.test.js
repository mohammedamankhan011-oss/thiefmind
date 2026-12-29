import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { beats, more } from "../public/home.js";
import { MOVES } from "../public/moves.js";
import { prepList } from "../public/story.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const readme = read("README.md"), words = readme.replace(/\s+/g, " ");
const html = more((name) => `<svg data-icon="${name}"></svg>`);
const plain = (h) => h.replace(/<(svg|small)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const part = (name) => html.match(new RegExp(`<section class="band ${name}">[\\s\\S]*?</section>`))[0];
/** The first number column of a README table row, without the bold marks. */
const row = (label) => {
  const line = readme.split("\n").find((l) => l.startsWith(`| ${label} |`));
  if (!line) throw new Error(`README has no row "${label}"`);
  return line.split("|").slice(2, -1).map((c) => c.replaceAll("*", "").trim());
};

describe("numbers on the home page", () => {
  it("shows the final test results from the README", () => {
    const table = Object.fromEntries([...part("proof").matchAll(/<th scope="row">(.*?)<\/th><td>(.*?)<\/td>/g)].map((m) => [m[1], m[2]]));
    const [, ai, code] = words.match(/Average loss was ([\d.]+) with AI and ([\d.]+) with code only/);
    expect(table).toEqual({
      "The AI\u2019s first plan was safe": row("First AI plan was safe")[0],
      "A bad plan reached the person": row("Plan shown to the person broke a safety rule")[0],
      "AI understood what went wrong": row("Understood what went wrong, with AI")[0],
      "Simple code understood the same words": row("Understood what went wrong, simple code only")[0],
      "AI read the first message fully right": row("First message read fully right")[0],
      "Average loss in our simulation, plans with AI and by code alone": `${ai} and ${code}`,
    });
  });

  it("says why it uses AI, and the results agree", () => {
    const text = plain(part("proof")), [ai, all] = row("Understood what went wrong, with AI")[0].split(" of ").map(Number), code = Number(row("Understood what went wrong, simple code only")[0].split(" of ")[0]);
    expect(text).toContain("AI understood every message about what went wrong. Simple code missed more than a third of them.");
    expect(ai).toBe(all);
    expect((all - code) / all).toBeGreaterThan(1 / 3);
    const [, withAi, codeOnly] = words.match(/Average loss was ([\d.]+) with AI and ([\d.]+) with code only/).map(Number);
    expect(text).toContain("did about equally well in our simulation");
    expect(Math.abs(withAi - codeOnly)).toBeLessThan(.5);
  });

  it("has a picture for a shared link, on the site's own address", () => {
    const page = read("public/index.html");
    expect(page).toContain('<meta property="og:image" content="https://thiefmind.vercel.app/share.png">');
    const png = readFileSync(new URL("../public/share.png", import.meta.url));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(png.length).toBeLessThan(300_000);
  });

  it("shows the three averages of an open phone, rounded, with the same number of lit windows", () => {
    const open = (ready) => readme.split("\n").find((l) => l.startsWith(`| Open | ${ready} |`)).split("|").slice(3, 5).map(Number);
    const towers = [...part("ends").matchAll(/<li>([\s\S]*?)<b>(\d+) lost<\/b><span>(.*?)<\/span>/g)];
    expect(towers.map((t) => [Number(t[2]), t[3]])).toEqual([
      [Math.round(open("No")[0]), "Nobody acts"],
      [Math.round(open("No")[1]), "You follow the plan"],
      [Math.round(open("Yes")[1]), "You got ready first, then follow the plan"],
    ]);
    for (const t of towers) {
      expect(t[1].match(/<rect /g)).toHaveLength(100);
      expect(t[1].match(/class="lit"/g)).toHaveLength(Number(t[2]));
    }
    expect(words).toContain(`runs ${part("ends").match(/We ran (\d+) simulated thefts/)[1]} simulated thefts`);
  });

  it("tells one real run of the final test, word for word", () => {
    const run = JSON.parse(read("data/reliability-final.json")).plans.find((p) => p.name === "bank puts the caller on hold");
    const text = plain(part("run")), seconds = text.match(/It took ([\d.]+) seconds/)[1];
    const say = { bank_online: "block the cards online", email_password: "protect the email", apps_password: "protect other apps" };
    const list = (plan) => plan.map((m) => { expect(MOVES[m]).toBeTruthy(); return say[m]; }).join(", ");
    expect(text).toContain(`The owner writes ${run.note} `);
    expect(run.rejected).toHaveLength(1);
    expect(text).toContain(`First plan: ${list(run.rejected[0].plan)}.`);
    expect(text).toContain(`New plan: ${list(run.plan)}.`);
    expect([run.thiefBy, run.planBy, run.breaksRules]).toEqual(["ai", "ai", []]);
    expect(run.seconds.toFixed(1)).toBe(seconds);
    expect(words).toContain(`This took ${seconds} seconds. The home page shows this run.`);
  });

  it("has as many things to prepare as the README says", () => {
    expect(words).toContain("lists six things to do");
    for (const kind of ["android", "iphone"]) expect(prepList(kind)).toHaveLength(6);
  });

  it("tells the same facts about recovered phones as the README, with the same sources", () => {
    const text = plain(part("drill-band"));
    for (const n of ["1,000", "29%", "5.05 million", "1.03 million", "1 in 5"]) { expect(text).toContain(n); expect(words).toContain(n); }
    for (const [, url] of part("drill-band").matchAll(/href="(https:[^"]+)"/g)) expect(readme).toContain(url);
  });

  it("has no other number. A new one needs a check above", () => {
    const found = (plain(beats()) + " " + plain(html)).match(/\d+(\.\d+)?/g);
    // 100 = the scale of the loss. 3 = the questions a person can answer instead of using AI. 2 = "2 minutes ago" on the example phone, which is not a result.
    expect(found.sort()).toEqual(["2.9", "2", "500", "100", "83", "48", "24", "15", "16", "0", "16", "15", "15", "9", "15", "9", "10", "27.2", "27.1", "1", "000", "29", "2026", "5.05", "1.03", "1", "5", "3"].sort());
    expect(plain(html)).toContain("Last place: 2 minutes ago");
  });
});
