import { PROFILES } from "./config.js";
import { runFight } from "./fight.js";
import { ITEM_NAMES } from "./graph.js";
import { checklistGuardian, randomGuardian } from "./players.js";
import { formatStory, formatTable, runMany } from "./report.js";
import { ITEM_IDS, type Settings } from "./types.js";

const guardians = { random: randomGuardian, checklist: checklistGuardian };
let seed = 1;
let guardianName: keyof typeof guardians = "checklist";
let profileName: keyof typeof PROFILES = "risky";

// Plain words, in any order. For example: npm start 7 random safer
for (const word of process.argv.slice(2)) {
  if (/^\d+$/.test(word)) seed = Number(word);
  else if (word === "random" || word === "checklist") guardianName = word;
  else if (word === "risky" || word === "safer") profileName = word;
  else {
    console.error(`I do not understand "${word}". Try: npm start 7 random safer`);
    process.exit(1);
  }
}

const settings: Settings = PROFILES[profileName];
const pct = (n: number) => `${n.toFixed(1)}%`;

console.log(`\nSNATCHBACK: a safe simulation with no real accounts or data`);
console.log(`\nSettings (${profileName}):`);
console.log(`  Snatched while unlocked: ${settings.snatchedUnlocked ? "yes" : "no"}`);
console.log(`  SIM PIN: ${settings.simPinOn ? "on" : "off"}`);
console.log(`  Message previews: ${settings.previewsHidden ? "hidden" : "visible"}`);
console.log(`  Theft protection: ${settings.theftProtectionOn ? "on" : "off"}`);
console.log(`  Codes by: ${settings.codesBy === "sms" ? "SMS" : "app"}`);
console.log(`  Extra bank lock: ${settings.bankExtraLock ? "on" : "off"}`);

console.log(`\nONE FIGHT (seed ${seed}, ${guardianName} guardian)\n`);
console.log(formatStory(runFight({ seed, settings, guardian: guardians[guardianName] })));

const start = performance.now();
const random = runMany(settings, randomGuardian);
const checklist = runMany(settings, checklistGuardian);
const elapsed = performance.now() - start;

console.log(`\nRESULTS: 100 fights for each guardian (seeds 1 to 100)\n`);
console.log(
  formatTable(
    ["Guardian", "Average loss", "Best", "Worst"],
    [
      ["Random", pct(random.averageLoss), pct(random.bestLoss), pct(random.worstLoss)],
      ["Checklist", pct(checklist.averageLoss), pct(checklist.bestLoss), pct(checklist.worstLoss)],
    ],
  ),
);

console.log(`\nHOW OFTEN THE THIEF GOT EACH ITEM (even if it was won back)\n`);
console.log(
  formatTable(
    ["Item", "Random", "Checklist"],
    ITEM_IDS.map((id) => [
      ITEM_NAMES[id],
      `${random.takenPercent[id].toFixed(0)}%`,
      `${checklist.takenPercent[id].toFixed(0)}%`,
    ]),
  ),
);

const changes: [string, Partial<Settings>][] = [
  ["Phone was locked", { snatchedUnlocked: false }],
  ["SIM PIN on", { simPinOn: true }],
  ["Previews hidden", { previewsHidden: true }],
  ["Theft protection on", { theftProtectionOn: true }],
  ["Codes by app", { codesBy: "app" }],
  ["Extra bank lock", { bankExtraLock: true }],
];
const row = (name: string, s: Settings) => [name, pct(runMany(s, checklistGuardian).averageLoss)];
console.log(`\nWHAT IF THE RISKY PERSON CHANGED ONE THING? (checklist guardian)\n`);
console.log(
  formatTable(
    ["Setting", "Average loss"],
    [
      row("No change", PROFILES.risky),
      ...changes.map(([name, change]) => row(name, { ...PROFILES.risky, ...change })),
      row("All of them", PROFILES.safer),
    ],
  ),
);

console.log(`\nThe first 200 fights took ${elapsed.toFixed(0)} ms.`);
console.log(`Almost every number behind this is an ASSUMPTION (see src/config.ts).`);
console.log(`Use it to compare choices inside the game, not to predict real thefts.\n`);
