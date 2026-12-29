/* The home page below the first screen. It explains ThiefMind to a person who has time to read.
   "My phone is stolen" stays on the first screen, so a person in a hurry never has to scroll.
   Every number here is from README.md. Nothing is sent, and no AI is used. */
import { ORDER } from "./story.js";
import { question } from "./drill.js";

const BEATS = [
  ["", "Every lit window is a way in", "Your phone leads to your SIM, your bank, your email and your apps. We help you close them in the right order."],
  ["phone", "Lock the phone", "Google and Apple let you lock it from another device. We open the right page for your phone."],
  ["sim", "Block the SIM", "Many codes come by text. Once the SIM is blocked, the thief stops getting them."],
  ["bank", "Call the bank", "You get the exact words to say, so you do not have to think."],
  ["email", "Protect the email", "An open email can reset your other passwords. We show how to shut the thief out."],
  ["apps", "Close the rest", "Payment apps first, then chats, photos and social media. Now there is nowhere left to go."],
];
export const beats = () => `<ol class="beats" aria-label="How ThiefMind helps after a theft">${BEATS.map(([i, t, b], n) => `<li class="beat" data-beat="${n}"><h2>${t}</h2><p>${b}</p></li>`).join("")}</ol>`;

/** 100 small windows. The lit ones are the average loss. */
function windows(lost) {
  const cells = Array.from({ length: 100 }, (_, n) => `<rect x="${10 + (n % 10) * 14}" y="${12 + Math.floor(n / 10) * 17}" width="9" height="11" class="${n >= 100 - lost ? "lit" : ""}"/>`).join("");
  return `<svg viewBox="0 0 155 190" aria-hidden="true"><path class="wall" d="M4 6h147v180H4z"/><path class="cap" d="M0 0h155v7H0z"/>${cells}</svg>`;
}
const FUTURES = [[83, "Nobody acts"], [48, "You follow the plan"], [24, "You got ready first, then follow the plan"]];

/** Why a phone does or does not come back. The same facts and links are in README.md. */
const PHONE = (x, y, on) => `<rect class="${on ? "on" : ""}" x="${x}" y="${y}" width="26" height="46" rx="6"/>`;
const FACTS = [
  ["1,000+", "stolen phones were recovered by City of London Police in two years. Fewer than half went back, because the owner could not be found.", "City of London Police", "https://www.cityoflondon.police.uk/news/city-of-london/news/2025/may/city-of-london-police-tactics-preventing-phone-theft/",
    `<path d="M10 78h180" class="shelf"/>${[14, 50, 86, 122, 158].map((x) => PHONE(x, 32, 0)).join("")}<path class="tag" d="M95 47q0-6 5-6t5 5q0 4-5 6v4M100 63h.01"/>`],
  ["29%", "of victims in a UK survey of phone theft did not know their IMEI. It is the number that links a found phone to you.", "Neighbourhood Watch", "https://www.ourwatch.org.uk/news/mobile-phone-theft-what-our-survey-reveals",
    `<circle cx="100" cy="45" r="34" class="ring0"/><circle cx="100" cy="45" r="34" class="ring1" pathLength="100" stroke-dasharray="29 100" transform="rotate(-90 100 45)"/>`],
  ["1 in 5", "phones blocked by IMEI in India\u2019s register were recovered: about 1.03 million of 5.05 million by April 2026. That is why your IMEI matters.", "Government of India", "https://pib.gov.in/PressReleasePage.aspx?PRID=2256945",
    `<path d="M10 78h180" class="shelf"/>${[14, 50, 86, 122, 158].map((x, n) => PHONE(x, 32, n === 2)).join("")}`],
];

