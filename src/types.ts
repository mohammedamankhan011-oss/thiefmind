/** The nine things that make up our pretend digital life. */
export const ITEM_IDS = [
  "phone",
  "sim",
  "mainEmail",
  "bank",
  "paymentApp",
  "cloudPhotos",
  "chats",
  "social",
  "passwordManager",
] as const;
export type ItemId = (typeof ITEM_IDS)[number];

/**
 * safe    = the thief has no way in right now
 * exposed = the thief has at least one way to try
 * taken   = the thief controls it
 * locked  = the owner secured it, and the thief can no longer take it
 */
export type Status = "safe" | "exposed" | "taken" | "locked";
export type Statuses = Record<ItemId, Status>;

export interface Settings {
  snatchedUnlocked: boolean;
  simPinOn: boolean;
  previewsHidden: boolean;
  theftProtectionOn: boolean;
  codesBy: "sms" | "app";
  bankExtraLock: boolean;
}

export interface ThiefOption {
  linkId: string;
  target: ItemId;
  description: string;
  minutes: number;
  chance: number;
}

/** The owner cannot see what the thief has taken, so no status is given here. */
export interface GuardianOption {
  target: ItemId;
  description: string;
  minutes: number;
  attempts: number;
}

export type Rng = () => number;

/** A player looks at its options and picks one. An AI can be plugged in here later. */
export interface Player<Option> {
  name: string;
  choose(options: readonly Option[], rng: Rng): Option;
}
