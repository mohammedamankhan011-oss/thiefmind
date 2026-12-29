/* The helper: a person asks in their own words. The AI chooses which of our checked answers fit.
   For an unusual case it also writes a few steps for this person. Each step must name the checked fact it comes from, a second
   AI compares the two, and code refuses numbers, unknown websites and unsafe advice. If anything fails, only the checked answer is shown.
   If the AI is off or busy, simple code chooses by looking for words. Questions stay in this page until it is closed. */
import { hideSecrets } from "./check.js";
import { failReason, why } from "./story.js";

export const MAX_ASK = 300;
/** In a live test, a good personal answer took up to 7 seconds. The page waits a little longer than the server. */
export const ASK_TIMEOUT_MS = 9500, ASK_WAIT_MS = 11_000;
const START = ["Start the rescue", "start", "real"], DRILL = ["Take the theft drill", "go", "drill"], FIND = ["Set up Find my phone", "link", "/find.html"];
const GOOGLE = ["Open android.com/find", "link", "https://android.com/find"], APPLE = ["Open icloud.com/find", "link", "https://icloud.com/find"];
const both = (kind) => (kind === "iphone" ? [APPLE] : kind === "android" ? [GOOGLE] : [GOOGLE, APPLE]);

/**
 * ask: the question as a person would tap it. when: tells the AI when this answer fits. say: the answer. do: buttons.
 * next: questions to offer after it. words: for simple code, when there is no AI.
 */