const ASKED = [
  ["Can it get my phone back?", "We cannot promise that. Write down your IMEI now, because the police need it to know which phone is yours. If you set up Find my phone, you can see the last place it sent. Give that place to the police, and never go after the thief."],
  ["Do I need an account?", "No. There is no login. Open the page on any phone or computer and start."],
  ["What is sent to the AI?", "What you write about the theft goes to Google Gemini. We hide long numbers and anything that looks like a password, PIN or code first. Choose \u201cAnswer 3 questions instead\u201d to send nothing."],
  ["What if the AI is busy or wrong?", "Normal code checks every plan against safety rules. If the AI fails, code makes the plan, and the page tells you."],
  ["Who can see my location?", "Only the one or two people you choose, and only after you tell them the PIN. You can change the PIN or delete everything at any time."],
];

/** The two agents, as people. */
const BODY = `<path d="M-10 0L-9-17Q-9-28 0-29Q9-28 9-17L10 0H3.500L1-11h-2L-3.500 0Z"/><path d="M-7-26Q-8-41 0-42Q8-41 7-26Q0-21-7-26Z"/>`;
const WHO = {
  thief:`<svg class="who thief" viewBox="-13 -45 26 34" aria-hidden="true">${BODY}<path class="eyes" d="M-4-33h3.200M1-33h3.200"/></svg>`,
  guard:`<svg class="who guard" viewBox="-13 -45 26 34" aria-hidden="true">${BODY}<path class="eyes" d="M-4-33h3.200M1-33h3.200"/><path class="shield" d="M0-23l5 2v4q0 4-5 6q-5-2-5-6v-4z"/></svg>`,
};
/** The sections of the page, for the menu. */
const PARTS = [["run", "AI agents"], ["facts", "Why it matters"], ["drill-band", "Theft drill"], ["ready-band", "Find my phone"], ["ends", "Simulation"], ["proof", "Test results"], ["asked", "Questions"]];
export const menu = () => PARTS.filter(([k]) => k !== "facts" && k !== "asked" && k !== "ends").map(([k, t]) => `<button class="wideonly" data-sec="${k}">${t}</button>`).join("");
/** One small dot for each thing that was tested. */
const dots = (text) => { const [n, all] = text.split(" of ").map(Number); return `<td class="dots" aria-hidden="true">${all ? Array.from({ length: all }, (_, k) => `<i class="${k < n ? "on" : ""}"></i>`).join("") : ""}</td>`; };
const RESULTS = [
  ["AI understood what went wrong", "15 of 15"], ["Simple code understood the same words", "9 of 15"], ["The AI\u2019s first plan was safe", "15 of 16"],
  ["A bad plan reached the person", "0 of 16"], ["AI read the first message fully right", "9 of 10"], ["Average loss in our simulation, plans with AI and by code alone", "27.2 and 27.1"],
];

