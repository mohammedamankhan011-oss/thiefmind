import { CONFIG } from "./config.js";
import { ITEM_NAMES, LINKS, isLinkOpen, openLinks, refreshExposure, thiefMoveCost } from "./graph.js";
import { simpleThief } from "./players.js";
import { createRng, randomInt } from "./rng.js";
import {
  ITEM_IDS,
  type GuardianOption,
  type ItemId,
  type Player,
  type Settings,
  type Statuses,
  type ThiefOption,
  type View,
} from "./types.js";

export interface FightEvent {
  minute: number;
  who: "Story" | "Thief" | "Owner";
  text: string;
}

export interface FightResult {
  seed: number;
  noticeMinute: number;
  ownerReadyMinute: number;
  statuses: Statuses;
  /** Everything the thief controlled at any point, even if won back later. */
  everTaken: ItemId[];
  lossPercent: number;
  events: FightEvent[];
}

export interface FightInput {
  seed: number;
  settings: Settings;
  /** null = nobody acts: the owner never notices and never does anything. */
  guardian: Player<GuardianOption> | null;
  thief?: Player<ThiefOption>;
  /** Called at the start and after every change, so a page can draw the fight. It cannot change anything. */
  watch?: (minute: number, statuses: Readonly<Statuses>) => void;
}

const OWNER_ACTIONS: Record<ItemId, string> = {
  phone: "locks the phone remotely",
  sim: "asks the phone company to block the SIM",
  mainEmail: "secures the main email",
  bank: "asks the bank to freeze access",
  paymentApp: "freezes the payment app",
  cloudPhotos: "secures the cloud photos",
  chats: "signs the chats out of the stolen phone",
  social: "secures the social account",
  passwordManager: "secures the password manager",
};

/** Weighted loss from 0 to 100. Won-back items count for part of their weight. */
export function calculateLoss(statuses: Statuses, everTaken: ReadonlySet<ItemId>): number {
  let lost = 0;
  let total = 0;
  for (const id of ITEM_IDS) {
    const weight = CONFIG.importance[id].value;
    total += weight;
    if (statuses[id] === "taken") lost += weight;
    else if (everTaken.has(id)) lost += weight * CONFIG.fight.recoveredLossShare.value;
  }
  return (100 * lost) / total;
}