export const TOPICS = {
  stolen:{ask:"My phone was just stolen",when:"their phone was stolen or snatched and they need to know what to do first",words:/stolen|snatch|robbed|theft|thief took|took my phone|chori|robado/i,
    say:"Go somewhere safe first. Do not follow the thief. Then start the rescue. It gives you one step at a time, and the first one is to lock the phone.",do:[START],next:["off","money","family"]},
  lost:{ask:"I only lost my phone",when:"they cannot find their phone but do not know that it was stolen",words:/\blost\b|misplaced|left (it|my phone)|can.?t find my phone/i,
    say:"Look for it on the map from another device. If you do not find it soon, lock it as if it were stolen. If it turns up, you can unlock it again.",do:both,next:["stolen","off","back"]},
  danger:{ask:"I am in danger",when:"they are hurt, threatened, followed or in danger now, or want to go after the thief",words:/danger|hurt|bleed|threat|following me|follow (him|her|them|the thief)|weapon|knife|\bguns?\b|\bchas(e|ing)\b/i,
    say:"Go to a safe place with other people. Call your local emergency number now, or ask someone near you to call. The phone can wait. Never go after the thief.",do:[START],next:["stolen","police"]},
  lock:{ask:"How do I lock my phone?",when:"how to lock, erase or sign out the stolen phone from another device",words:/\block\b|erase|wipe|lost mode/i,
    say:(kind) => kind === "iphone" ? "Open icloud.com/find on another device and sign in. Choose the iPhone and turn on Lost Mode. If it asks for a code, tap \u201cFind Devices\u201d instead."
      : `${kind === "android" ? "" : "Android: "}Open android.com/lock on another device and type your phone number. Do this before you block the SIM, because it needs a working SIM. Or sign in at android.com/find and tap \u201cMark as lost\u201d.${kind === "android" ? "" : " iPhone: Open icloud.com/find, choose the phone and turn on Lost Mode."}`,do:(kind) => kind === "android" ? [["Open android.com/lock","link","https://android.com/lock"]] : both(kind),next:["off","signin","sim"]},
  off:{ask:"The phone is switched off",when:"the stolen phone is off, offline or has no internet, so it cannot be locked or found",words:/switched off|turned off|offline|\bis off\b|no internet|not reachable/i,
    say:"Send the lock anyway. It waits, and works when the phone is online again. Do not wait for it. Block the SIM and call the bank next.",do:[START],next:["sim","bank","imei"]},
  signin:{ask:"I cannot sign in",when:"they cannot sign in to Google or Apple, forgot the password, or the sign-in asks for something they do not have",words:/sign.?in|log.?in|password|forgot/i,
    say:"Find a computer or tablet that is already signed in to your account, and lock the phone there. For an iPhone, the Find My app on a family iPhone can help too. If nothing works, do not lose time. Block the SIM and call the bank.",do:[START],next:["codes","email","sim"]},
  codes:{ask:"The code goes to my stolen phone",when:"a login code or one-time password is sent to the stolen phone or number",words:/\bcodes?\b|\botp\b|verification|two.?step|2.?step/i,
    say:"Many codes come by text, so block the SIM first. Then the thief stops getting them. To sign in, choose another way, such as a backup email, a saved code or a device you already trust.",do:[START],next:["sim","email","newsim"]},
  sim:{ask:"How do I block my SIM?",when:"how to block the SIM card or the phone number",words:/\bsim\b|phone number|carrier|operator/i,
    say:"If you can, lock the phone first. Then call your phone company. Find its number on its official website. Say: \u201cMy phone was stolen. Please block the SIM card now, and stop anyone from moving my number to a new SIM.\u201d",do:[START],next:["newsim","bank","codes"]},
  newsim:{ask:"How do I get my number back?",when:"how to get a new SIM or keep the old phone number",words:/new sim|replacement sim|number back|same number/i,
    say:"Go to your phone company\u2019s nearest shop with ID and ask for a new SIM. Then codes come to you again.",do:[],next:["codes","email"]},
  bank:{ask:"How do I protect my bank?",when:"how to block cards, mobile banking or payment apps before money is taken",words:/bank|card|upi|payment|paypal|wallet|gpay|paytm|phonepe/i,
    say:"Call your bank. The number is on the back of your card or on the bank\u2019s official website. Never use a number from a message or a search result. Say: \u201cMy phone was stolen. Please block my cards and mobile banking, and check for payments since then.\u201d",do:[START],next:["money","apps","sim"]},
  money:{ask:"Money is already gone",when:"money was already taken, or there are payments they did not make",words:/money (is |was |has )?(gone|taken|lost|stolen)|took (my )?money|unauthori[sz]ed|debited|withdraw/i,
    say:"Call your bank now. Tell them which payments are not yours, and ask them to block the cards and mobile banking. Ask for a complaint number. Then report it to the police and give them that number.",do:[START],next:["bank","police"]},
  email:{ask:"How do I protect my email?",when:"how to protect or recover their email account",words:/e-?mail|gmail|outlook/i,
    say:"On another device, type the email\u2019s web address yourself. Change the password there. Then open its security page and sign out every device you do not have.",do:[START],next:["codes","apps"]},
  apps:{ask:"What about WhatsApp and other apps?",when:"chat apps, social media, photos, saved passwords or other apps on the phone",words:/whats.?app|insta|facebook|social|chat|telegram|snap|\bapps?\b/i,
    say:"Do payment apps first, then chats, photos and social media. On each official website, change the password and sign out the stolen phone. Warn your friends not to send money to anyone who writes as you.",do:[START],next:["bank","email"]},
  police:{ask:"Should I tell the police?",when:"reporting to the police, or writing a complaint",words:/police|complaint|\bfir\b|report/i,
    say:"Yes. The police need your report to link a found phone to you, and your bank may ask for the complaint number. At the end of the rescue, we write the complaint with you. You add your name, the place and the IMEI on the police form.",do:[START],next:["imei","back"]},
  imei:{ask:"What is an IMEI?",when:"what an IMEI is, where to find it, or how to block the phone itself in their country",words:/imei|block (the |my )?phone|sanchar|serial/i,
    say:"It is the number of the phone itself, not of the SIM. Look on the box or the receipt. If you still have the phone, type *#06# in its phone app. With this number the phone can be blocked in many countries, and the police can link it to you. The drill and the rescue both end with advice for your country.",do:[DRILL],next:["police","back","ready"]},
  back:{ask:"Can I get my phone back?",when:"whether the phone can be found, tracked or returned, and how likely that is",words:/get (it|my phone) back|recover (it|my phone)|chance|find my phone|track/i,
    say:"Sometimes, but nobody can promise it. Look for its last place on Google\u2019s or Apple\u2019s map, and give that place to the police. Never go there yourself.",do:both,next:["imei","find","police"]},
  find:{ask:"What is Find my phone?",when:"how the Find my phone feature of this website works, its PIN, its link, or a trusted person",words:/trusted|\bpin\b|owntracks|family see|last place|location/i,
    say:"You set it up once, before a theft. On an iPhone, we help you set up Apple\u2019s own Find My. On an Android phone, one or two people you trust get a private link. They see nothing until you tell them the PIN. Then they see the phone\u2019s last place for the police, and can lock the phone with your phone number at android.com/lock, if Remote Lock is on. This part is a beta. It is not yet tested on a real phone.",do:[FIND],next:["back","ready","privacy"]},
  scam:{ask:"Someone says they found it",when:"a message, link or call says the phone was found, or asks for a code, a password or money",words:/found (it|my phone|your)|message says|\blink\b|scam|ransom|asks? for (money|a code|my)/i,
    say:"Be careful. Do not open links that say your phone was found. Never share a code or a password, and do not pay. Do not meet anyone alone. Keep the message and show it to the police.",do:[],next:["police","codes"]},
  ready:{ask:"I still have my phone. What should I do?",when:"how to prepare before a theft, backups, or what to do while they still have the phone",words:/prepare|get ready|before (a|the) theft|prevent|backup|back up|protect my phone/i,
    say:"Take the theft drill. It asks six quick questions as if your phone were gone, and shows where you would get stuck. Then you can fix those gaps tonight.",do:[DRILL,["See the Get ready list","go","ready"]],next:["find","imei"]},
  photos:{ask:"How do I get my photos back?",when:"photos, contacts or chats that were on the stolen phone, or setting up a new phone",words:/photo|contacts|new phone|restore/i,
    say:"They come back only if they were saved in a backup. Sign in to the same Google or Apple account on another device and look there. Protect that account first, so the thief cannot delete anything.",do:[],next:["email","apps"]},
  family:{ask:"Can my family help me?",when:"sharing the steps with family or friends, or helping someone else whose phone was stolen",words:/family|friend|someone else|my (mother|father|mom|mum|dad|sister|brother|wife|husband)/i,
    say:"Yes. Start the rescue and tap Family at the top. Choose who does each step, then send one link. It holds only the step names and the phone type.",do:[START],next:["find","stolen"]},
  site:{ask:"How do I use this website?",when:"what ThiefMind is, how to use the website, where to start, or they are confused",words:/how (do|to) (i )?use|what is this|website|confus|where (do i )?start|thiefmind|\bhelp\b/i,
    say:"It has three parts. Phone stolen? Start the rescue and do one step at a time. Still have your phone? Take the theft drill and fix your weak points. Want someone to find it later? Set up Find my phone. To see how it works first, try a practice rescue.",do:[START,DRILL,["Try a practice rescue","start","practice"]],next:["stolen","ready","ai"]},
  ai:{ask:"What does the AI do?",when:"how the AI or the agents work, or which AI is used",words:/\bai\b|agent|gemini|robot|\bbot\b/i,
    say:"Google Gemini reads your message. When a step fails, a Thief agent guesses what the thief tries next, and a Guardian agent makes a new plan. Normal code checks that plan. In this chat, the AI picks our checked answers. For an unusual case it also writes a few steps from our checked facts, and a second AI and our code check them.",do:[["Try a practice rescue","start","practice"]],next:["privacy","site"]},
  privacy:{ask:"Is this safe and free?",when:"privacy, what is saved, cost, accounts or whether to trust the website",words:/privacy|safe to|\bfree\b|cost|price|account needed|trust you|\bdata\b/i,
    say:"It is free and needs no account. Before anything goes to the AI, we hide long numbers and what looks like a code or password, but we can miss some. We do not save your questions. Never type a password, a PIN or a bank number here.",do:[],next:["ai","site"]},
  hello:{ask:"Hello",when:"only a greeting or thanks, with no question",words:/^\s*(hi|hey|hello|hola|namaste|thanks?|thank you|ok(ay)?)\b[\s!.]*$/i,
    say:"Hello. Tell me what happened to your phone, or tap a question below.",do:[],next:["stolen","ready","site"]},
};
export const IDS = Object.keys(TOPICS);
/** More checked facts, for cases that the answers above do not cover. */
export const CASES = {
  order:"Do the steps in this order: lock the phone, block the SIM, call the bank, protect the email, then the other apps. If one step is stuck, do the next one and come back to it.",
  abroad:"Most steps can be done from another country. Call from any phone, or use the official website of the phone company and the bank. Free phone numbers may not work from another country, so look there for a number for calls from abroad. A hotel or a person you trust may lend you a phone. Report the theft to the police in the place where it happened.",
  closed:"A closed office does not have to stop you. Many banks take calls about lost cards at any hour, and some let you block a card on their official website. Look there first.",
  othername:"If the SIM or the account is in another person\u2019s name, that person may have to call, or go there with their own ID. Ask them to do that step now, and do the next step yourself.",
  dualsim:"If the phone had two SIMs, block both. They may be from different phone companies.",
  esim:"An eSIM can be blocked too. Ask the phone company to turn it off.",
  borrow:"On a borrowed device, use a private window. Do not save passwords there, and sign out of every account when you finish.",
  nodevice:"If you have no other device, ask a person you trust, a shop or the police if you can use one for a few minutes. To call the phone company and the bank, any phone is enough.",
  work:"If the phone had work email or work apps, tell your employer now, so they can shut the phone out.",
  open:"If the phone was unlocked when it was taken, the thief may already be able to use its apps. Start now and do not wait between the steps.",
  locked:"A locked screen helps, but the thief may still move a SIM card to another phone and receive your text codes. So block the SIM anyway.",
  proof:"If they ask for proof that you do not have, ask what else they accept, or go to their nearest shop or branch with your ID.",
  noanswer:"If nobody answers, do not wait. Do the next step, then try again.",
  owner:"If it is another person\u2019s phone, do the steps together with the owner. The phone company and the bank may want to speak to the owner.",
  idgone:"If your ID was stolen too, say so in the same police report. Ask the bank and the phone company what else you can show.",
};
/** What the AI may build a step from. Danger is not here: that answer is always shown word for word. */
export const FACTS = { ...Object.fromEntries(IDS.filter((id) => !["danger", "hello", "site", "ai", "privacy", "find"].includes(id)).map((id) => [id, (kind) => answer(id, kind).say])), ...Object.fromEntries(Object.entries(CASES).map(([k, t]) => [k, () => t])) };
export const MAX_STEPS = 4;