export const more = (icon) => `
<nav class="jump" aria-label="Sections"><div>${PARTS.map(([k, t]) => `<button data-sec="${k}">${t}</button>`).join("")}</div><button class="btn lamp" data-start="real">My phone is stolen</button></nav>
<section class="band run"><div class="wide">
  <h2>When a step fails, two AI agents change the plan</h2><p>A list is no help when nobody picks up the phone. Tell ThiefMind what went wrong. The agents make a new plan, and normal code checks that it is safe.</p>
  <ol class="talk" aria-label="One run from our final test">
    <li class="you" style="--n:0"><span class="who me">${icon("call")}</span><div><b>The owner writes</b><q>on hold since half an hour</q></div></li>
    <li class="foe" style="--n:1">${WHO.thief}<div><b>Thief agent, AI</b><p>Guesses which door is in danger next.</p></div></li>
    <li class="good" style="--n:2">${WHO.guard}<div><b>Guardian agent, AI</b><p>First plan: block the cards online, protect the email, protect other apps.</p></div></li>
    <li class="stop" style="--n:3"><span class="who law">${icon("help")}</span><div><b>Safety check, code</b><p>Sent back. Nobody answered at the bank, so do another step first.</p></div></li>
    <li class="good ok" style="--n:4">${WHO.guard}<div><b>Guardian agent, AI</b><p>New plan: protect the email, block the cards online, protect other apps.</p></div></li></ol>
  <p class="small">One run from our final test. It took 2.9 seconds. The situation was made up. The AI\u2019s answers were real.</p>
  <button class="btn lamp" data-start="practice">Try it in a practice rescue</button>
</div></section>
<section class="band facts"><div class="wide">
  <h2>Why phones do not come back</h2>
  <ul class="tiles">${FACTS.map(([n, t, from, url, art]) => `<li><svg viewBox="0 0 200 90" aria-hidden="true">${art}</svg><p><b>${n}</b> ${t}</p><a href="${url}" target="_blank" rel="noopener noreferrer">${from}</a></li>`).join("")}</ul>
</div></section>
<section class="band drill-band"><div class="wide two-col">
  <div class="copy"><h2>Could you rescue yourself without your phone?</h2><p>The login code can go to the stolen phone, and the bank\u2019s number may be only inside it. The theft drill finds these gaps in about a minute, while you can still fix them. Then the two agents plan the rescue that would still work for you.</p><button class="btn night" data-go="drill">Take the theft drill</button></div>
  <div class="deck" aria-hidden="true"><i></i><i></i><div>${icon("email")}<b>${question("code", "android").q}</b>${question("code", "android").a.map(([, t]) => `<span>${t}</span>`).join("")}</div></div>
</div></section>
<section class="band ready-band"><svg class="ground" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="park" d="M60 60h230v170H60zM820 430h300v190H820z"/><path class="river" d="M-20 520C220 420 320 640 560 560s240-260 660-190"/><path class="road" d="M-20 290h1240M400-20v740M760-20v740M-20 640h1240M1160-20v740"/></svg><div class="wide two-col flip">
  <figure class="friend" data-pin="off"><div class="who" role="group" aria-label="What your friend sees"><button data-day="off" aria-pressed="true">Normal day</button><button data-day="on" aria-pressed="false">Phone stolen</button></div>
    <div class="handset"><div class="screen">
      <div class="shut">${icon("lock")}<b>Enter the PIN</b><span class="dotrow"><i></i><i></i><i></i><i></i><i></i><i></i></span><small>Nothing is shown without it.</small></div>
      <div class="seen"><svg viewBox="0 0 220 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="land" d="M0 0h220v260H0z"/><path class="park" d="M128 26h74v66h-74zM14 176h62v58H14z"/><path class="river" transform="translate(0 -104)" d="M-10 132C50 96 84 168 140 140s60-34 100-22"/><path class="road" d="M-10 52h240M104-10v280M-10 206h240M178-10v280M36-10v280"/><path class="trail" d="M36 230V206h68v-62"/><circle class="ring" cx="104" cy="128" r="30"/><circle class="dot" cx="104" cy="128" r="9"/></svg><p><b>Last place: 2 minutes ago</b>Give it to the police.</p></div>
    </div></div><figcaption aria-live="polite">Your friend sees nothing.</figcaption></figure>
  <div class="copy"><h2>Let someone you trust find it</h2><p>Choose one or two people. On a normal day they see nothing. If your phone is stolen, you tell them the PIN, and they see its last place.</p>
    <a class="btn" href="/find.html">Set up Find my phone</a><button class="btn txt" data-go="ready">See the full Get ready list</button><p class="mute">On Android, this is our own tool. Beta: not yet tested on a real phone. On iPhone, we help you set up Apple\u2019s Find My.</p></div>
</div></section>
<section class="band ends"><div class="wide"><h2>The same theft, three endings</h2><p>We ran 500 simulated thefts of an open phone. Each lit window is one point lost out of 100, so fewer lit windows are better. This is a simulation with guessed values. It is not a prediction.</p><button class="btn lamp" data-go="futures">Watch it minute by minute</button>
  <ul class="towers">${FUTURES.map(([n, t]) => `<li>${windows(n)}<b>${n} lost</b><span>${t}</span></li>`).join("")}</ul></div></section>
<section class="band proof"><div class="wide">
  <h2>Tested, with the bad results too</h2><p>We wrote the situations and the right answers before the test. It is a small test with made-up situations, not a promise about real thefts.</p>
  <table><caption class="fsr">Final test results</caption><tbody>${RESULTS.map(([t, v]) => `
    <tr><th scope="row">${t}</th><td>${v}</td>${dots(v)}</tr>`).join("")}</tbody></table>
  <div class="because"><h3>Why use AI at all?</h3><p>People in trouble do not write like a form. AI understood every message about what went wrong. Simple code missed more than a third of them.</p><p>Once the problem was clear, plans by AI and by code did about equally well in our simulation. So AI understands the person, and code keeps the plan safe.</p></div>
</div></section>
<section class="band asked"><div class="wide"><h2>Questions people ask</h2><div>${ASKED.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></div></section>
<footer class="last"><div class="wide"><h2>Still have your phone? Close the doors tonight.</h2><div class="pair"><button class="btn lamp" data-go="drill">Take the theft drill</button><button class="btn ghost" data-start="real">My phone is stolen</button></div><p>ThiefMind is a free student project by Aman. Never type a password, PIN or bank number into the rescue.</p></div></footer>`;

