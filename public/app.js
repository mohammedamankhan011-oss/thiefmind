/* ThiefMind: help after a phone is stolen. Built from design/option-c.html.
   Progress stays in this browser tab, so a reload does not lose it.
   "Answer 3 questions instead" sends nothing. Otherwise "What happened?" is sent once, and after a step fails, the state of the rescue.
   The AI can fill in answers and choose the order of moves. Every word, link and piece of advice is written here. */
import { MAX_TEXT, checkAnswer, hideSecrets, readMessage } from "./check.js";
import { ASKS, FIELD, ORDER, failReason, fillIn, fresh, keep, newStory, pick, prepDone as doorReady, prepList as listFor, tick, why as whyCode } from "./story.js";
import { beats, more, menu, openHome, openPart, showDay } from "./home.js";
import { MOVES, PROBLEMS, checkGuardian, codePlan, codeTarget, movesFor, openJobs, readProblem } from "./moves.js";
import { askTopic, closeHelp, openHelp } from "./help.js";
import { playIntro, wantsIntro } from "./intro.js";
import { ANSWERS, QUESTIONS, cardHTML, doorOf, drillState, failedWords, gaps, guessPlace, newDrill, nextQuestion, placeHTML, question } from "./drill.js";
const $ = (q) => document.querySelector(q);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ICON = {
  chat:'<path d="M4 5h16v11h-9l-5 4v-4H4z"/><path d="M8 9.500h8M8 12.500h5"/>', pin:'<path d="M12 21s7-6.300 7-11.500a7 7 0 0 0-14 0C5 14.700 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>',
  phone:'<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18.5h2"/>',
  sim:'<path d="M6 3h8l4 4v14H6z"/><rect x="9" y="11" width="6" height="6"/>',
  bank:'<path d="M3 9.5L12 4l9 5.5zM5.5 10v7M10 10v7M14 10v7M18.5 10v7M3 20h18"/>',
  email:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7.5l9 6.5 9-6.5"/>',
  apps:'<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
  unlock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 7.5-2"/>',
  back:'<path d="M15 5l-7 7 7 7"/>', check:'<path d="M5 13l5 5 9-11"/>', open:'<circle cx="12" cy="12" r="8.5"/><path d="M12 8v4.5M12 16h.01"/>',
  family:'<circle cx="8.5" cy="8" r="3.5"/><path d="M2.5 20c0-4 2.5-6.5 6-6.5s6 2.5 6 6.5M15.5 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14c2.5.8 4 3 4 6"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>', call:'<path d="M5 3h4l2 5-2.5 2a12 12 0 0 0 5.5 5.5l2-2.5 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  play:'<path d="M7 4.5l12 7.5-12 7.5z"/>', pause:'<path d="M8 5v14M16 5v14"/>',
  out:'<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>', clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>', help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 16.8h.01"/>',
};
const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

/* ---------- What we remember ---------- */
const LABEL = {phone:"Phone",sim:"SIM",bank:"Bank",email:"Email",apps:"Other apps"};
const JOB = {phone:"Lock the phone",sim:"Block the SIM",bank:"Call the bank",email:"Protect the email",apps:"Protect other apps"};
const SAFE = {phone:"Phone locked",sim:"SIM blocked",bank:"Bank told",email:"Email protected",apps:"Other apps protected"};
/** A lock that waits for the phone to come online is not a locked phone, so we never call it that. */
const safe = (i) => s.via[i] === "lock_wait" ? "Lock sent, waiting for the phone" : SAFE[i];
const closed = (i) => s.done[i] === "yes" && s.via[i] !== "lock_wait";
const asked = /^#help=([a-z,]+)&phone=(android|iphone)$/.exec(location.hash), askedJobs = ORDER.filter(i => asked?.[1].split(",").includes(i));
const helpLink = askedJobs.length ? {jobs:askedJobs,kind:asked[2]} : null;
let badLink = !helpLink && /^#help=/.test(location.hash);
/** The family page has its own memory, so it never mixes with a rescue in the same tab. PAGE keeps it open after a reload. */
const MINE = "thiefmind-c", HELPER = "thiefmind-helper", PAGE = "thiefmind-page";
let onHelp = !!helpLink;
try {
  if (helpLink) sessionStorage.setItem(PAGE, "helper");
  else if (location.hash && !badLink) onHelp = sessionStorage.getItem(PAGE) === "helper";
  else sessionStorage.removeItem(PAGE);
} catch {}
const KEY = onHelp ? HELPER : MINE;
let s = fresh();
try { s = {...s,...JSON.parse(sessionStorage.getItem(KEY) || "{}")}; } catch {}
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
if (helpLink) {
  const { jobs, kind } = helpLink;
  if (!s.helper || s.helper.join() !== jobs.join()) s = {...fresh(),helper:jobs,kind};
  save();
}
const mine = () => s.helper || ORDER.filter(i => !s.family.includes(i));
const state = () => ({kind:s.kind,lock:s.lock || "unknown",jobs:mine(),done:ORDER.filter(i => s.done[i] === "yes"),tried:s.tried});
/** The plan as it stands: the agents' moves that still make sense, then code's own for the rest. */
function plan() {
  const st = state(), open = openJobs(st).filter(i => !s.done[i]), code = codePlan(st);
  const kept = s.plan.filter((m, n) => open.includes(MOVES[m].job) && movesFor(st, MOVES[m].job).includes(m) && s.plan.indexOf(m) === n);
  const all = [...kept, ...code.filter(m => open.includes(MOVES[m].job) && !kept.some(k => MOVES[k].job === MOVES[m].job))];
  return all.sort((a, b) => (MOVES[b].job === s.now) - (MOVES[a].job === s.now));
}
const move = () => plan()[0] || "";
const nextJob = () => MOVES[move()]?.job || "";
const now = nextJob;
const ready = () => s.kind && s.lock && s.ago;
const my = () => s.helper ? "their" : "your";

