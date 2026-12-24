import { CONFIG } from "./config.js";
import type { GuardianOption, ItemId, Player, ThiefOption } from "./types.js";

/** Picks the move with the best importance x chance for each minute spent. */
export const simpleThief: Player<ThiefOption> = {
  name: "simple thief",
  choose(options) {
    const score = (o: ThiefOption) => (CONFIG.importance[o.target].value * o.chance) / o.minutes;
    return options.reduce((best, o) => (score(o) > score(best) ? o : best));
  },
};

export const randomGuardian: Player<GuardianOption> = {
  name: "random",
  choose: (options, rng) => options[Math.floor(rng() * options.length)]!,
};

/** Cut off the thief's tools first, then protect money, then everything else. */
export const CHECKLIST: readonly ItemId[] = [
  "phone",
  "sim",
  "mainEmail",
  "bank",
  "paymentApp",
  "passwordManager",
  "cloudPhotos",
  "social",
  "chats",
];

/** Goes down the whole list once, then returns to anything that failed. */
export const checklistGuardian: Player<GuardianOption> = {
  name: "checklist",
  choose: (options) =>
    [...options].sort(
      (a, b) => a.attempts - b.attempts || CHECKLIST.indexOf(a.target) - CHECKLIST.indexOf(b.target),
    )[0]!,
};