export function runFight({ seed, settings, guardian, thief = simpleThief, watch }: FightInput): FightResult {
  const length = CONFIG.fight.lengthMinutes.value;
  const setupRng = createRng(seed, "setup");
  const thiefRng = createRng(seed, "thief");
  const guardianRng = createRng(seed, "guardian");

  const { owner } = CONFIG;
  const noticeMinute = randomInt(setupRng, owner.noticeMinMinutes.value, owner.noticeMaxMinutes.value);
  const ownerReadyMinute =
    noticeMinute + randomInt(setupRng, owner.borrowMinMinutes.value, owner.borrowMaxMinutes.value);
  const autoLocked =
    setupRng() < CONFIG.protection.autoLockChance.value &&
    settings.theftProtectionOn &&
    settings.snatchedUnlocked;

  const events: FightEvent[] = [];
  const log = (minute: number, who: FightEvent["who"], text: string) => events.push({ minute, who, text });

  const everTaken = new Set<ItemId>();
  const thiefTries = new Map<string, number>();
  const ownerTries = new Map<ItemId, number>();
  const thiefFailed = new Set<string>();
  const ownerFailed = new Set<string>();
  let statuses = Object.fromEntries(ITEM_IDS.map((id) => [id, "safe"])) as Statuses;

  if (settings.snatchedUnlocked && !autoLocked) {
    statuses.phone = "taken";
    everTaken.add("phone");
  }
  statuses = refreshExposure(statuses, settings);
  watch?.(0, statuses);
  log(0, "Story", `The phone is snatched while ${settings.snatchedUnlocked ? "unlocked" : "locked"}.`);
  if (autoLocked) log(0, "Story", "Theft protection notices the snatch and locks the screen.");

  let thiefMove: { option: ThiefOption; endsAt: number } | undefined;
  let ownerMove: { option: GuardianOption; endsAt: number } | undefined;

  /** Change one item, update what is exposed, and describe any new danger. */
  const setStatus = (id: ItemId, status: "taken" | "locked"): string => {
    const before = statuses;
    statuses = refreshExposure({ ...statuses, [id]: status }, settings);
    const newlyExposed = ITEM_IDS.filter((i) => before[i] === "safe" && statuses[i] === "exposed");
    return newlyExposed.length
      ? ` Now exposed: ${newlyExposed.map((i) => ITEM_NAMES[i]).join(", ")}.`
      : "";
  };

  /** Only the owner locks items, so "locked" is exactly what the guardian's own moves achieved. */
  const viewOf = (minute: number, mine: "taken" | "locked", tries: View["tries"], failed: View["failed"]): View => ({
    minute,
    phoneWasUnlocked: settings.snatchedUnlocked,
    has: new Set(ITEM_IDS.filter((id) => statuses[id] === mine)),
    tries,
    failed,
  });

  for (let minute = 0; minute <= length; minute++) {
    // 1. Finish moves. If both end in the same minute, the thief goes first.
    if (thiefMove?.endsAt === minute) {
      const { option } = thiefMove;
      thiefMove = undefined;
      const link = LINKS.find((l) => l.id === option.linkId)!;
      const lucky = thiefRng() < option.chance;
      const name = ITEM_NAMES[option.target];
      if (!isLinkOpen(link, statuses, settings)) {
        log(minute, "Thief", `is stopped: the way into ${name} was closed.`);
        thiefFailed.add(option.linkId);
      } else if (lucky) {
        everTaken.add(option.target);
        const extra = setStatus(option.target, "taken");
        watch?.(minute, statuses);
        log(minute, "Thief", `succeeds. TAKEN: ${name}.${extra}`);
      } else {
        log(minute, "Thief", `fails to get ${name}.`);
        thiefFailed.add(option.linkId);
      }
    }
    if (ownerMove?.endsAt === minute) {
      const { target } = ownerMove.option;
      ownerMove = undefined;
      const wasTaken = statuses[target] === "taken";
      const odds = CONFIG.guardian[target];
      const chance = wasTaken ? odds.chanceIfTaken.value : odds.chance.value;
      if (guardianRng() < chance) {
        setStatus(target, "locked");
        watch?.(minute, statuses);
        log(minute, "Owner", `succeeds. ${wasTaken ? "WON BACK and LOCKED" : "LOCKED"}: ${ITEM_NAMES[target]}.`);
      } else {
        log(minute, "Owner", `fails to secure ${ITEM_NAMES[target]}.`);
        ownerFailed.add(target);
      }
    }

    // 2. The owner's story.
    if (guardian && minute === noticeMinute) log(minute, "Owner", "notices the phone is gone and looks for a device to borrow.");
    if (guardian && minute === ownerReadyMinute) log(minute, "Owner", "has a borrowed device and starts fighting back.");

    // 3. Start new moves, but only ones that can finish before time runs out.
    if (!thiefMove) {
      const options = openLinks(statuses, settings)
        .map((link): ThiefOption => ({
          linkId: link.id,
          target: link.to,
          description: link.description,
          ...thiefMoveCost(link, settings),
        }))
        .filter(
          (o) =>
            minute + o.minutes <= length &&
            (thiefTries.get(o.linkId) ?? 0) < CONFIG.fight.maxTriesPerThiefMove.value,
        );
      if (options.length) {
        const option = thief.choose(options, thiefRng, viewOf(minute, "taken", thiefTries, thiefFailed));
        thiefTries.set(option.linkId, (thiefTries.get(option.linkId) ?? 0) + 1);
        thiefMove = { option, endsAt: minute + option.minutes };
        log(minute, "Thief", `${option.description}... (${option.minutes} min)`);
      }
    }
    if (guardian && !ownerMove && minute >= ownerReadyMinute) {
      const options = ITEM_IDS.filter((id) => statuses[id] !== "locked")
        .map((id): GuardianOption => ({
          target: id,
          description: OWNER_ACTIONS[id],
          minutes: CONFIG.guardian[id].minutes.value,
          attempts: ownerTries.get(id) ?? 0,
        }))
        .filter((o) => minute + o.minutes <= length);
      if (options.length) {
        const option = guardian.choose(options, guardianRng, viewOf(minute, "locked", ownerTries, ownerFailed));
        ownerTries.set(option.target, option.attempts + 1);
        ownerMove = { option, endsAt: minute + option.minutes };
        log(minute, "Owner", `${option.description}... (${option.minutes} min)`);
      }
    }
  }

  const lossPercent = calculateLoss(statuses, everTaken);
  log(length, "Story", `Time is up. ${lossPercent.toFixed(1)}% of the digital life was lost.`);
  return { seed, noticeMinute, ownerReadyMinute, statuses, everTaken: [...everTaken], lossPercent, events };
}
