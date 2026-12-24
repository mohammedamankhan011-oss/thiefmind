/**
 * EVERY time, chance and weight in the simulation lives in this file.
 *
 * official()   = the number comes from an official page, linked beside it.
 * assumption() = our own guess, chosen to make a reasonable game. NOT a fact.
 */
import type { ItemId, Settings } from "./types.js";

export type Sourced =
  | { value: number; source: "official source"; url: string; note: string }
  | { value: number; source: "assumption"; note: string };

const official = (value: number, url: string, note: string): Sourced => ({
  value, source: "official source", url, note,
});
const assumption = (value: number, note: string): Sourced => ({
  value, source: "assumption", note,
});

const guessMinutes = (value: number) => assumption(value, "Guessed minutes for this move.");
const guessChance = (value: number) => assumption(value, "Guessed chance of success, from 0 to 1.");
const guessWeight = (value: number) => assumption(value, "Our opinion of importance. All weights add up to 100.");

export const CONFIG = {
  fight: {
    lengthMinutes: assumption(60, "Length of a fight, chosen for the game."),
    maxTriesPerThiefMove: assumption(2, "The thief gives up on a move after this many tries."),
    recoveredLossShare: assumption(0.5, "An item taken and then won back still counts as half lost."),
  },

  owner: {
    noticeMinMinutes: assumption(2, "Fastest the owner notices the theft."),
    noticeMaxMinutes: assumption(20, "Slowest the owner notices the theft."),
    borrowMinMinutes: assumption(1, "Fastest the owner borrows a device."),
    borrowMaxMinutes: assumption(6, "Slowest the owner borrows a device."),
  },

  protection: {
    securityDelayMinutes: official(
      60,
      "https://support.apple.com/en-us/120340",
      "Apple's Stolen Device Protection can require a one-hour wait before critical account changes. Other phones differ.",
    ),
    autoLockChance: assumption(0.5, "Chance that theft protection locks an open phone as it is snatched."),
    savedPasswordsFactor: assumption(0.1, "Theft protection multiplies the chance of opening saved passwords by this."),
    bankExtraLockFactor: assumption(0.2, "An extra bank lock multiplies every thief chance against the bank by this."),
  },

  importance: {
    phone: guessWeight(5),
    sim: guessWeight(8),
    mainEmail: guessWeight(20),
    bank: guessWeight(20),
    paymentApp: guessWeight(12),
    cloudPhotos: guessWeight(10),
    chats: guessWeight(8),
    social: guessWeight(7),
    passwordManager: guessWeight(10),
  } satisfies Record<ItemId, Sourced>,

  /** Thief moves. The names match the link ids in graph.ts. */
  thief: {
    "phone>phone": { minutes: guessMinutes(5), chance: guessChance(0.03) },
    "phone>sim": { minutes: guessMinutes(2), chance: guessChance(0.8) },
    "phone>sim:moved": { minutes: guessMinutes(5), chance: guessChance(0.7) },
    "phone>mainEmail": { minutes: guessMinutes(2), chance: guessChance(0.8) },
    "phone>mainEmail:preview": { minutes: guessMinutes(6), chance: guessChance(0.35) },
    "phone>chats": { minutes: guessMinutes(2), chance: guessChance(0.85) },
    "phone>social": { minutes: guessMinutes(2), chance: guessChance(0.75) },
    "phone>cloudPhotos": { minutes: guessMinutes(4), chance: guessChance(0.6) },
    "phone>paymentApp": { minutes: guessMinutes(4), chance: guessChance(0.35) },
    "phone>bank": { minutes: guessMinutes(5), chance: guessChance(0.15) },
    "phone>passwordManager": { minutes: guessMinutes(4), chance: guessChance(0.2) },
    "sim>mainEmail": { minutes: guessMinutes(6), chance: guessChance(0.45) },
    "sim>chats": { minutes: guessMinutes(5), chance: guessChance(0.6) },
    "sim>paymentApp": { minutes: guessMinutes(7), chance: guessChance(0.35) },
    "mainEmail>social": { minutes: guessMinutes(4), chance: guessChance(0.75) },
    "mainEmail>cloudPhotos": { minutes: guessMinutes(5), chance: guessChance(0.6) },
    "mainEmail>paymentApp": { minutes: guessMinutes(6), chance: guessChance(0.45) },
    "mainEmail>bank": { minutes: guessMinutes(8), chance: guessChance(0.2) },
    "mainEmail>passwordManager": { minutes: guessMinutes(7), chance: guessChance(0.1) },
    "passwordManager>mainEmail": { minutes: guessMinutes(3), chance: guessChance(0.75) },
    "passwordManager>bank": { minutes: guessMinutes(5), chance: guessChance(0.5) },
    "passwordManager>paymentApp": { minutes: guessMinutes(4), chance: guessChance(0.6) },
    "passwordManager>social": { minutes: guessMinutes(3), chance: guessChance(0.8) },
  },

  /** Owner moves. chanceIfTaken is used when the thief already controls the item. */
  guardian: {
    phone: { minutes: guessMinutes(3), chance: guessChance(0.85), chanceIfTaken: guessChance(0.85) },
    sim: { minutes: guessMinutes(8), chance: guessChance(0.9), chanceIfTaken: guessChance(0.9) },
    mainEmail: { minutes: guessMinutes(5), chance: guessChance(0.8), chanceIfTaken: guessChance(0.4) },
    bank: { minutes: guessMinutes(6), chance: guessChance(0.9), chanceIfTaken: guessChance(0.8) },
    paymentApp: { minutes: guessMinutes(5), chance: guessChance(0.85), chanceIfTaken: guessChance(0.7) },
    cloudPhotos: { minutes: guessMinutes(4), chance: guessChance(0.8), chanceIfTaken: guessChance(0.4) },
    chats: { minutes: guessMinutes(4), chance: guessChance(0.75), chanceIfTaken: guessChance(0.5) },
    social: { minutes: guessMinutes(4), chance: guessChance(0.8), chanceIfTaken: guessChance(0.4) },
    passwordManager: { minutes: guessMinutes(4), chance: guessChance(0.85), chanceIfTaken: guessChance(0.5) },
  } satisfies Record<ItemId, { minutes: Sourced; chance: Sourced; chanceIfTaken: Sourced }>,
};

/** Two example people. Edit these to try other combinations. */
export const PROFILES = {
  risky: {
    snatchedUnlocked: true,
    simPinOn: false,
    previewsHidden: false,
    theftProtectionOn: false,
    codesBy: "sms",
    bankExtraLock: false,
  },
  safer: {
    snatchedUnlocked: false,
    simPinOn: true,
    previewsHidden: true,
    theftProtectionOn: true,
    codesBy: "app",
    bankExtraLock: true,
  },
} satisfies Record<string, Settings>;
