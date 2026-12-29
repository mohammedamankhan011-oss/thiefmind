/* The helper: a person asks in their own words and gets an answer that was written and checked before.
   The AI only chooses which answers fit. It never writes one, so it cannot invent a phone number, a website or a rule.
   If the AI is off or busy, simple code chooses by looking for words. Questions stay in this page until it is closed. */
import { hideSecrets } from "./check.js";
import { failReason, why } from "./story.js";

export const MAX_ASK = 300;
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
    say:"You set it up before a theft, on an Android phone. One or two people you trust get a private link. They see nothing until you tell them the PIN. Then they see the phone\u2019s last place and can give it to the police. This part is a beta. It is not yet tested on a real phone.",do:[FIND],next:["back","ready","privacy"]},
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
    say:"Google Gemini reads your message. When a step fails, a Thief agent guesses what the thief tries next, and a Guardian agent makes a new plan. Normal code checks that plan. In this chat, the AI only picks which of our checked answers fits. It never writes one.",do:[["Try a practice rescue","start","practice"]],next:["privacy","site"]},
  privacy:{ask:"Is this safe and free?",when:"privacy, what is saved, cost, accounts or whether to trust the website",words:/privacy|safe to|\bfree\b|cost|price|account needed|trust you|\bdata\b/i,
    say:"It is free and needs no account. Before anything goes to the AI, we hide long numbers and what looks like a code or password, but we can miss some. We do not save your questions. Never type a password, a PIN or a bank number here.",do:[],next:["ai","site"]},
  hello:{ask:"Hello",when:"only a greeting or thanks, with no question",words:/^\s*(hi|hey|hello|hola|namaste|thanks?|thank you|ok(ay)?)\b[\s!.]*$/i,
    say:"Hello. Tell me what happened to your phone, or tap a question below.",do:[],next:["stolen","ready","site"]},
};
export const IDS = Object.keys(TOPICS);
export const FIRST = ["stolen", "off", "bank", "back", "site"];
export const KINDS = ["android", "iphone", "unknown"];

/** The AI's reply, or null if anything in it is not from our own lists. An empty list means that no answer fits. */
export function checkPick(v) {
  if (!v || typeof v !== "object" || Array.isArray(v) || Object.keys(v).sort().join() !== "answers,phone") return null;
  const { answers, phone } = v;
  if (!KINDS.includes(phone) || !Array.isArray(answers) || answers.length > 2 || answers.some((x) => !IDS.includes(x)) || new Set(answers).size !== answers.length) return null;
  return { answers, phone };
}
/** Simple code: the first answers whose words are in the question. Danger always comes first. */
export function pickByWords(text) {
  const hits = IDS.filter((id) => TOPICS[id].words.test(text)), phone = /iphone|ios|apple/i.test(text) ? "iphone" : /android|samsung|xiaomi|redmi|pixel|oneplus|vivo|oppo|realme/i.test(text) ? "android" : "unknown";
  const plain = hits.filter((id) => !["stolen", "site"].includes(id));
  return { answers: hits.includes("danger") ? ["danger"] : (plain.length ? plain : hits).slice(0, 1), phone };
}
export const answer = (id, kind) => { const t = TOPICS[id], of = (x) => (typeof x === "function" ? x(kind) : x); return { say: of(t.say), do: of(t.do), next: t.next }; };

// ---------- The chat window ----------

const NONE = "I do not have a checked answer for that. I only know about stolen and lost phones. Try other words, or tap a question below.";
const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const FACE = `<svg viewBox="-13 -45 26 34" aria-hidden="true"><path d="M-10 0L-9-17Q-9-28 0-29Q9-28 9-17L10 0Z"/><path d="M-7-26Q-8-41 0-42Q8-41 7-26Q0-21-7-26Z"/><path class="e" d="M-4-33h3.200M1-33h3.200"/></svg>`;
let last = "", kind = "unknown", waiting = null, busy = ""; // busy: "yes" or "practice" in the middle of a rescue, so no button may start a new one. Practice opens no real website.