/* ---------- The rescue steps. Each one has a second way, used after "It didn't work". ---------- */
const OPEN = (site) => ({label:`Open ${site}`,url:`https://${site}`,ico:"out"});
const stolen = () => s.helper ? "I am calling for someone in my family. Their phone was stolen." : "My phone was stolen.";
const since = () => ({now:"in the last few minutes",hour:"within the last hour",today:"earlier today",before:"yesterday or before"})[s.ago] || "";
const their = () => s.helper ? "their" : "my";
const simWords = () => `${stolen()} Please block the SIM card now, and stop anyone from moving ${their()} number to a new SIM.`;
const bankWords = () => `${stolen()} It was taken ${since() || "recently"}. Please block ${their()} cards and mobile banking, and check for payments since then.${s.done.sim === "yes" ? "" : ` ${s.helper ? "Their" : "My"} SIM may still work, so please do not trust text codes.`}`;
const TEXT_CODES = () => s.done.sim === "yes" ? "" : " Do not use text codes. The thief may see them.";
/** The words for every move in moves.js. */
const STEPS = {
  lock_wait:() => ({t:"Let the lock wait",b:`Did you send the lock on the page? Then it waits, and works when the phone is online again. Tap Done and go on.`,act:OPEN(s.kind === "iphone" ? "icloud.com/find" : "android.com/find")}),
  lock_number:() => ({t:`Lock ${my()} phone`,b:`Type ${my()} phone number on Google\u2019s page. Do this before you block the SIM. It needs a working SIM.`,act:OPEN("android.com/lock")}),
  lock_account:() => ({t:s.tried.length ? "Lock it another way" : `Lock ${my()} phone`,b:`Sign in with ${my()} Google account. Choose the phone, then tap \u201cMark as lost\u201d.`,act:OPEN("android.com/find")}),
  lock_signed_in:() => ({t:"Use a device that is signed in",b:`Find a computer or tablet that already uses ${my()} Google account. Open this page there and tap \u201cMark as lost\u201d.`,act:OPEN("android.com/find")}),
  lost_web:() => ({t:`Lock ${my()} iPhone`,b:s.helper ? "On your Apple device, open the Find My app and tap Devices. Choose their iPhone and turn on Lost Mode. Not in the list? Let them sign in on this page, in a private window. If it asks for a code, tap \u201cFind Devices\u201d." : "Sign in and choose the iPhone. Turn on Lost Mode. If it asks for a code, tap \u201cFind Devices\u201d instead.",act:OPEN("icloud.com/find")}),
  lost_family:() => ({t:"Try a family iPhone",b:"Open the Find My app on it, or use this link there. Choose the lost iPhone and turn on Lost Mode.",act:OPEN("icloud.com/find")}),
  sim_call:() => ({t:`Block ${my()} SIM`,b:(s.done.phone === "no" ? "The phone may still be open, so this matters now. " : "This stops calls and text codes. ") + "Call the phone company. Find its number on its official website.",act:{label:"See what to say",sheet:"sim",ico:"call"}}),
  sim_online:() => ({t:"Block the SIM online",b:"Use the chat or account page on the phone company\u2019s official website.",act:{label:"See what to say",sheet:"sim",ico:"call"}}),
  sim_shop:() => ({t:"Go to the phone shop",b:"Go to the phone company\u2019s nearest shop with ID. Ask for a new SIM too, so codes come to you again.",act:{label:"See what to say",sheet:"sim",ico:"call"}}),
  bank_call:() => ({t:`Call ${my()} bank`,b:"Ask them to block the cards and mobile banking. We will show you the words to say.",act:{label:"See what to say",go:"bank",ico:"call"}}),
  bank_online:() => ({t:"Block the cards online",b:"Open the bank\u2019s official website on this device. Look for \u201cblock card\u201d or \u201clost card\u201d. Do not save the password here.",act:{label:"See what to say",go:"bank",ico:"call"}}),
  bank_branch:() => ({t:"Go to the bank",b:"Go to the nearest branch with ID. Say \u201cstolen phone\u201d first.",act:{label:"See what to say",go:"bank",ico:"call"}}),
  email_password:() => ({t:`Protect ${my()} email`,b:`Change the password on the email\u2019s own website. Then sign the stolen phone out.${TEXT_CODES()}`,act:{label:"Show me how",sheet:"email",ico:"email"}}),
  email_device:() => ({t:"Use a device that is signed in",b:`Find a computer or tablet where ${my()} email is already open. Change the password there and sign the stolen phone out.`,act:{label:"Show me how",sheet:"email",ico:"email"}}),
  email_recover:() => ({t:"Recover the email",b:"On the email\u2019s sign-in page, tap \u201cForgot password\u201d. Choose a backup email, not a text message.",act:{label:"Show me how",sheet:"recover",ico:"email"}}),
  apps_password:() => ({t:"Protect other apps",b:`Start with payment apps. Then do chats, photos and social media.${s.done.email === "yes" ? "" : " The email may still be open, so check these today."}`,act:{label:"Show me the list",sheet:"apps",ico:"apps"}}),
  apps_help:() => ({t:"Ask each app for help",b:"Open the app\u2019s official website. Look for \u201cHelp\u201d, then \u201cstolen phone\u201d or \u201chacked account\u201d.",act:{label:"Show me the list",sheet:"apps",ico:"apps"}}),
};
const WRONG = {offline:"The phone is off or has no internet",no_signin:"I can\u2019t sign in",not_setup:"The page said no",no_answer:"Nobody answered",needs_proof:"They want ID I don\u2019t have",code_lost:"The code goes to the stolen phone",locked_out:"The password doesn\u2019t work",other:"Something else"};
/** Why the plan looks like this. Written by code from facts, so it can never be an AI invention. */
function why() {
  const last = s.tried.at(-1), first = nextJob();
  if (!last || !first) return "";
  const job = MOVES[last.move].job, name = LABEL[job].toLowerCase();
  if (s.done[job] === "no") return `We have no other way for the ${name} now. It stays on your list. Do this next.`;
  if (first === job) return last.problem === "offline" ? "The phone is offline, so the lock has to wait." : "That way did not work. Here is another way.";
  if (last.problem === "code_lost" && first === "sim") return "Codes go to the stolen phone, so block the SIM first.";
  if (last.problem === "no_answer") return `Don\u2019t lose time waiting. Do this now, then we go back to the ${name}.`;
  return s.target === first ? `The thief may try this next, so we moved it up. Then we go back to the ${name}.` : `Do this first. Then we go back to the ${name}.`;
}
/** A safety rule the Guardian broke, in plain words. */
const reason = (r) => {
  const [,no] = r.match(/^(\w+) is not possible now/) || [], [,job,n] = r.match(/^Use exactly one move for (\w+), not (\d+)/) || [], [,wait] = r.match(/^Nobody answered for (\w+)/) || [];
  const step = (j) => j === "sim" ? "SIM" : LABEL[j].toLowerCase();
  return MOVES[no] ? `\u201c${STEPS[no]().t}\u201d cannot work now.` : job ? `The ${step(job)} step ${n === "0" ? "is missing" : "is there more than once"}.` : wait ? `Nobody answered at the ${step(wait)} step, so do another step first.` : r.replace("before email", "before the email step").replace("before apps", "before the other apps step");
};
const row = (ico, title, text) => `<li>${icon(ico)}<span>${title}<small>${text}</small></span></li>`;
const list = (a) => `<ol>${a.map(x => `<li><span>${x}</span></li>`).join("")}</ol>`;
const words = (t) => `<div class="say"><b>Say this</b><p>${esc(t)}</p><button data-copy="${esc(t)}">${icon("copy")}<span>Copy</span></button></div>`;
/** Who did what in the agents' loop. memory is safe text. */
function howRows(h, memory) {
  const ai = (x) => x === "ai" ? "AI" : "Code", sent = h.rejected || [], titles = (p) => p.map(m => STEPS[m]().t).join(" \u2192 ");
  return `${row("clock", "Memory", memory)}
    ${row("open", `Thief agent (${ai(h.thiefBy)})`, `Its guess: the thief tries the ${LABEL[h.target].toLowerCase()} next.`)}
    ${sent.map((r, n) => row("lock", `Guardian agent (AI), plan ${n + 1}`, esc(titles(r.plan)) || "An empty plan.") + row("open", "Safety check (Code): sent back", esc(r.broken.slice(0, 2).map(reason).join(" ")))).join("")}
    ${row("lock", `Guardian agent (${ai(h.planBy)})${sent.length && h.planBy === "ai" ? `, plan ${sent.length + 1}` : ""}`, h.planBy === "ai" ? sent.length ? "It fixed the plan." : "It remembered what failed and wrote a new plan." : sent.length ? "The AI did not give a safe plan, so code made it." : `${whyCode(h.failed)} So code made the plan.`)}
    ${row("check", "Safety check (Code): passed", "This plan follows every rule.")}`;
}
const SHEETS = {
  sim:() => ["Call the phone company",words(simWords()) + `<p class="mute">They may check who you are. Never read out a code that came by text.</p>`],
  email:() => ["Protect the email",list(["Open a private window in this browser.","Type the email\u2019s web address yourself.","Change the password there. Never type it on this page.","Open the security page. Sign out every device you do not have."])],
  recover:() => ["Recover the email",list(["Go to the email\u2019s own sign-in page.","Tap \u201cForgot password\u201d.","Choose a backup email or a trusted device.","If nothing works, tell the bank not to trust that email."])],
  apps:() => ["Do these in order",list(["Payment and shopping apps","Chat apps. Warn friends not to send money.","Photos and cloud storage","Social media","Saved passwords"]) + "<p class=\"mute\">On each official website, change the password and sign out the stolen phone.</p>"],
  practice:(label) => ["This is practice",`<p>In a real emergency, this button would do this: <b>${esc(label)}</b>.</p><p>${document.body.dataset.screen === "finish" ? "Close this to go back." : "Close this, then tap Done."}</p>`],
  how:() => ["How we changed the plan",`<ul class="rows">${howRows(s.how, `What failed so far: ${s.tried.map(x => `${STEPS[x.move]().t} (${WRONG[x.problem].toLowerCase()})`).map(esc).join(", ")}.`)}</ul>
    <h3>Your plan now</h3>${list(plan().map(m => esc(STEPS[m]().t)))}`],
  call:() => ["Find the right number","<p>Look on the back of the card, or on the bank\u2019s official website.</p><p>Do not use a number from a message, an advert or a search result.</p>"],
};
function sheet(name, label) {
  const [t,b] = SHEETS[name](label), d = $("#sheet");
  d.innerHTML = `<div class="in"><h2 id="sheetT">${t}</h2>${b}<button class="btn two" data-close>Close</button></div>`;
  d.showModal(); d.scrollTop = 0; // Focus goes to Close, which can scroll a long sheet to its end.
}