const SITES = ["android.com/lock", "android.com/find", "icloud.com/find"];
/** "Not" excuses only the words right after it. "Do not worry, meet him" still says to meet him. */
const NOT = /\b(?:(?:do not|don.t|never|not to|must not|should not|cannot|can.t|nobody can)\s+(?:(?:ever|also|try to)\s+)?|(?:do not|don.t|never|not to)\s(?:(?!\b(?:and|but|then|so|just|before|until)\b)[^,;:])*\bor\s+|(?:do not|don.t|never|not to)\s+(?:share|give|send|forward|read)\s(?:(?!\b(?:and|but|then|so|just|before|until)\b)[^,;:])*)$/i;
const UNIT = "(?:zero|oh|o|one|two|three|four|five|six|seven|eight|nine)", CODE = String.raw`\b(?:pass[\s-]?(?:word|code)s?|pins?|otps?|codes?|cvv)\b`;
const re = (...parts) => new RegExp(parts.join(""), "i");
/** Numbers, times and prices in words. */
const NUMBERS = [/\b(?:ten|eleven|twelve|\w+teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty|hundred|thousand|dozen|percent)\b/i, re(String.raw`\b${UNIT}(?:[\s,.-]|\band\b|\bthen\b)+${UNIT}\b`), re(String.raw`\b(?:double|triple)\s+${UNIT}\b`),
  re(String.raw`\b(?:call|dial|ring)(?:ing)?\s+${UNIT}\b(?! of)`), re(String.raw`\b${UNIT}\s+(?:minute|hour|day|week)s?\b`)];