const chips = (ids) => `<div class="chips">${ids.map((id) => `<button data-topic="${id}">${TOPICS[id].ask}</button>`).join("")}</div>`;
const act = ([label, how, to]) => (how === "link" ? `<a class="btn" href="${to}"${to.startsWith("http") ? ' target="_blank" rel="noopener noreferrer"' : ""}>${label}</a>` : `<button class="btn" data-${how}="${to}">${label}</button>`);
function add(html, who) {
  const log = document.querySelector("#helplog"), old = log.querySelector(".chips"); old?.remove();
  log.insertAdjacentHTML("beforeend", `<div class="msg ${who}">${html}</div>`);
  const all = log.children, at = who === "me" ? all[all.length - 1] : log.querySelector(".msg.me:last-of-type") || all[all.length - 1];
  log.scrollTo({ top: who === "me" ? log.scrollHeight : Math.max(0, at.offsetTop - 12), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
function reply({ answers, phone }, note = "") {
  if (phone !== "unknown") kind = phone;
  if (!answers.length) { add(`<p>${NONE}</p>${note}${chips(FIRST)}`, "it"); return; }
  const got = answers.map((id) => answer(id, kind)), all = got.flatMap((a) => a.do), links = new Map((busy ? [...all.filter((d) => busy !== "practice" && d[1] === "link" && d[2].startsWith("http")), ["Back to my steps", "helpclose", "steps"]] : all).map((d) => [d[0], d]));
  last = answers[0];
  add(`${got.map((a) => `<p>${a.say}</p>`).join("")}${links.size ? `<div class="acts">${[...links.values()].slice(0, 3).map(act).join("")}</div>` : ""}${note}${chips([...new Set(got.flatMap((a) => a.next))].filter((id) => !answers.includes(id)).slice(0, 3))}`, "it");
}
export function askTopic(id) { if (waiting) return; add(`<p>${TOPICS[id].ask}</p>`, "me"); reply({ answers: [id], phone: "unknown" }); }
export async function sendQuestion() {
  const box = document.querySelector("#q"), text = hideSecrets(box.value.trim()).slice(0, MAX_ASK);
  if (!text || waiting) return;
  box.value = ""; add(`<p>${esc(text)}</p>`, "me"); add(`<p class="typing" role="status" aria-label="Looking for the answer"><i></i><i></i><i></i></p>`, "it wait");
  const mine = waiting = new AbortController(), timer = setTimeout(() => mine.abort(), 8000);
  let got = null, status = 0, error = "";
  try {
    const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, last }), signal: mine.signal });
    const said = await r.json().catch(() => null);
    status = r.status; error = said?.error;
    if (r.ok) got = checkPick(said);
  } catch { /* Simple code answers below. */ }
  clearTimeout(timer); waiting = null;
  document.querySelector("#helplog .wait")?.remove();
  reply(got ?? pickByWords(text), got ? "" : `<p class="by">${why(failReason({ online: navigator.onLine, timedOut: mine.signal.aborted, status, error }))} So simple code chose this answer.</p>`);
}
/** Opens the chat. topic: a question to start with, from the page the person is on. phone: the phone type, if we know it. */
export function openHelp(topic, phone, inRescue = "") {
  const d = document.querySelector("#help");
  if (busy !== inRescue) d.querySelectorAll(".acts").forEach((e) => e.remove()); // Old buttons may start or open what is not right now.
  busy = inRescue;
  if (KINDS.includes(phone)) kind = phone;
  if (!d.innerHTML) {
    d.innerHTML = `<div class="top"><span class="face">${FACE}</span><h2 id="helpT">Ask for help<small>AI finds the answer. We checked every one.</small></h2><button data-helpclose aria-label="Close help">\u00d7</button></div>
      <div id="helplog" role="log" aria-live="polite" tabindex="0" aria-label="Your questions and the answers"></div>
      <form id="helpform"><label for="q">Your question</label><div><input id="q" maxlength="${MAX_ASK}" autocomplete="off" placeholder="Example: my phone is off" enterkeyhint="send"><button aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V5M5.500 11.500L12 5l6.500 6.500"/></svg></button></div><p>Google Gemini reads your question. Never type a password, PIN or code.</p></form>`;
    document.querySelector("#helplog").innerHTML = `<div class="msg it"><p>Hello. What happened to your phone? Write it in your own words, or tap a question.</p>${chips(FIRST)}</div>`;
    document.querySelector("#helpform").addEventListener("submit", (e) => { e.preventDefault(); sendQuestion(); });
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  }
  if (!d.open) d.showModal();
  if (topic) askTopic(topic);
  document.querySelector(matchMedia("(pointer: fine)").matches ? "#q" : "#help [data-helpclose]").focus();
}
export const closeHelp = () => document.querySelector("#help").close();
