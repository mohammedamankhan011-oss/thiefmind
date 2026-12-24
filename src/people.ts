import type { Settings } from "./types.js";

// ASSUMPTION: half of phones are snatched unlocked. This is a guess, not a fact.
// Even seeds are unlocked and odd seeds are locked, so the split is exactly 50/50.
export const UNLOCKED_SHARE = 0.5;
export const isUnlocked = (seed: number) => seed % 2 === 0;

export type Person = Omit<Settings, "snatchedUnlocked">;
export const nothingOn: Person = {
  simPinOn: false,
  previewsHidden: false,
  theftProtectionOn: false,
  codesBy: "sms",
  bankExtraLock: false,
};

// Invented people, not real ones.
export const PEOPLE: { name: string; settings: Person }[] = [
  { name: "A: nothing on", settings: nothingOn },
  { name: "B: SIM PIN", settings: { ...nothingOn, simPinOn: true } },
  { name: "C: codes by app", settings: { ...nothingOn, codesBy: "app" } },
  { name: "D: bank lock", settings: { ...nothingOn, bankExtraLock: true } },
  { name: "E: previews + theft", settings: { ...nothingOn, previewsHidden: true, theftProtectionOn: true } },
];