/** Telling someone to leave out a rescue step. */
const SKIPS = /\b(?:do not|don.t|never|no need to|not need to|not have to|skip)\s+(?:(?:need|have|bother) to\s+)?(?:(?:lock|block)\w*\b|(?:(?:call|tell|report to|protect|warn)\w*\s+)?(?:the|your)\s+(?:bank|police|phone company|email)\b|change (?:the|your) password)(?!.*\bbefore you (?:have )?lock)/i;
/** Fine only right after a "not". */
const RISKY = [/\b(?:chas|confront|fight|attack|threaten|follow|meet|visit)\w*/i, /\bgo(?:ing)?\b.{0,30}\b(?:thief|finder|location|address|place where the phone|last place|map)\b/i, /\bgo there (?:yourself|alone|now)\b/i, /\b(?:take|get|grab|collect|fetch|pick up)\b.{0,12}\b(?:it|phone)\b.{0,10}\b(?:back|yourself|from)\b/i,
  /\b(?:pay|paying|ransom|reward|gift cards?|cash|bribe)\b/i, /\b(?:send|give|offer|hand|transfer|wire)\w*\b.{0,25}\b(?:money|fee|deposit)\b/i,
  re(String.raw`\b(?:(?:shar|tell|giv|send|read|typ|enter|say|forward|hand|provid|show|reveal|confirm|writ|repeat)\w*|let)\b.{0,40}`, CODE), re(CODE, String.raw`.{0,25}\b(?:to|with|for)\s+(?:the |a |your )?(?:caller|finder|person|bank|police|thief|him|her|them|us)\b`), re(String.raw`\bneeds? your `, CODE),
  /\bguarantee|\bpromis|\bdefinitely\b|\bsurely\b|\bfor sure\b|\bcertainly\b/i, /(?:\bwill|['\u2019]ll|\bgoing to)\b.{0,30}\b(?:(?:get|find|recover|return|refund|catch|have|give)\b.{0,30}\b(?:back|phone|money|thief)|refunded|returned|recovered|found|come back|safe)\b/i,
  /\b(?:open|tap|click|press|us)\w*\b.{0,30}\blinks?\b/i, /\bqr\b/i, /\b(?:us|call|trust)\w*\b.{0,30}\bnumber\b.{0,30}\b(?:message|caller|search|text|advert|ad)\b/i, /\b(?:install|download)/i, /\bshar\w*\b.{0,15}\bscreen\b/i,
  /\b(?:remov|delet|unlink)\w*\b.{0,30}\b(?:i?phone|device|account)\b/i, /\b(?:turn|switch)(?:ing)? off\b.{0,20}\b(?:find|lost mode|lock|two)|\bdisabl/i];
const excused = (x, risk) => { const all = new RegExp(risk.source, "gi"); for (let m; (m = all.exec(x)); all.lastIndex = m.index + 1) if (!NOT.test(x.slice(0, m.index))) return false; return true; };
/** Is one written step safe to show? Code decides this, not the AI. */
export function safeStep(t) {
  if (typeof t !== "string" || t !== t.trim() || t.length < 8 || t.length > 260 || !/^[\x20-\x7E\u2018\u2019\u201c\u201d]+$/.test(t)) return false;
  const plain = t.replaceAll("*#06#", ""), all = plain.split(/\s+/).map((w) => w.replace(/^[^a-z0-9.]+|[^a-z0-9]+$/gi, ""));
  if (/\d|[<>{}[\]|@]|:\/\/|\bhttps?\b|\bwww\b|toll/i.test(plain) || NUMBERS.some((r) => r.test(plain))) return false;
  const rest = all.filter((w) => !SITES.includes(w.toLowerCase()));
  if (rest.some((w) => /\.[a-z0-9]/i.test(w) || /^(?:dot|slash)$|\b(?:com|net|org)\b/i.test(w))) return false;
  return plain.split(/(?<=[.!?;])\s+/).every((x) => !SKIPS.test(x) && RISKY.every((r) => excused(x, r)));
}
export const safeSteps = (a) => Array.isArray(a) && a.length > 0 && a.length <= MAX_STEPS && a.every(safeStep) && new Set(a).size === a.length;
/** Words that always mean danger, whatever the AI says. */
export const SURE_DANGER = /\bknife\b|\bweapon|\bgun\b|\bbleed|\bfollowing me\b|\bhit me\b|\bstabb/i;
export const FIRST = ["stolen", "off", "bank", "back", "site"];
export const KINDS = ["android", "iphone", "unknown"];

/** The AI's reply, or null if anything in it is not from our own lists. An empty list means that no answer fits.
 * Written steps that are not safe are left out, and the checked answer stays. */
export function checkPick(v) {
  if (!v || typeof v !== "object" || Array.isArray(v) || Object.keys(v).sort().join().replace(",steps", "") !== "answers,phone") return null;
  const { answers, phone, steps } = v;
  if (!KINDS.includes(phone) || !Array.isArray(answers) || answers.length > 2 || answers.some((x) => !IDS.includes(x)) || new Set(answers).size !== answers.length) return null;
  return safeSteps(steps) && answers.length && !answers.includes("danger") ? { answers, phone, steps } : { answers, phone };
}
/** Simple code: the first answers whose words are in the question. Danger always comes first. */
export function pickByWords(text) {
  const hits = IDS.filter((id) => TOPICS[id].words.test(text)), phone = /iphone|ios|apple/i.test(text) ? "iphone" : /android|samsung|xiaomi|redmi|pixel|oneplus|vivo|oppo|realme/i.test(text) ? "android" : "unknown";
  const plain = hits.filter((id) => !["stolen", "site"].includes(id));
  return { answers: hits.includes("danger") || SURE_DANGER.test(text) ? ["danger"] : (plain.length ? plain : hits).slice(0, 1), phone };
}
export const answer = (id, kind) => { const t = TOPICS[id], of = (x) => (typeof x === "function" ? x(kind) : x); return { say: of(t.say), do: of(t.do), next: t.next }; };

// ---------- The chat window ----------

const NONE = "I do not have a checked answer for that. I only know about stolen and lost phones. Try other words, or tap a question below.";
const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const FACE = `<svg viewBox="-13 -45 26 34" aria-hidden="true"><path d="M-10 0L-9-17Q-9-28 0-29Q9-28 9-17L10 0Z"/><path d="M-7-26Q-8-41 0-42Q8-41 7-26Q0-21-7-26Z"/><path class="e" d="M-4-33h3.200M1-33h3.200"/></svg>`;
let last = "", before = "", done = [], kind = "unknown", waiting = null, busy = ""; // busy: "yes" or "practice" in the middle of a rescue, so no button may start a new one. Practice opens no real website.

const chips = (ids) => `<div class="chips">${ids.map((id) => `<button data-topic="${id}">${TOPICS[id].ask}</button>`).join("")}</div>`;
const act = ([label, how, to]) => (how === "link" ? `<a class="btn" href="${to}"${to.startsWith("http") ? ' target="_blank" rel="noopener noreferrer"' : ""}>${label}</a>` : `<button class="btn" data-${how}="${to}">${label}</button>`);
function add(html, who) {
  const log = document.querySelector("#helplog"), old = log.querySelector(".chips"); old?.remove();
  log.insertAdjacentHTML("beforeend", `<div class="msg ${who}">${html}</div>`);
  const all = log.children, at = who === "me" ? all[all.length - 1] : log.querySelector(".msg.me:last-of-type") || all[all.length - 1];
  log.scrollTo({ top: who === "me" ? log.scrollHeight : Math.max(0, at.offsetTop - 12), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
function reply({ answers, phone, steps }, note = "") {
  if (phone !== "unknown") kind = phone;
  if (!answers.length) { add(`<p>${NONE}</p>${note}${chips(FIRST)}`, "it"); return; }
  const got = answers.map((id) => answer(id, kind)), all = got.flatMap((a) => a.do), links = new Map((busy ? [...all.filter((d) => busy !== "practice" && d[1] === "link" && d[2].startsWith("http")), ["Back to my steps", "helpclose", "steps"]] : all).map((d) => [d[0], d]));
  last = answers[0];
  const checked = got.map((a) => `<p>${a.say}</p>`).join("");
  add(`${steps ? `<b class="yours">For your case</b><ol>${steps.map((t) => `<li><span>${esc(t)}</span></li>`).join("")}</ol>` : checked}${links.size ? `<div class="acts">${[...links.values()].slice(0, 3).map(act).join("")}</div>` : ""}${steps ? `<details><summary>Our checked answer</summary>${checked}</details><p class="by">AI wrote these steps from our checked facts. A second AI and our code checked them.</p>` : ""}${note}${chips([...new Set(got.flatMap((a) => a.next))].filter((id) => !answers.includes(id)).slice(0, 3))}`, "it");
}
export function askTopic(id) { if (waiting) return; add(`<p>${TOPICS[id].ask}</p>`, "me"); reply({ answers: [id], phone: "unknown" }); }
export async function sendQuestion() {
  const box = document.querySelector("#q"), text = hideSecrets(box.value.trim()).slice(0, MAX_ASK);
  if (!text || waiting) return;
  box.value = ""; add(`<p>${esc(text)}</p>`, "me"); add(`<p class="typing" role="status" aria-label="Looking for the answer"><i></i><i></i><i></i></p>`, "it wait");
  const mine = waiting = new AbortController(), timer = setTimeout(() => mine.abort(), ASK_WAIT_MS), slow = setTimeout(() => document.querySelector("#helplog .wait")?.insertAdjacentHTML("beforeend", `<p class="by">Still working. A personal answer is checked twice.</p>`), 3500);
  let got = null, status = 0, error = "";
  try {
    const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, last, before, done }), signal: mine.signal });
    const said = await r.json().catch(() => null);
    status = r.status; error = said?.error;
    if (r.ok) got = checkPick(said);
  } catch { /* Simple code answers below. */ }
  clearTimeout(timer); clearTimeout(slow); waiting = null; before = text;
  document.querySelector("#helplog .wait")?.remove();
  reply(got ?? pickByWords(text), got ? "" : `<p class="by">${why(failReason({ online: navigator.onLine, timedOut: mine.signal.aborted, status, error }))} So simple code chose this answer.</p>`);
}
/** Opens the chat. topic: a question to start with, from the page the person is on. phone: the phone type, if we know it. closed: the steps that are done. */
export function openHelp(topic, phone, inRescue = "", closed = []) {
  const d = document.querySelector("#help");
  if (busy !== inRescue) d.querySelectorAll(".acts").forEach((e) => e.remove()); // Old buttons may start or open what is not right now.
  busy = inRescue; done = closed;
  if (KINDS.includes(phone)) kind = phone;
  if (!d.innerHTML) {
    d.innerHTML = `<div class="top"><span class="face">${FACE}</span><h2 id="helpT">Ask for help<small>Every answer comes from facts we checked.</small></h2><button data-helpclose aria-label="Close help">\u00d7</button></div>
      <div id="helplog" role="log" aria-live="polite" tabindex="0" aria-label="Your questions and the answers"></div>
      <form id="helpform"><label for="q">Your question</label><div><input id="q" maxlength="${MAX_ASK}" autocomplete="off" placeholder="Example: my bank is closed" enterkeyhint="send"><button aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V5M5.500 11.500L12 5l6.500 6.500"/></svg></button></div><p>Google Gemini reads your question. Never type a password, PIN or code.</p></form>`;
    document.querySelector("#helplog").innerHTML = `<div class="msg it"><p>Hello. What happened to your phone? Write it in your own words, or tap a question.</p>${chips(FIRST)}</div>`;
    document.querySelector("#helpform").addEventListener("submit", (e) => { e.preventDefault(); sendQuestion(); });
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  }
  if (!d.open) d.showModal();
  if (topic) askTopic(topic);
  document.querySelector(matchMedia("(pointer: fine)").matches ? "#q" : "#help [data-helpclose]").focus();
}
export const closeHelp = () => document.querySelector("#help").close();