/* ---------- A house at night. Every lit window is a way in for the thief. Closed shutters mean that part is safe. ---------- */
const FLOOR = [204,148,92], ROOM = {phone:[0,-1],sim:[0,1],bank:[1,-1],email:[1,1],apps:[2,0]};
/** Other houses in the street: x, width, height, and which small windows are lit. They are only a background. */
const STREET = [[-640,120,46,"00"],[-505,92,62,"10"],[-398,130,40,"00"],[-252,84,58,"01"],[-156,112,44,"00"],[356,96,110,"0100"],[468,128,78,"0010"],[612,90,134,"010010"],[718,140,90,"1000"]];
const STARS = [[-330,-120,1.1],[-280,-40,.8],[-232,-150,.9],[-196,20,.7],[-150,-76,1.1],[-108,-20,.7],[-70,-128,.8],[-34,-52,1],[6,-96,.7],[22,14,.8],[58,-40,1],[96,-140,.8],[118,-16,.7],[176,-70,1],[214,-120,.7],[246,-28,.8],[338,-64,1],[352,40,.7],[392,-120,.8],[430,-10,1]];
const houseSVG = () => {
  const slats = (x, y, w, n) => Array.from({length:n}, (_, k) => `M${x} ${y + k * 7}h${w}`).join("");
  const rooms = ORDER.map(i => {
    const [f,d] = ROOM[i], y = FLOOR[f];
    if (!d) return `<g class="room" data-r="${i}"><path class="box" d="M160 23L268 88H52Z"/><path class="slat" d="M137 38h46M118 50h84M98 62h124M78 74h164"/><svg class="ic" x="117" y="60" width="23" height="23" viewBox="0 0 24 24">${ICON.apps}</svg><svg class="lk" x="117" y="59" width="23" height="23" viewBox="0 0 24 24">${ICON.lock}</svg><text x="146" y="78">Apps</text></g>`;
    const x = d < 0 ? 24 : 184;
    return `<g class="room" data-r="${i}"><rect class="box" x="${x+2}" y="${y-51}" width="108" height="46" rx="2"/><path class="slat" d="${slats(x+6, y-44, 100, 6)}"/><svg class="ic" x="${x+11}" y="${y-40}" width="24" height="24" viewBox="0 0 24 24">${ICON[i]}</svg><svg class="lk" x="${x+11}" y="${y-41}" width="24" height="24" viewBox="0 0 24 24">${ICON.lock}</svg><text x="${x+42}" y="${y-22}">${LABEL[i]}</text></g>`;
  }).join("");
  const stairs = [0,1].map(f => `<path d="M${f ? 178 : 142} ${FLOOR[f]}${Array.from({length:7},() => `v-8h${f ? -5 : 5}`).join("")}" fill="none" stroke="#3f7f88" stroke-width="1.6"/>`).join("");
  const street = STREET.map(([x,w,h,lit]) => `<path d="M${x} 204v-${h}l${w/2}-26l${w/2} 26v${h}z" fill="#123f49"/>${[...lit].map((v, n) => `<rect x="${x + w * (n % 2 ? .62 : .22)}" y="${204 - h + 14 + Math.floor(n / 2) * 30}" width="${w * .16}" height="13" fill="${v === "1" ? "#b98f4a" : "#1c5560"}"${v === "1" && x < 0 ? ' class="far"' : ""}/>`).join("")}`).join("");
  return `<svg viewBox="-12 -6 344 214" role="img" aria-label="A house at night with five rooms. A lit room is open to the thief. A closed room is safe.">
    <defs><linearGradient id="lampG" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffdf9e"/><stop offset="1" stop-color="#ffc258"/></linearGradient><radialGradient id="glowG"><stop stop-color="#ffc258" stop-opacity=".34"/><stop offset="1" stop-color="#ffc258" stop-opacity="0"/></radialGradient><radialGradient id="moonG"><stop stop-color="#dcebea" stop-opacity=".3"/><stop offset="1" stop-color="#dcebea" stop-opacity="0"/></radialGradient><mask id="moonM"><rect x="260" y="-30" width="80" height="80" fill="#fff"/><circle cx="293" cy="5" r="11.5" fill="#000"/></mask></defs>
    <g fill="#dcebea">${STARS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" opacity="${r > .9 ? .8 : .45}"/>`).join("")}</g><circle cx="300" cy="10" r="46" fill="url(#moonG)"/><circle cx="300" cy="10" r="13" fill="#dcebea" mask="url(#moonM)"/>${street}<ellipse id="glow" cx="160" cy="132" rx="235" ry="150" fill="url(#glowG)"/>
    <path d="M-2000 203.5h4000v900h-4000z" fill="#071f26"/><path d="M-2000 204h4000" stroke="#2d6670" stroke-width="1.5"/>
    <path d="M232 6h20v48h-20z" fill="#1d5560"/><path d="M16 204V94L160 8L304 94V204Z" fill="#1d5560"/><path d="M136 92h48v112h-48z" fill="#0f3942"/>${stairs}${rooms}<path id="mark" d=""/>
    <path d="M160-5L324 95L315 107L160 12L5 107L-4 95Z" fill="#dcebea"/>
    <g id="person"><path d="M-10 0L-9-17Q-9-28 0-29Q9-28 9-17L10 0H3.5L1-11h-2L-3.500 0Z"/><path d="M-7-26Q-8-41 0-42Q8-41 7-26Q0-21-7-26Z"/><path class="eyes" d="M-4-33h3.200"/><path class="eyes" d="M1-33h3.200"/></g></svg>`;
};
/** The door the thief is most likely to try next: the Thief agent's guess, or code's. */
const target = () => s.helper ? now() : s.target && s.done[s.target] !== "yes" ? s.target : codeTarget({...state(),jobs:ORDER});
const THREAT = {phone:"The thief may try to open the phone next.",sim:() => `The thief may try ${my()} SIM next.`,bank:() => `The thief may try ${my()} bank next.`,email:() => `The thief may try ${my()} email next.`,apps:() => `The thief may try ${my()} other apps next.`};
/** Puts the thief beside a room, outside the house (""), or walking away ("gone"). */
function movePerson(at) {
  const p = !at ? [-1,204] : at === "gone" ? [330,204] : at === "apps" ? [160,148] : [ROOM[at][1] < 0 ? 149 : 171, FLOOR[ROOM[at][0]]];
  $("#person").style.transform = `translate(${p[0]}px,${p[1]}px)`;
}
function drawPrep() {
  const next = ORDER.find(i => !prepDone(i));
  for (const i of ORDER) $(`[data-r=${i}]`).setAttribute("class", `room ${prepDone(i) ? "safe" : ""}`);
  movePerson(""); $("#person").style.opacity = 1; $("#mark").setAttribute("d", "");
  $("#line").textContent = next ? "Close every door before a thief comes." : "Every door is closed.";
  $(".steps").innerHTML = ORDER.map(i => `<li class="${prepDone(i) ? "safe" : ""}">${LABEL[i]}<small>${prepDone(i) ? "Ready" : "Not yet"}</small></li>`).join("");
}
function drawDrill() {
  // A finished drill that is opened again shows its first page, so the house starts again too.
  const d = document.body.dataset.screen === "drill" && s.drill && !nextQuestion(s.drill) ? null : s.drill, q = d ? nextQuestion(d) : QUESTIONS[0], open = d ? gaps(d).map(g => doorOf(g.id)).filter(Boolean) : [], at = q ? d ? doorOf(q) : "" : open[0] || "";
  const shut = (i) => d?.a[QUESTIONS.find(x => doorOf(x) === i)] === "yes";
  for (const i of ORDER) $(`[data-r=${i}]`).setAttribute("class", `room ${shut(i) ? "safe" : ""} ${at === i ? "next" : ""}`);
  movePerson(at || (q || open.length ? "" : "gone")); $("#person").style.opacity = q || open.length ? 1 : .25; $("#mark").setAttribute("d", "");
  $("#line").textContent = q ? "Put your phone face down." : open.length ? "The lit rooms are where you get stuck." : "Every door is closed.";
  $(".steps").innerHTML = ORDER.map(i => `<li class="${shut(i) ? "safe" : ""}">${LABEL[i]}<small>${shut(i) ? "Ready" : open.includes(i) ? "Stuck" : "Not asked"}</small></li>`).join("");
}
function drawSide() {
  if (document.body.dataset.screen === "ready") return drawPrep();
  if (["drill","drilled"].includes(document.body.dataset.screen)) return drawDrill();
  const home = document.body.dataset.screen === "home" || !(ready() || s.helper), t = home ? "" : target(), left = ORDER.filter(i => !closed(i));
  for (const i of ORDER) $(`[data-r=${i}]`).setAttribute("class", `room ${!home && closed(i) ? "safe" : ""} ${t === i ? "next" : ""} ${s.family.includes(i) ? "help" : ""}`);
  movePerson(home ? "" : t || "gone"); $("#person").style.opacity = !home && !t ? .25 : 1;
  const [f,side] = ROOM[t] || [];
  $("#mark").setAttribute("d", !t ? "" : side ? `M${side < 0 ? 26 : 186} ${FLOOR[f]-51}h108v46h-108z` : "M160 23L268 88H52Z");
  const w = THREAT[t], line = home ? "Close the doors before the thief gets in." : !left.length ? "Every door is closed." : typeof w === "function" ? w() : w || "Watch for the phone to come online.";
  if ($("#line").textContent !== line) $("#line").textContent = line;
  const cur = now(), on = document.body.dataset.screen === "rescue" || document.body.dataset.screen === "bank";
  $(".steps").innerHTML = ORDER.map(i => `<li class="${closed(i) ? "safe" : on && i === cur ? "now" : ""}">${LABEL[i]}<small>${closed(i) ? "Safe" : s.done[i] === "yes" ? "Lock sent" : s.done[i] === "no" ? "Still open" : s.family.includes(i) || (s.helper && !s.helper.includes(i)) ? "Family" : on && i === cur ? "Now" : "Waiting"}</small></li>`).join("");
}

/* ---------- Reading the message with AI. If anything goes wrong, the 3 questions still work. ---------- */
const WAIT_MS = 8000, PLAN_WAIT_MS = 10_500; // A little longer than the server.
let reading = null;
const stopReading = () => { reading?.abort(); reading = null; };
function byHand(note, noAI = false) { stopReading(); s = newStory(s); s.noAI = noAI; s.ai = null; s.qs = [...ASKS]; s.note = note; go("ask1"); }
/** Asks our own server. got is the checked answer, or null. failed is the true reason if there is none. */
async function askServer(path, body, signal, check) {
  let status = 0, error = "";
  try {
    const r = await fetch(path, {method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),signal});
    const reply = await r.json().catch((e) => { if (signal.aborted) throw e; return null; });
    status = r.status; error = reply?.error;
    const got = r.ok ? check(reply) : null;
    if (got) return { got, failed:"" };
  } catch {}
  return { got:null, failed:failReason({online:navigator.onLine,timedOut:signal.aborted,status,error}) };
}
async function read() {
  if (reading) return;
  s = newStory(s);
  const text = hideSecrets(s.text.trim()).slice(0, MAX_TEXT);
  if (!text) return byHand("");
  s.noAI = false;
  if (s.ai?.text === s.text && !s.byCode) return go("understood");
  const mine = reading = new AbortController(), timer = setTimeout(() => mine.abort(), WAIT_MS);
  $("[data-read]").disabled = $("#text").disabled = true; $("[data-read]").textContent = "Reading your message\u2026";
  const { got, failed } = await askServer("/api/understand", {text}, mine.signal, checkAnswer);
  clearTimeout(timer);
  if (reading !== mine) return; // The person skipped or went back.
  reading = null;
  // If the AI did not answer, code reads what it can. The page says why, and the person checks it.
  s.byCode = failed;
  if (!fillIn(s, got || readMessage(text))) return byHand(`${failed ? whyCode(failed) : "Your message did not say enough."} Please answer 3 short questions.`);
  go("understood");
}

/* ---------- A step failed: the agents change the plan. If they can't, code does. ---------- */
const useAI = () => !s.noAI && !s.helper;
let planning = null;
async function replan(problem, note = "") {
  if (planning || !MOVES[s.failing]) return;
  remember();
  const job = MOVES[s.failing].job;
  s.tried.push({move:s.failing,problem}); s.now = ""; s.failing = "";
  const st = state();
  let got = null, left = false, failed = s.helper ? "helper" : s.noAI ? "skipped" : "none";
  if (useAI() && openJobs(st).length) {
    const mine = planning = new AbortController(), timer = setTimeout(() => mine.abort(), PLAN_WAIT_MS);
    $("main").innerHTML = `<h1 tabindex="-1">Changing your plan\u2026</h1><p>Two AI agents are checking what the thief may do and what you can do now.</p><div class="end"><button class="btn two" data-nowait>Don\u2019t wait</button></div>`;
    $("main h1").focus({preventScroll:true}); $("#top").innerHTML = "<span></span><span></span><span></span>";
    ({ got, failed } = await askServer("/api/guardian", {state:st,note:hideSecrets(note.trim()).slice(0, 200)}, mine.signal, (v) => checkGuardian(v, st)));
    left = mine.signal.reason === "left";
    if (left || mine.signal.reason === "nowait") failed = "nowait";
    clearTimeout(timer); planning = null;
  }
  got ||= {target:codeTarget(st),problem,plan:codePlan(st),thiefBy:"code",planBy:"code",fixes:0};
  got.failed = failed || (got.planBy === "code" ? "busy" : "");
  if (got.planBy === "code" && got.problem === "other" && note) got.problem = readProblem(job, note);
  s.tried.at(-1).problem = got.problem;
  if (got.planBy === "code") got.plan = codePlan(state());
  s.plan = got.plan; s.target = got.target; s.how = got;
  if (!openJobs(state()).includes(job)) s.done[job] = "no";
  if (left) show(); else go(nextJob() ? "rescue" : "finish");
}

/* ---------- The theft drill: the same agents plan the rescue this person would need. ---------- */
let drilling = null;
async function planDrill() {
  const d = s.drill, { state:st, note } = drillState(d);
  if (d.how || drilling?.d === d || !st.tried.length) return;
  drilling?.stop.abort(); // The answers changed, so the older plan is no use.
  const mine = new AbortController(), timer = setTimeout(() => mine.abort(), PLAN_WAIT_MS);
  drilling = {d,stop:mine};
  const { got, failed } = await askServer("/api/guardian", {state:st,note}, mine.signal, (v) => checkGuardian(v, st));
  clearTimeout(timer);
  if (drilling?.d === d) drilling = null;
  if (s.drill !== d) return; // A new drill has started.
  d.how = got || {target:codeTarget(st),plan:codePlan(st),thiefBy:"code",planBy:"code",fixes:0};
  d.how.failed = failed || "busy"; save();
  if (document.body.dataset.screen === "drilled") { $("#drillplan").innerHTML = drillPlan(); $("#card").innerHTML = cardHTML(drillMoves()); }
}
const drillMoves = () => (s.drill.how?.plan || codePlan(drillState(s.drill).state)).map(m => `<b>${LABEL[MOVES[m].job]}:</b> ${esc(STEPS[m]().t)}`);
function drillPlan() {
  const d = s.drill, stuck = failedWords(d);
  if (!stuck.length) return "<p>No step of the rescue would fail, so the normal plan works for you.</p>";
  if (!d.how) return `<p role="status">Two AI agents are planning a rescue around these gaps\u2026</p>`;
  return `<p>${d.how.planBy === "ai" ? "Two AI agents looked at where you get stuck, and code checked their plan. This rescue avoids those steps." : `${whyCode(d.how.failed)} So code made this plan. It avoids the steps where you get stuck.`}</p><ol class="nums">${drillMoves().map(t => `<li>${t}</li>`).join("")}</ol>
    <details><summary>How the agents decided</summary><ul class="rows">${howRows(d.how, esc(stuck.join(" ")))}</ul></details>`;
}
const place = () => s.place ?? guessPlace(navigator.language);
/** In a practice rescue, the official pages do not really open. */
const whereHTML = () => { const all = placeHTML(place(), icon); return s.practice && document.body.dataset.screen === "finish" ? all.replace(/<a class="btn two"[^>]*>(.*?)<\/a>/g, `<button class="btn two" data-sheet="practice">$1</button>`) : all; };

/* ---------- Screens ---------- */
const ASK = {
  ask1:{q:"Which phone was stolen?",a:[["android","Android","Samsung, Google, Xiaomi and most others","phone"],["iphone","iPhone","Made by Apple","phone"]]},
  ask2:{q:"Was it open or locked?",a:[["open","Open","The screen was on and in use","unlock"],["locked","Locked","The screen was off or locked","lock"],["unknown","I\u2019m not sure","","help"]]},
  ask3:{q:"How long ago?",a:[["now","Just now","","clock"],["hour","Less than an hour ago","","clock"],["today","Earlier today","","clock"],["before","Yesterday or before","","clock"]]},
};
const HELP = {android:["Google\u2019s help page","https://support.google.com/android/answer/15146908"],iphone:["Apple\u2019s help page","https://support.apple.com/guide/personal-safety/ips93055ab1a/web"]};
const prepKind = () => s.prepKind || (/iPhone|iPad/.test(navigator.userAgent) ? "iphone" : "android");
const prepList = () => listFor(prepKind()), prepDone = (job) => doorReady(s, prepKind(), job);
const BACK = {drill:"home",drilled:"drill",ready:"home",tell:"home",understood:"tell",bank:"rescue",family:"rescue",finish:"rescue",wrong:"rescue"};
/** The doors in the person's order for Two futures: what is done, then what is planned. null if there is no plan yet. */
const myOrder = () => ready() ? [...new Set([...Object.keys(s.done).filter(i => s.done[i] === "yes"), ...plan().map(m => MOVES[m].job)])] : null;
let stopFutures = null;
function showFutures() {
  let left = false; stopFutures = () => { left = true; };
  import("./futures.js").then(({ openFutures }) => {
    if (left) return;
    stopFutures = openFutures($("main"), {lock:s.lock,order:myOrder(),icons:ICON,icon}); $("main h1").focus({preventScroll:true});
  }, () => { if (!left) $("main").innerHTML = `<h1 tabindex="-1">Two futures</h1><p role="alert">This page could not load. Check the internet, then reload the page.</p>`; });
}
const start = () => s.ai ? "understood" : "tell";
const afterAsk = (id) => s.qs.includes(id) ? s.qs[s.qs.indexOf(id) + 1] || "rescue" : start();
const beforeAsk = (id) => s.qs[s.qs.indexOf(id) - 1] || start();
const answer = (id) => ASK[id].a.find(([v]) => v === s[FIELD[id]])?.[1] || "";
const ABOUT = {ask1:["Phone type","phone"],ask2:["When it was taken","lock"],ask3:["How long ago","clock"]};
const SCREEN = {
  futures:() => `<h1 tabindex="-1">Two futures</h1><p>Loading\u2026</p>`,
  home:() => s.helper ? `<h1 tabindex="-1">Your family needs your help</h1><p>A phone was stolen. You have ${s.helper.length} ${s.helper.length > 1 ? "steps" : "step"} to do: ${s.helper.map(i => LABEL[i].toLowerCase()).join(", ")}.</p><div class="end"><button class="btn main" data-go="rescue">Start helping</button><p class="mute">We never ask for passwords, PINs or codes.</p></div>`
    : `<div class="hero">${badLink ? `<div class="note" role="alert">This family link does not work. Ask your family to send it again.</div>` : ""}<h1 tabindex="-1">Phone stolen? Let\u2019s stop the thief.</h1><p>Get somewhere safe first. Do not follow the thief.</p><div class="end"><button class="btn main" data-start="real">My phone is stolen<small>Get help now, one step at a time</small></button><button class="btn two before" data-go="drill">I still have my phone<small>See if you are ready, in 1 minute</small></button><div class="duo"><a class="btn two" href="/find.html">${icon("pin")}Find my phone</a><button class="btn two" data-help="">${icon("chat")}Ask the AI</button></div><p class="ai">Free, no account. If a step fails, two AI agents change your plan. One of them thinks like the thief.</p><button class="btn txt" data-start="practice">Just looking? Try a practice rescue</button></div></div>${beats()}`,
  drill:() => {
    const d = s.drill, id = d && nextQuestion(d);
    if (!id) return `<h1 tabindex="-1">Your phone was just stolen</h1><p>Not really. This is a drill, like a fire drill. Put your phone face down and do not touch it. If you are reading this on it, just pretend.</p><p>Six quick questions show where you would get stuck.</p>
      <div class="choice">${[["android","Android","Samsung, Google, Xiaomi and most others"],["iphone","iPhone","Made by Apple"]].map(([v,t,h]) => `<button data-drill="${v}">${icon("phone")}<div>${t}<span>${h}</span></div></button>`).join("")}</div>
      <p class="mute">At the end, Google Gemini gets your phone type and which steps failed. Nothing else is sent.</p>`;
    const { q, a } = question(id, d.kind);
    return `<p class="mute">${QUESTIONS.indexOf(id) + 1} of ${QUESTIONS.length}</p><h1 tabindex="-1">${q}</h1><div class="choice">${a.map(([v,t,h]) => `<button data-answer="${v}">${icon(v === "yes" ? "check" : v === "no" ? "open" : "help")}<div>${t}${h ? `<span>${h}</span>` : ""}</div></button>`).join("")}</div>`; },
  drilled:() => { const g = gaps(s.drill); return `<h1 tabindex="-1">${g.length ? `You would get stuck ${g.length === 1 ? "once" : `${g.length} times`}` : "You would get through this"}</h1>
    ${g.length ? `<section class="sect"><h2>Fix ${g.length === 1 ? "this" : "these"} tonight</h2><p>Start with the first one. Tap it to see how.</p><div class="fixes">${g.map((x, n) => `<details${n ? "" : " open"}><summary>${x.fix}</summary><p>${x.stuck} ${x.how}</p>${x.link ? `<a href="${x.link[1]}" target="_blank" rel="noopener noreferrer">Open ${x.link[0]}</a>` : ""}</details>`).join("")}</div></section>` : "<p>You answered yes to all six. Check once that each answer is really true.</p>"}
    <section class="sect"><h2>If it happened tonight</h2><div id="drillplan" aria-live="polite">${drillPlan()}</div></section>
    <section class="sect"><h2>Keep these for later</h2><div class="fixes">
      ${s.drill.kind === "android" ? `<details><summary>Let someone you trust find your phone</summary><p>If it is stolen, they can see its last place on a map. They need a private link and a PIN from you. Beta: not yet tested on a real phone.</p><a href="/find.html">Set up Find my phone</a></details>` : ""}
      <details id="paper"><summary>A paper card that no thief can take</summary><p>Print it or copy it by hand. Fill it in, keep it at home, and give a photo of it to someone you trust.</p><div id="card">${cardHTML(drillMoves())}</div><button class="btn two" data-print>Print the card</button></details>
      <details><summary>How to block a stolen phone in your country</summary><p>Tracking often stops when the phone is switched off. The IMEI is what still links a found phone to you. We cannot promise that yours comes back.</p><div id="where" class="sect">${placeHTML(place(), icon)}</div></details></div></section>
    <div class="end"><button class="btn" data-go="ready">See the full Get ready list</button><button class="btn txt" data-start="practice">Practise a whole rescue</button></div>`; },
  ready:() => { const k = prepKind(), all = prepList(), n = all.filter(p => s.prep.includes(p[0])).length; return `<h1 tabindex="-1">Get ready before a theft</h1><p>Do these now, while you still have your phone. Together they close every door.</p><button class="btn two" data-go="drill">Not sure where to start? Take the theft drill</button>
    <div class="who" role="group" aria-label="Your phone">${[["android","Android"],["iphone","iPhone"]].map(([v,t]) => `<button data-prepkind="${v}" aria-pressed="${k === v}">${t}</button>`).join("")}</div>
    <p class="mute" role="status">${n === all.length ? "All done. Every door is closed." : `${n} of ${all.length} done`}</p>
    <ul class="rows prep">${all.map(([id,job,t,b]) => `<li>${icon(s.prep.includes(id) ? "check" : job)}<span>${t}<small>${b}</small></span><button data-prep="${id}" aria-pressed="${s.prep.includes(id)}" aria-label="Done: ${t}">Done</button></li>`).join("")}</ul>
    ${k === "android" ? `<section class="sect"><h2>Find my phone</h2><p>If your phone is stolen, people you trust can see its last place on a map. They need a private link and a PIN from you.</p><p class="mute">Beta: not yet tested on a real phone.</p><a class="btn two" href="/find.html">Set up Find my phone</a></section>` : `<section class="sect"><h2>Find my phone</h2><p>A person in your Apple family can find your iPhone and lock it. It takes a few minutes to set up.</p><a class="btn two" href="/find.html">Set up Find my phone</a></section>`}
    <button class="btn two" data-go="futures">See why it helps: Two futures</button>
    <a class="btn two" href="${HELP[k][1]}" target="_blank" rel="noopener noreferrer">Open ${HELP[k][0]}${icon("out")}</a>
    <p class="mute">Menus can look different on some phones. Search Settings for \u201ctheft\u201d if you cannot find one. We cannot check your settings. Your ticks stay in this tab.</p>`; },
  tell:() => `<h1 tabindex="-1">What happened?</h1><label for="text">Tell us what happened<textarea id="text" rows="4" maxlength="600" placeholder="Example: A man on a bike took my phone from my hand at the bus stop.">${esc(s.text)}</textarea></label>
    <div class="note"><b>Google Gemini, an AI, reads your message.</b> Never type a password, PIN, code or account number here. We also use it for your police complaint.</div><div class="end"><button class="btn" data-read aria-live="polite">Next</button><button class="btn two" data-skip>Answer 3 questions instead</button></div>`,
  understood:() => { const known = ASKS.filter(id => !s.qs.includes(id)); return `<h1 tabindex="-1">Here is what I understood</h1>${s.byCode ? `<div class="note">${whyCode(s.byCode)} Simple code read your message, so please check it carefully.</div>` : ""}
    ${known.length ? `<p>Is this right? Change anything that is wrong.</p><ul class="rows">${known.map(id => `<li>${icon(ABOUT[id][1])}<span>${answer(id)}<small>${ABOUT[id][0]}</small></span><button data-go="${id}" aria-label="Change: ${ABOUT[id][0]}">Change</button></li>`).join("")}</ul>` : ""}
    ${s.ai.done.length ? `<section class="sect"><h2>Did you already do this?</h2><p class="mute">Tap Yes only if you are sure. If not, the step stays on your list.</p><ul class="rows">${s.ai.done.map(i => `<li>${icon(i)}<span>${SAFE[i]}</span><div class="who" role="group" aria-label="${SAFE[i]}?">${["yes","no"].map(v => `<button data-claim="${i}" data-did="${v}" aria-pressed="${s.ai.said[i] === v}">${v === "yes" ? "Yes" : "No"}</button>`).join("")}</div></li>`).join("")}</ul></section>` : ""}
    ${s.kind === "iphone" || s.practice ? "" : `<p class="mute">Did you set up Find my phone? Tell your trusted person the PIN now.</p>`}
    <div class="end">${s.qs.length ? `<p class="mute">${s.qs.length > 1 ? `Next, ${s.qs.length} short questions.` : "Next, one short question."}</p>` : ""}<button class="btn" data-go="${s.qs[0] || "rescue"}">Next</button></div>`; },
  bank:() => `<h1 tabindex="-1">Call ${my()} bank</h1><button class="btn" data-sheet="call">${icon("call")}Find the bank\u2019s number</button>${words(bankWords())}<div class="pair"><button class="btn two" data-done="bank">${icon("check")}Done</button><button class="btn two" data-fail="bank">It didn\u2019t work</button></div>`,
  wrong:() => { const list = PROBLEMS[MOVES[s.failing].job].filter(p => p !== "other" || !useAI()); return `<h1 tabindex="-1">What went wrong?</h1><div class="choice">${list.map(p => `<button data-wrong="${p}">${icon("open")}<div>${WRONG[p]}</div></button>`).join("")}</div>
    ${useAI() ? `<label for="note">Or tell us in your words<textarea id="note" rows="2" maxlength="200"></textarea></label><p class="mute">Google Gemini reads this to change your plan. Never type a password, PIN or code.</p><button class="btn two" data-other>Change my plan</button>` : ""}`; },
  family:() => { const left = ORDER.filter(i => !s.done[i]); return `<h1 tabindex="-1">Share the steps</h1><p>Choose who does each step. Then send one link to your family.</p>
    <ul class="rows">${left.map(i => `<li>${icon(i)}<span>${JOB[i]}${i === "sim" && !s.done.phone ? "<small>After the phone is locked</small>" : i === "phone" ? "<small>You do this first</small>" : ""}</span>${i === "phone" || (i === "sim" && !s.done.phone) ? "" : `<div class="who" role="group" aria-label="Who will ${JOB[i].toLowerCase()}?"><button data-who="me" data-i="${i}" aria-pressed="${!s.family.includes(i)}">Me</button><button data-who="family" data-i="${i}" aria-pressed="${s.family.includes(i)}">Family</button></div>`}</li>`).join("") || "<li><span>No steps are left to share.</span></li>"}</ul>
    <p class="mute">The link holds only the step names and the phone type. Ask your family to call you when they finish.</p><div class="end"><button class="btn" data-share>${icon("family")}<span>Share link</span></button><button class="btn two" data-go="${nextJob() ? "rescue" : "finish"}">Back to my steps</button></div>`; },
  finish:() => {
    const ids = s.helper || ORDER, ok = ids.filter(i => s.done[i] === "yes"), fam = ids.filter(i => s.family.includes(i) && !s.done[i]), open = ids.filter(i => s.done[i] !== "yes" && !fam.includes(i));
    return `<h1 tabindex="-1">${open.length || fam.length ? "You did well. Here is what is left." : "You did well. Your main steps are done."}</h1>
    <section class="sect"><h2>What you marked as done</h2><ul class="rows">${ok.map(i => `<li>${icon("check")}<span>${safe(i)}</span></li>`).join("") || "<li><span>Nothing yet.</span></li>"}</ul></section>
    ${open.length ? `<section class="sect"><h2>What is still open</h2><ul class="rows">${open.map(i => `<li class="open">${icon("open")}<span>${JOB[i]}</span><button data-retry="${i}">Try again</button></li>`).join("")}</ul></section>` : ""}
    ${fam.length ? `<section class="sect"><h2>With your family</h2><ul class="rows">${fam.map(i => `<li class="open">${icon("family")}<span>${JOB[i]}</span><button data-famdone="${i}">Done</button></li>`).join("")}</ul></section>` : ""}
    ${s.helper ? `<section class="sect"><h2>Tell your family</h2>${words(`I helped with the stolen phone. Done: ${ok.map(i => safe(i)).join(", ") || "nothing yet"}. Still open: ${open.map(i => LABEL[i]).join(", ") || "nothing"}.`).replace("Say this","Send this")}</section>`
      : `<section class="sect"><h2>Your police complaint</h2><label for="complaint"><span class="mute" style="font-weight:450">Fill in the blank lines on the police form, not here.${told() === s.text.trim() ? "" : " <b>We hid private numbers and codes. Please check the text.</b>"}</span><textarea id="complaint" rows="13">${esc(complaint())}</textarea></label><button class="btn" data-copyfrom="complaint">${icon("copy")}<span>Copy complaint</span></button></section>`}
    ${s.helper ? "" : `<section class="sect"><h2>Block the phone itself</h2><p>Blocking the SIM does not block the phone. The IMEI does, and it links a found phone to you.</p><div id="where" class="sect">${whereHTML()}</div></section>`}
    <div class="note">Do not open links that say your phone was found. Never share a code.</div>
    ${s.helper ? "" : `<section class="sect"><h2>What if nobody had acted?</h2><button class="btn two" data-go="futures">See two futures</button></section>`}
    <section class="sect"><h2>Before you give this phone back</h2><p>Sign out of every account you opened. Then clear this page.</p><button class="btn two" data-clear>Clear this page</button></section>`; },
};
/** The person's words, without anything that looks private. */
const told = () => hideSecrets(s.text.trim());
function complaint() {
  const d = new Date(s.at || Date.now()), day = d.toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"}), time = d.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});
  const ok = ORDER.filter(i => s.done[i] === "yes");
  return `To the police,\n\nI want to report a stolen phone.\n\nName: ____________\nPlace: ____________\nWhen: ${s.ago === "before" ? `before ${day} (add the date and time)` : s.ago === "today" ? `${day}, before ${time}` : `${({now:"just before",hour:"in the hour before"})[s.ago] || "before"} ${time}, ${day}`}\nPhone: ${s.kind === "iphone" ? "iPhone" : "Android"}, model ____________\nIMEI (on the box or receipt): ____________\n\nWhat happened: ${told() || "____________"}\n\nThe phone was ${({open:"unlocked",locked:"locked"})[s.lock] || "possibly unlocked"} when it was taken.\nWhat I have done: ${ok.map(i => i === "sim" ? safe(i) : safe(i).toLowerCase()).join(", ") || "nothing yet"}.\n\nPlease give me a complaint number for my bank.`;
}
const askHTML = (id) => { const a = ASK[id], n = s.qs.indexOf(id); return `${s.note && n === 0 ? `<div class="note">${s.note}</div>` : ""}<p class="mute">${n < 0 ? "Change your answer" : `Question ${n + 1} of ${s.qs.length}`}</p><h1 tabindex="-1">${a.q}</h1><div class="choice">${a.a.map(([v,t,h,ic]) => `<button data-pick="${v}" aria-pressed="${s[FIELD[id]] === v}">${icon(ic)}<div>${t}${h ? `<span>${h}</span>` : ""}</div></button>`).join("")}</div>`; };
/** Pages that are not part of a rescue. */
const AWAY = ["home","drill","drilled","ready","futures"];
/** "yes" or "practice" if a button in the chat could wipe what the person did in a rescue. */
function midRescue() {
  const at = document.body.dataset.screen, away = AWAY.includes(at);
  if (away && (s.practice || !(s.helper || ready() && (at !== "home" || now())))) return "";
  return s.practice ? "practice" : "yes";
}
/** The helper answer for each step. */
const HELP_FOR = {phone:"lock",sim:"sim",bank:"bank",email:"email",apps:"apps"};
function stepHTML() {
  const m = move(), id = MOVES[m].job, x = STEPS[m](), a = x.act, because = s.how ? why() : "";
  const attr = a.url ? (s.practice ? `data-sheet="practice"` : "") : a.go ? `data-go="${a.go}"` : `data-sheet="${a.sheet}"`;
  const big = a.url && !s.practice ? `<a class="btn" href="${a.url}" target="_blank" rel="noopener noreferrer">${a.label}${icon(a.ico)}</a>` : `<button class="btn" ${attr}>${icon(a.ico)}${a.label}</button>`;
  return `${because ? `<div class="note">${because} <button class="link" data-sheet="how">How we decided</button></div>` : s.practice && useAI() && !s.tried.length ? `<div class="note">Practice tip: tap \u201cIt didn\u2019t work\u201d to see the two AI agents change the plan.</div>` : ""}<h1 tabindex="-1">${x.t}</h1><p>${x.b}</p>${big}<div class="pair"><button class="btn two" data-done="${id}">${icon("check")}Done</button><button class="btn two" data-fail="${id}">It didn\u2019t work</button></div><button class="link ask" data-help="${HELP_FOR[id]}">I need help with this step</button>`;
}
function drawTop(screen) {
  const list = mine(), n = Math.min(list.length, list.filter(i => s.done[i]).length + 1), tag = s.practice && screen !== "home" ? "Practice" : "";
  const left = screen === "home" ? '<span class="name">ThiefMind</span>' : `<button data-back>${icon("back")}Back</button>`;
  const mid = screen === "rescue" ? `${tag ? "Practice: " : "Step "}${n} of ${list.length}` : tag;
  $("#top").innerHTML = `${left}<span class="mid">${mid}</span>${screen === "rescue" && !s.helper ? `<button class="r" data-go="family">${icon("family")}Family</button>` : landing(screen) ? `<nav class="r" aria-label="Pages"><button data-how>How it works</button>${menu()}<button data-help="">Help</button></nav>` : screen === "rescue" ? "<span></span>" : `<button class="r" data-help="">${icon("chat")}Help</button>`}`;
}
/** The full home page. A family helper gets only the short one. */
const landing = (screen) => screen === "home" && !s.helper;
let stopHome = null;
function show() {
  // The person left the waiting page. Stop waiting, so a late plan cannot change what they do next. replan then calls show again.
  if (planning) return planning.abort("left");
  let screen = location.hash.slice(1) || "home";
  if (!SCREEN[screen] && !ASK[screen] && screen !== "rescue") screen = "home";
  if (["rescue","bank","family","finish","wrong"].includes(screen) && !(s.helper ? s.kind : ready())) screen = "home";
  if (["futures","drill","drilled"].includes(screen) && s.helper) screen = "home";
  if (screen === "drilled" && !(s.drill && !nextQuestion(s.drill))) screen = "drill";
  if (screen === "understood" && !s.ai) screen = "tell";
  if (screen === "wrong" && !MOVES[s.failing]) screen = "rescue";
  if (screen === "bank" && now() !== "bank") screen = "rescue";
  if (screen !== "tell") stopReading();
  stopFutures?.(); stopFutures = null; stopHome?.(); stopHome = null;
  if (screen === "rescue" && !now()) { location.replace("#finish"); return; }
  const same = document.body.dataset.screen === screen;
  document.body.dataset.screen = screen; drawTop(screen);
  $("main").innerHTML = screen === "rescue" ? `<div id="step" class="fade" aria-live="polite">${stepHTML()}</div>` : ASK[screen] ? askHTML(screen) : SCREEN[screen]();
  const c = $("#complaint"); if (c) c.style.height = c.scrollHeight + 6 + "px";
  if (screen === "futures") showFutures();
  if (screen === "drilled") planDrill();
  document.body.toggleAttribute("data-landing", landing(screen));
  const rest = $("#more"); rest.hidden = !landing(screen);
  if (landing(screen) && !rest.innerHTML) rest.innerHTML = more(icon);
  drawSide(); save();
  if (!same) scrollTo(0,0);
  if (landing(screen)) stopHome = openHome(movePerson);
  if (screen !== "home") $("main h1").focus({preventScroll:true});
}
const go = (x) => { if (location.hash === "#" + x) show(); else location.hash = x; };
const remember = () => s.past.push(JSON.stringify({done:s.done,via:s.via,now:s.now,tried:s.tried,plan:s.plan,target:s.target,how:s.how}));
function settle(id) { s.via[id] = move(); s.done[id] = "yes"; s.now = s.target = ""; s.how = null; go(nextJob() ? "rescue" : "finish"); }
async function copy(text, button) {
  let ok = true;
  try { await navigator.clipboard.writeText(text); } catch {
    const t = document.createElement("textarea"); t.value = text; t.style.cssText = "position:fixed;opacity:0"; (button.closest("dialog") || document.body).append(t); t.select(); ok = document.execCommand("copy"); t.remove();
  }
  const l = button.querySelector("span"), old = button.dataset.was || (button.dataset.was = l.textContent);
  l.textContent = ok ? "Copied" : "Select the text to copy it"; setTimeout(() => { l.textContent = old; }, 2500);
}
let lastTap = -1000;
document.addEventListener("click", (e) => {
  if (e.target.closest("#intro")) lastTap = e.timeStamp; // The tap that ends the opening counts as a first tap.
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if ("help" in d) return openHelp(d.help, s.kind, midRescue(), ORDER.filter(closed));
  if (d.topic) return askTopic(d.topic);
  if ("helpclose" in d) { closeHelp(); if (d.helpclose === "steps" && AWAY.includes(document.body.dataset.screen)) go("rescue"); return; }
  if (b.form?.id === "helpform") return; // The form sends the question itself.
  if ($("#help").open) closeHelp(); // A button in the chat opens a page of the website.
  // The second tap of a double tap must not press a button on the next screen. Keyboard clicks have detail 0.
  if (["start","go","back","pick","read","skip","wrong","other","done","fail","retry","famdone","drill","answer"].some(k => k in d)) {
    if (e.detail && e.timeStamp - lastTap < 500) return;
    if (e.detail) lastTap = e.timeStamp;
  }
  if (d.start) { badLink = false; s = {...fresh(),practice:d.start === "practice",at:Date.now(),...keep(s)}; if (s.practice) s.text = "A man on a bike grabbed my Samsung 20 minutes ago while I was using the map."; go("tell"); }
  else if (d.go) { if (d.go === "futures") s.from = document.body.dataset.screen; go(d.go); }
  else if ("back" in d) {
    const at = document.body.dataset.screen;
    // On the rescue screen, Back undoes the last answer.
    if (at === "futures") go(s.from || "home");
    else if (s.drill && (at === "drilled" || at === "drill" && nextQuestion(s.drill))) {
      // Back takes away the last answer, or the phone type.
      const last = QUESTIONS.findLast(id => s.drill.a[id]);
      s.drill = last ? {...s.drill,a:Object.fromEntries(Object.entries(s.drill.a).filter(([id]) => id !== last)),how:null} : null;
      scrollTo(0,0); go("drill");
    }
    else if (at === "rescue" && s.past.length) { Object.assign(s, JSON.parse(s.past.pop())); show(); }
    else if (at === "finish" && s.past.length) { Object.assign(s, JSON.parse(s.past.pop())); go(now() ? "rescue" : "family"); }
    else if (at === "finish" && !now()) go(s.helper ? "home" : s.qs.at(-1) || start());
    else go(at === "rescue" ? (s.helper ? "home" : s.qs.at(-1) || start()) : ASK[at] ? beforeAsk(at) : BACK[at] === "rescue" && !now() ? "finish" : BACK[at] || "home");
  }
  else if (d.pick) {
    const id = document.body.dataset.screen; pick(s, id, d.pick); go(afterAsk(id)); }
  else if (d.drill) { s.drill = newDrill(d.drill); scrollTo(0,0); show(); }
  else if (ANSWERS.includes(d.answer)) { s.drill.a[nextQuestion(s.drill)] = d.answer; scrollTo(0,0); go(nextQuestion(s.drill) ? "drill" : "drilled"); }
  else if ("print" in d) print();
  else if ("how" in d) $(".beats").scrollIntoView();
  else if (d.sec) openPart(d.sec);
  else if ("read" in d) read();
  else if ("skip" in d) byHand("", true);
  else if (d.wrong) replan(d.wrong);
  else if ("other" in d) replan("other", $("#note").value);
  else if ("nowait" in d) planning?.abort("nowait");
  else if (d.claim) { if (d.did === "yes") s.done[d.claim] = "yes"; else delete s.done[d.claim]; s.ai.said[d.claim] = d.did; show(); $(`[data-claim=${d.claim}][data-did=${d.did}]`).focus(); }
  else if (d.done) { remember(); settle(d.done); }
  else if (d.fail) { s.failing = move(); go("wrong"); }
  else if (d.retry) { remember(); delete s.done[d.retry]; s.tried = s.tried.filter(x => MOVES[x.move].job !== d.retry); s.how = null; s.family = s.family.filter(x => x !== d.retry); s.now = d.retry; go("rescue"); }
  else if (d.famdone) { s.done[d.famdone] = "yes"; show(); }
  else if (d.who) { s.family = s.family.filter(x => x !== d.i); if (d.who === "family") s.family.push(d.i); s.now = ""; show(); $(`[data-i=${d.i}][data-who=${d.who}]`).focus(); }
  else if (d.prep) { tick(s, d.prep); show(); $(`[data-prep=${d.prep}]`).focus({preventScroll:true}); }
  else if (d.prepkind) { s.prepKind = d.prepkind; show(); $(`[data-prepkind=${d.prepkind}]`).focus({preventScroll:true}); }
  else if (d.day) showDay(d.day);
  else if (d.sheet) sheet(d.sheet, b.textContent.trim());
  else if ("share" in d) share(b);
  else if (d.copy) copy(d.copy, b);
  else if (d.copyfrom) copy($("#" + d.copyfrom).value, b);
  else if ("close" in d) $("#sheet").close();
  else if ("clear" in d) { s = fresh(); try { for (const k of [MINE, HELPER, PAGE]) sessionStorage.removeItem(k); } catch {} location.replace(location.pathname); }
});
function share(b) {
  const jobs = ORDER.filter(i => s.family.includes(i) && !s.done[i]), l = b.querySelector("span");
  if (!jobs.length) { l.textContent = "Choose a step for family first"; setTimeout(() => { l.textContent = "Share link"; }, 2500); return; }
  const url = `${location.href.split("#")[0]}#help=${jobs.join(",")}&phone=${s.kind}`;
  if (navigator.share && location.protocol.startsWith("http")) navigator.share({title:"Help with a stolen phone",text:"My phone was stolen. Please do these steps for me.",url}).catch(() => {});
  else copy(url, b).then(() => { if (l.textContent === "Copied") l.textContent = "Link copied"; });
}
document.addEventListener("change", (e) => { if (e.target.id !== "place") return; s.place = e.target.value; save(); $("#where").innerHTML = whereHTML(); $("#place").focus({preventScroll:true}); });
document.addEventListener("input", (e) => { if (e.target.id === "text") { s.text = e.target.value; save(); } });
$(".pic").innerHTML = houseSVG();
if (helpLink || badLink) history.replaceState(null,"","#home");
// A closed section prints nothing, so the browser's own print command needs the card open.
addEventListener("beforeprint", () => { const p = $("#paper"); if (p) p.open = true; });
addEventListener("hashchange", () => /^#help=/.test(location.hash) ? location.reload() : show());
show();
if (landing(document.body.dataset.screen) && !badLink && scrollY === 0 && wantsIntro()) playIntro();