/** Closes one window for each part the person has read, and moves the thief along. Returns a function that stops it. */
export function openHome(place) {
  const all = [...document.querySelectorAll(".beat")];
  let at = -1;
  const draw = () => {
    const line = innerWidth < 860 ? innerHeight * .74 : innerHeight * .66;
    document.querySelector("#fab").hidden = scrollY < innerHeight * .7;
    const n = all.filter((b) => b.firstChild.getBoundingClientRect().top < line).length - 1;
    if (n === at) return;
    at = n;
    all.forEach((b, k) => b.classList.toggle("on", k === n));
    ORDER.forEach((job, k) => document.querySelector(`[data-r=${job}]`).setAttribute("class", `room ${k < n ? "safe" : ""}`));
    place(n < 1 ? "" : ORDER[n] ?? "gone");
  };
  addEventListener("scroll", draw, { passive: true }); addEventListener("resize", draw);
  draw();
  // The menu marks the section on the screen. The agents speak one after another when the person gets to them.
  const page = document.querySelector("#more"), talk = page.querySelector(".talk"), jump = page.querySelector(".jump div"), eyes = [];
  if (globalThis.IntersectionObserver) {
    const seen = new IntersectionObserver((list) => list.forEach((e) => {
      const b = jump.querySelector(`[data-sec=${e.target.classList[1]}]`);
      b.toggleAttribute("aria-current", e.isIntersecting); if (e.isIntersecting) { b.setAttribute("aria-current", "true"); jump.scrollTo({ left: b.offsetLeft - Math.max(0, Math.min(40, (jump.clientWidth - b.offsetWidth) / 2)) }); }
    }), { rootMargin: "-35% 0px -64% 0px" });
    page.querySelectorAll(".band").forEach((e) => seen.observe(e)); eyes.push(seen);
    if (!talk.classList.contains("go") && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      talk.classList.add("quiet");
      const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { talk.classList.add("go"); near.disconnect(); setTimeout(() => talk.classList.remove("quiet"), 3400); } }, { rootMargin: "0px 0px -25% 0px" });
      near.observe(talk); eyes.push(near);
    }
  }
  return () => { document.querySelector("#fab").hidden = true; removeEventListener("scroll", draw); removeEventListener("resize", draw); eyes.forEach((e) => e.disconnect()); };
}
/** Goes to one section of the home page. */
export function openPart(name) { const e = document.querySelector(`#more .${name}`), h = e.querySelector("h2"); e.scrollIntoView(); h.tabIndex = -1; h.focus({ preventScroll: true }); }
/** The example phone: what a friend sees on a normal day, and after a theft. */
export function showDay(day) {
  const f = document.querySelector(".friend");
  f.dataset.pin = day;
  for (const b of f.querySelectorAll("[data-day]")) b.setAttribute("aria-pressed", String(b.dataset.day === day));
  f.querySelector("figcaption").textContent = day === "on" ? "With your PIN, your friend sees the last place. This is an example map." : "Your friend sees nothing.";
}
