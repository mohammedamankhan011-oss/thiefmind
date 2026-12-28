/**
 * Two futures: the same simulated theft, once with nobody acting and once with the person's plan.
 * It only chooses settings and order, runs the fights in fight.ts and counts. It adds no events and no numbers of its own.
 */
import { CONFIG, PROFILES } from "./config.js";
import { runFight } from "./fight.js";
import { listGuardian } from "./players.js";
import type { ItemId, Settings, Statuses } from "./types.js";

/** The website's five doors, and the items behind each one in the order the website gives. */
export const DOORS = {
  phone: ["phone"],
  sim: ["sim"],
  bank: ["bank"],
  email: ["mainEmail"],
  apps: ["paymentApp", "chats", "cloudPhotos", "social", "passwordManager"],
} as const satisfies Record<string, readonly ItemId[]>;
export type Door = keyof typeof DOORS;
export const DOOR_IDS = Object.keys(DOORS) as Door[];

/** How many simulated thefts are behind each average. */
export const THEFTS = 500;
export const LENGTH = CONFIG.fight.lengthMinutes.value;

/** ready uses the protections of the "safer" profile. Whether the phone was open always comes from the person. */
export const futureSettings = (open: boolean, ready: boolean): Settings => ({
  ...PROFILES[ready ? "safer" : "risky"],
  snatchedUnlocked: open,
});

/** The items in the order of the person's doors. Doors that are not named come last, in the usual order. */
export function itemOrder(doors: readonly Door[]): ItemId[] {
  return [...new Set([...doors, ...DOOR_IDS])].flatMap((door) => DOORS[door]);
}
export const planOf = (doors: readonly Door[]) => listGuardian(itemOrder(doors), "your plan");

export interface Pair {
  seed: number;
  nobody: number;
  plan: number;
}
/** One theft in both futures: the same seed, the same settings and the same thief. */
export function runPair(seed: number, settings: Settings, doors: readonly Door[]): Pair {
  return {
    seed,
    nobody: runFight({ seed, settings, guardian: null }).lossPercent,
    plan: runFight({ seed, settings, guardian: planOf(doors) }).lossPercent,
  };
}

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
/** The averages, and the example: the theft whose difference is closest to the average difference. The lowest seed wins a tie. */
export function summarize(pairs: readonly Pair[]) {
  const nobody = mean(pairs.map((p) => p.nobody)), plan = mean(pairs.map((p) => p.plan)), saved = nobody - plan;
  const gap = (p: Pair) => Math.abs(p.nobody - p.plan - saved);
  const example = pairs.reduce((best, p) => (gap(p) < gap(best) || (gap(p) === gap(best) && p.seed < best.seed) ? p : best));
  return { thefts: pairs.length, nobody, plan, saved, example, worse: pairs.filter((p) => p.plan > p.nobody).length };
}

/** What a door looks like in one minute. The counts are the items behind it. */
export interface DoorView {
  taken: number;
  danger: number;
  safe: number;
  /** Safe now, but the thief had it before. */
  wonBack: number;
  total: number;
}
export type News = { door: Door; what: "taken" | "safe" | "wonBack" };
export interface Story {
  loss: number;
  /** The minute the owner could start to act, or null if nobody acts. */
  startMinute: number | null;
  /** One view of the doors for every minute, from 0 to the end. */
  minutes: Record<Door, DoorView>[];
  /** The last thing that happened up to each minute. */
  news: (News | null)[];
}

/** Replays one theft minute by minute. doors is null when nobody acts. */
export function tellStory(seed: number, settings: Settings, doors: readonly Door[] | null): Story {
  const had = new Set<ItemId>();
  const minutes: Story["minutes"] = [], news: Story["news"] = [];
  let last: Readonly<Statuses> | undefined, latest: News | null = null;
  const view = (statuses: Readonly<Statuses>) =>
    Object.fromEntries(
      DOOR_IDS.map((door) => {
        const ids: readonly ItemId[] = DOORS[door], count = (test: (id: ItemId) => boolean) => ids.filter(test).length;
        return [door, {
          taken: count((id) => statuses[id] === "taken"),
          danger: count((id) => statuses[id] === "exposed"),
          safe: count((id) => statuses[id] === "locked"),
          wonBack: count((id) => statuses[id] === "locked" && had.has(id)),
          total: ids.length,
        }];
      }),
    ) as Record<Door, DoorView>;
  const result = runFight({
    seed,
    settings,
    guardian: doors && planOf(doors),
    watch(minute, statuses) {
      // Nothing changed in the minutes before this one.
      while (last && minutes.length < minute) push(last);
      for (const door of DOOR_IDS) {
        for (const id of DOORS[door]) {
          if (statuses[id] === last?.[id]) continue;
          if (statuses[id] === "taken") latest = { door, what: "taken" };
          if (statuses[id] === "locked") latest = { door, what: had.has(id) ? "wonBack" : "safe" };
          if (statuses[id] === "taken") had.add(id);
        }
      }
      last = statuses;
      // A second change in the same minute replaces the first view of that minute.
      minutes[minute] = view(statuses);
      news[minute] = latest;
    },
  });
  function push(statuses: Readonly<Statuses>) {
    minutes.push(view(statuses));
    news.push(latest);
  }
  while (minutes.length <= LENGTH) push(last!);
  return { loss: result.lossPercent, startMinute: doors ? result.ownerReadyMinute : null, minutes, news };
}
