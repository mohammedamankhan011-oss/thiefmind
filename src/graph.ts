import { CONFIG } from "./config.js";
import { ITEM_IDS, type ItemId, type Settings, type Statuses } from "./types.js";

export const ITEM_NAMES: Record<ItemId, string> = {
  phone: "Phone",
  sim: "SIM",
  mainEmail: "Main email",
  bank: "Bank",
  paymentApp: "Payment app",
  cloudPhotos: "Cloud photos",
  chats: "Chats",
  social: "Social account",
  passwordManager: "Password manager",
};

export type LinkId = keyof typeof CONFIG.thief;

/** A link means: "from" can help the thief open "to". */
export interface Link {
  id: LinkId;
  from: ItemId;
  to: ItemId;
  description: string;
  /**
   * control    = the thief must control "from" (the default)
   * holding    = holding the stolen phone is enough
   * lockScreen = the phone must not have been locked by the owner
   */
  needs?: "holding" | "lockScreen";
  /** Works only if codes come by SMS and the SIM has not been blocked. */
  usesSmsCode?: true;
  blockedBySimPin?: true;
  blockedByHiddenPreviews?: true;
  /** Theft protection adds its security delay to this move. */
  securityDelay?: true;
}

// Descriptions stay general on purpose. Never add real break-in instructions.
export const LINKS: readonly Link[] = [
  { id: "phone>phone", from: "phone", to: "phone", needs: "lockScreen", description: "tries to get past the screen lock" },
  { id: "phone>sim", from: "phone", to: "sim", description: "uses the open phone to receive the owner's calls and texts" },
  { id: "phone>sim:moved", from: "phone", to: "sim", needs: "holding", blockedBySimPin: true, description: "tries to use the SIM in another phone" },
  { id: "phone>mainEmail", from: "phone", to: "mainEmail", description: "opens the email app on the open phone" },
  { id: "phone>mainEmail:preview", from: "phone", to: "mainEmail", needs: "lockScreen", usesSmsCode: true, blockedByHiddenPreviews: true, description: "uses a code shown in a message preview to reset the email" },
  { id: "phone>chats", from: "phone", to: "chats", description: "opens the chats on the open phone" },
  { id: "phone>social", from: "phone", to: "social", description: "opens the social app on the open phone" },
  { id: "phone>cloudPhotos", from: "phone", to: "cloudPhotos", securityDelay: true, description: "tries to take over the cloud account from the open phone" },
  { id: "phone>paymentApp", from: "phone", to: "paymentApp", description: "tries the payment app on the open phone" },
  { id: "phone>bank", from: "phone", to: "bank", description: "tries the bank app on the open phone" },
  { id: "phone>passwordManager", from: "phone", to: "passwordManager", description: "tries to open the saved passwords on the phone" },
  { id: "sim>mainEmail", from: "sim", to: "mainEmail", usesSmsCode: true, description: "uses SMS codes to reset the email" },
  { id: "sim>chats", from: "sim", to: "chats", usesSmsCode: true, description: "uses an SMS code to open the chats elsewhere" },
  { id: "sim>paymentApp", from: "sim", to: "paymentApp", usesSmsCode: true, description: "uses SMS codes to reset the payment app" },
  { id: "mainEmail>social", from: "mainEmail", to: "social", description: "uses the open email to reset the social account" },
  { id: "mainEmail>cloudPhotos", from: "mainEmail", to: "cloudPhotos", description: "uses the open email to reset the cloud account" },
  { id: "mainEmail>paymentApp", from: "mainEmail", to: "paymentApp", description: "uses the open email to reset the payment app" },
  { id: "mainEmail>bank", from: "mainEmail", to: "bank", description: "uses the open email to try to reset the bank login" },
  { id: "mainEmail>passwordManager", from: "mainEmail", to: "passwordManager", description: "uses the open email to try to reset the password manager" },
  { id: "passwordManager>mainEmail", from: "passwordManager", to: "mainEmail", description: "uses a saved password to open the email" },
  { id: "passwordManager>bank", from: "passwordManager", to: "bank", description: "uses a saved password to try the bank" },
  { id: "passwordManager>paymentApp", from: "passwordManager", to: "paymentApp", description: "uses a saved password to try the payment app" },
  { id: "passwordManager>social", from: "passwordManager", to: "social", description: "uses a saved password to open the social account" },
];

/** Can the thief try this link right now? */
export function isLinkOpen(link: Link, statuses: Statuses, settings: Settings): boolean {
  const target = statuses[link.to];
  if (target === "taken" || target === "locked") return false;
  if (link.usesSmsCode && (settings.codesBy !== "sms" || statuses.sim === "locked")) return false;
  if (link.blockedBySimPin && settings.simPinOn) return false;
  if (link.blockedByHiddenPreviews && settings.previewsHidden) return false;

  if (link.needs === "holding") return true;
  if (link.needs === "lockScreen") return statuses.phone !== "locked";
  return statuses[link.from] === "taken";
}

export function openLinks(statuses: Statuses, settings: Settings): Link[] {
  return LINKS.filter((link) => isLinkOpen(link, statuses, settings));
}

/** Recalculate safe and exposed. Taken and locked items are left alone. */
export function refreshExposure(statuses: Statuses, settings: Settings): Statuses {
  const reachable = new Set(openLinks(statuses, settings).map((link) => link.to));
  const next = { ...statuses };
  for (const id of ITEM_IDS) {
    if (next[id] === "safe" || next[id] === "exposed") {
      next[id] = reachable.has(id) ? "exposed" : "safe";
    }
  }
  return next;
}

/** Time and chance of a thief move after the owner's settings are applied. */
export function thiefMoveCost(link: Link, settings: Settings): { minutes: number; chance: number } {
  const base = CONFIG.thief[link.id];
  let minutes = base.minutes.value;
  let chance = base.chance.value;
  if (settings.theftProtectionOn && link.securityDelay) {
    minutes += CONFIG.protection.securityDelayMinutes.value;
  }
  if (settings.theftProtectionOn && link.id === "phone>passwordManager") {
    chance *= CONFIG.protection.savedPasswordsFactor.value;
  }
  if (settings.bankExtraLock && link.to === "bank") {
    chance *= CONFIG.protection.bankExtraLockFactor.value;
  }
  return { minutes, chance };
}
