/* Used by both the browser and the server, so both hide and check in the same way. */

export const MAX_TEXT = 600;
const HIDDEN = "[hidden]";

// ---------- Hiding secrets ----------

const SECRET = String.raw`(?:pass\s?words?|pass\s?codes?|pass\s?phrases?|passwd|pwd|pins?|otps?|cvv|cvc|codes?)`;
/** Where a phrase ends. A sign with no space after it may be part of a password. */
const END = String.raw`(?=\s*(?:$|\n|[.,;!?](?=\s|$)))`;
/** "but it was ..." or "by him to ..." can say the real secret, so then nothing counts as news. */
const TELLS = String.raw`(?![^.!?\n]*(?<!\p{L})(?:(?:it|this|that|which)(?:\s+(?:is|was)|['’]s)|by\s+(?:[^\s]+\s+){1,3}to)(?!\S))`;
/**
 * "password was changed" is news, not a secret. The word must end the phrase or be followed by one of these.
 * After "wrong" or "not accepted" people often say the right one, so those must end the phrase.
 */
const NEWS = String.raw`(?:(?:already|just|now|been|not|all)\s+)*(?:(?:changed|reset|updated|blocked|locked|stolen|safe|saved|known|unknown|different|the same|on|off)(?:${END}|(?=\s+(?:and|but|by|now|already|today|yesterday|for|after|before|because|so|too|with)(?!\S))${TELLS})|(?:wrong|incorrect|(?:not|no longer)\s+(?:accepted|working|correct|right|valid))(?:\s+(?:any\s?more|any\s?longer))?${END})`;
/** Words that can follow "password" or "code" in a normal sentence. */
const PLAIN = "a after all already and are as at because before but by came can changed for from had has have he i if in into is it just locked lock number of off on or our protected protection reset she so still text that the their then they thing to too turned updated using via was we were when which while who will with yesterday you";
const plainWords = new Set(PLAIN.split(" "));

/**
 * "send a code to my phone so I cannot log in" is not a secret. It must say the code is sent, a joining word must follow
 * the phone, and the rest of the sentence must hold nothing that could introduce or be a code. If unsure, it is hidden.
 */
const SENT = String.raw`(?<=(?<!\p{L})(?:send|sends|sent|sending)\s+(?:(?:me|a|an|the|my|another|new|login)\s+){0,3}(?:codes?|otps?)\s+to)\s+(?:my|the|that|this)\s+(?:(?:stolen|lost|old|missing)\s+)?(?:phone|mobile|sim|number|device)(?=\s*(?:$|[.,;!?\n]|(?:so|and|but|because|when|which|instead)(?!\S)))(?![^.!?\n]*(?:[:=\p{Nd}"“]|\s-|(?<!\p{L})(?:is|was|are|were|it.s|zero|one|two|three|four|five|six|seven|eight|nine)(?!\p{L})))`;

/** "my password is ...", "PIN: ...", "code = ..." hides everything up to the end of the phrase. */
const SAID = new RegExp(String.raw`(?<![\p{L}\p{N}])(${SECRET}(?:\s+(?:number|for\s+[^\s:=]+(?:\s+[^\s:=]+)?))?\s*(?::|=|(?:\s-+\s)|\s(?:is|was|are|were|to(?!${SENT}))(?!\S)\s*:?))\s*(?!\s*${NEWS})(?:(?![.,;!?](?:\s|$))[^\n])+`, "giu");
/** "password hunter" hides the next word, unless it is a plain word. */
const NEXT = new RegExp(String.raw`(?<![\p{L}\p{N}])(${SECRET})(\s+)(["'“‘]?[^\s]+)`, "giu");
/** Four digits in a row, or six with spaces or signs between them. Works for digits in every script. */
const DIGITS = /\p{Nd}{4,}(?:[\s().\/_-]*\p{Nd})*|\p{Nd}(?:[\s().\/_-]*\p{Nd}){5,}/gu;
const MODEL_OR_TIME = /^(?:i-?phone|samsung|galaxy|pixel|redmi|xiaomi|realme|oneplus|oppo|vivo|poco|moto|motorola|nokia|huawei|honor|android|ios)|^\p{Nd}+(?:st|nd|rd|th|am|pm|m|min|mins|minutes?|h|hrs?|hours?|days?|gb|pro)$/iu;

/** One word that looks made up: letters with digits or signs inside it. This also hides email addresses. */
function looksSecret(word) {
  const w = word.replace(/^["'“‘(]+|["'”’).,;:?]+$/gu, "");
  if (w.length < 6 || !/\p{L}/u.test(w) || w.includes(HIDDEN) || MODEL_OR_TIME.test(w)) return false;
  return /\p{Nd}/u.test(w) || /[@#$%^&*_=+~|<>\\]|!./u.test(w);
}

/** Hides long numbers and anything that looks like a password, PIN or code. */
export function hideSecrets(text) {
  return String(text)
    .replace(SAID, `$1 ${HIDDEN}`)
    .replace(NEXT, (all, key, space, word) => (plainWords.has(word.toLowerCase().replace(/[^\p{L}\p{N}]+$/u, "")) || word.startsWith(HIDDEN) ? all : `${key}${space}${HIDDEN}`))
    .replace(/\S+/gu, (word) => (looksSecret(word) ? HIDDEN : word))
    .replace(DIGITS, HIDDEN);
}

// ---------- Checking the AI's answer ----------

export const ALLOWED = {
  phone: ["android", "iphone", "unknown"],
  lock: ["open", "locked", "unknown"],
  time: ["now", "hour", "today", "before", "unknown"],
};
export const STEPS = ["phone", "sim", "bank", "email", "apps"];

/** Returns a clean copy, or null if anything at all is not on the lists above. */
export function checkAnswer(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (Object.keys(value).sort().join() !== "done,lock,phone,time") return null;
  for (const [key, allowed] of Object.entries(ALLOWED)) if (!allowed.includes(value[key])) return null;
  if (!Array.isArray(value.done) || !value.done.every((step) => STEPS.includes(step))) return null;
  return { phone: value.phone, lock: value.lock, time: value.time, done: STEPS.filter((step) => value.done.includes(step)) };
}

// ---------- Reading the message without AI ----------

const BRAND = "android|samsung|galaxy|pixel|redmi|xiaomi|realme|one ?plus|oppo|vivo|poco|motorola|moto (?:[gex]\\p{Nd}*|edge|razr)|nokia|huawei|honor|infinix|tecno|iqoo";
const word = (list) => new RegExp(`(?<!\\p{L})(?:${list})(?!\\p{L})`, "u");
const NO = "not|never|cannot|cant|dont|didnt|havent|hasnt|isnt|wasnt|if", SHORT_NOT = /n['’]t(?!\p{L})/u;
/** A part of the message with one of these is not a clear fact. */
const UNSURE = word(`${NO}|whether|maybe|perhaps|probably|might|think|guess|sure|or`);
const NOT_DONE = word(`${NO}|no|nobody|none|tried|trying|try|will|should|shall|going to|want|need|how|can|could|please|before|asked|waiting|get|help`);
/** "someone with an iPhone" or "writing from my friend's Samsung" is about another phone. */
const OTHER_PHONE = word(`(?:with|from) (?:an?|my|his|her|our|their|the) (?:\\S+ )?(?:i-?phone|${BRAND})`);
/** Then a time may be about this, not about the theft. */
const OTHER_EVENT = word("called|blocked|changed|bought|spoke|reported|told");
const OTHER_SCREEN = word("laptop|computer|pc|tablet|ipad");
const DONE = {
  sim: /(?<!\p{L})(?:blocked (?:my |the )?sim|sim (?:card )?(?:is |was |has been |got )?(?:already )?blocked)(?!\p{L})/u,
  bank: /(?<!\p{L})(?:blocked (?:my |the |all )*(?:bank )?cards?|(?<!sim )cards? (?:are |were |is |was |have been |has been )(?:already )?blocked)(?!\p{L})/u,
  email: /(?<!(?:^|\P{L})(?:he|she|they|thief|someone|somebody)(?: \p{L}+){0,2} )(?<!\p{L})changed (?:my |the )?(?:gmail|e-?mail)(?: account)? password/u,
};
const LOOKS = {
  phone: (t) => ({ iphone: /(?<!\p{L})i-?phone/u.test(t), android: word(BRAND).test(t) }),
  lock: (t) => ({
    open: /(?<!\p{L})(?:(?:phone|it|screen) was (?:still |already |also )?unlocked|screen was (?:on|open)|i was (?:still |just )?(?:typing|scrolling|on a (?:video )?call|talking on (?:it|the phone|my phone)|using (?:it|maps?|google maps|(?:my|the) (?:phone|maps?|camera|gps|screen))))(?!\p{L})/u.test(t),
    locked: /(?<!\p{L})(?:(?:phone|it|screen) was (?:still |already |also )?locked(?! by)|screen was off)(?!\p{L})/u.test(t),
  }),
  time: (t) => {
    const ago = (unit) => [...t.matchAll(new RegExp(`(?<!\\p{Nd})(\\p{Nd}{1,2})\\s*(?:${unit})\\s+(?:ago|back)`, "gu"))].map((m) => Number(m[1]));
    const minutes = ago("minutes?|mins?"), hours = ago("hours?|hrs?");
    return {
      now: /just now|(?<!\p{L})(?:a|few|(?<!ty[ -])one) minutes? (?:ago|back)/u.test(t) || minutes.some((n) => n < 10),
      hour: /half an hour (?:ago|back)/.test(t) || minutes.some((n) => n >= 10 && n < 60),
      today: /(?<!half )an hour (?:ago|back)|this (?:morning|afternoon)|earlier today/.test(t) || minutes.some((n) => n >= 60) || hours.some((n) => n < 12),
      before: /yesterday|last (?:night|week|month)|(?:days?|weeks?|months?) (?:ago|back)/.test(t),
    };
  },
};

/** Used only when the AI is busy. Reads plain English words. If unsure it says "unknown", and the person checks every answer. */
export function readMessage(message) {
  const text = String(message).toLowerCase();
  // Questions are not facts.
  const parts = text.replace(/[^.!?\n]*\?/gu, " ").split(/[.!\n;,]+|(?<!\p{L})but(?!\p{L})/u);
  const sure = parts.filter((p) => !UNSURE.test(p) && !SHORT_NOT.test(p));
  const facts = { phone: sure.filter((p) => !OTHER_PHONE.test(p)), lock: sure.filter((p) => !OTHER_SCREEN.test(p)), time: sure.filter((p) => !OTHER_EVENT.test(p)) };
  /** The whole message must point to one value, and a clear part must say it. */
  const only = (field) => {
    const all = LOOKS[field](text), fits = Object.keys(all).filter((k) => all[k]);
    return fits.length === 1 && facts[field].some((p) => LOOKS[field](p)[fits[0]]) ? fits[0] : "unknown";
  };
  const done = parts.filter((p) => !NOT_DONE.test(p) && !SHORT_NOT.test(p));
  const both = word("locked").test(text) && word("unlocked").test(text);
  return { phone: only("phone"), lock: both ? "unknown" : only("lock"), time: only("time"), done: STEPS.filter((step) => DONE[step] && done.some((p) => DONE[step].test(p))) };
}
