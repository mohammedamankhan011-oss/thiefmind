/* The home page below the first screen. It explains ThiefMind to a person who has time to read.
   "My phone is stolen" stays on the first screen, so a person in a hurry never has to scroll.
   Every number here is from README.md. Nothing is sent, and no AI is used. */
import { ORDER } from "./story.js";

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
const FACTS = [
  ["The police had the phones, but not the owners", "City of London Police recovered more than 1,000 stolen phones in two years. Fewer than half went back, because the owner could not be found.", "City of London Police", "https://www.cityoflondon.police.uk/news/city-of-london/news/2025/may/city-of-london-police-tactics-preventing-phone-theft/"],
  ["Many owners do not know their IMEI", "In a UK survey of phone theft, 29% of victims did not know their IMEI. It is the number that links a found phone to you.", "Neighbourhood Watch", "https://www.ourwatch.org.uk/news/mobile-phone-theft-what-our-survey-reveals"],
  ["An official report brings some phones back", "By April 2026, India\u2019s register had blocked 5.05 million phones by IMEI. 1.03 million were recovered, about 1 in 5.", "Government of India", "https://pib.gov.in/PressReleasePage.aspx?PRID=2256945"],
];

const ASKED = [
  ["Can it get my phone back?", "We cannot promise that. Write down your IMEI now, because the police need it to know which phone is yours. If you set up Find my phone, you can see the last place it sent. Give that place to the police, and never go after the thief."],
  ["Do I need an account?", "No. There is no login. Open the page on any phone or computer and start."],
  ["What is sent to the AI?", "What you write about the theft goes to Google Gemini. We hide long numbers and anything that looks like a password, PIN or code first. Choose \u201cAnswer 3 questions instead\u201d to send nothing."],
  ["What if the AI is busy or wrong?", "Normal code checks every plan against safety rules. If the AI fails, code makes the plan, and the page tells you."],
  ["Who can see my location?", "Only the one or two people you choose, and only after you tell them the PIN. You can change the PIN or delete everything at any time."],
];

export const more = (icon) => `
<section class="band run"><div class="wide two-col">
  <div class="copy"><h2>When a step fails, the plan changes</h2><p>A list is no help when nobody picks up the phone. Tell ThiefMind what went wrong. Two AI agents make a new plan, and normal code checks that it is safe.</p><button class="btn" data-go="drill">See it plan your own rescue</button></div>
  <div class="log"><h3>One run from our final test</h3><ol>
    <li class="you">${icon("call")}<div><b>The owner writes</b><q>on hold since half an hour</q></div></li>
    <li>${icon("open")}<div><b>Thief agent, AI</b><p>Guesses which door is in danger next.</p></div></li>
    <li>${icon("lock")}<div><b>Guardian agent, AI</b><p>First plan: block the cards online, protect the email, protect other apps.</p></div></li>
    <li class="stop">${icon("help")}<div><b>Safety check, code</b><p>Sent back. Nobody answered at the bank, so do another step first.</p></div></li>
    <li class="ok">${icon("check")}<div><b>Guardian agent, AI</b><p>New plan: protect the email, block the cards online, protect other apps.</p></div></li></ol>
    <p class="mute">It took 2.9 seconds. The situation was made up. The AI\u2019s answers were real.</p></div>
</div></section>
<section class="band drill-band"><div class="wide two-col">
  <div class="copy"><h2>Could you rescue yourself without your phone?</h2><p>The login code can go to the stolen phone, and the bank\u2019s number may be only inside it. The theft drill finds these gaps in about a minute, while you can still fix them. Then the two agents plan the rescue that would still work for you.</p><button class="btn lamp" data-go="drill">Take the theft drill</button></div>
  <ul class="why">${FACTS.map(([t, b, from, url]) => `<li><h3>${t}</h3><p>${b}</p><a href="${url}" target="_blank" rel="noopener noreferrer">${from}</a></li>`).join("")}</ul>
</div></section>
<section class="band ready-band"><div class="wide two-col flip">
  <div class="copy"><h2>Let someone you trust find it</h2><p>Choose one or two people. On a normal day they see nothing. If your phone is stolen, you tell them the PIN, and they see its last place.</p>
    <a class="btn" href="/find.html">Set up Find my phone</a><button class="btn txt" data-go="ready">See the full Get ready list</button><p class="mute">Find my phone works with Android. Beta: not yet tested on a real phone.</p></div>
  <figure class="friend" data-pin="off"><div class="who" role="group" aria-label="What your friend sees"><button data-day="off" aria-pressed="true">Normal day</button><button data-day="on" aria-pressed="false">Phone stolen</button></div>
    <div class="handset"><div class="screen">
      <div class="shut">${icon("lock")}<b>Enter the PIN</b><span class="dotrow"><i></i><i></i><i></i><i></i><i></i><i></i></span><small>Nothing is shown without it.</small></div>
      <div class="seen"><svg viewBox="0 0 220 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="land" d="M0 0h220v260H0z"/><path class="park" d="M128 26h74v66h-74zM14 176h62v58H14z"/><path class="river" transform="translate(0 -104)" d="M-10 132C50 96 84 168 140 140s60-34 100-22"/><path class="road" d="M-10 52h240M104-10v280M-10 206h240M178-10v280M36-10v280"/><path class="trail" d="M36 230V206h68v-62"/><circle class="ring" cx="104" cy="128" r="30"/><circle class="dot" cx="104" cy="128" r="9"/></svg><p><b>Last place: 2 minutes ago</b>Give it to the police.</p></div>
    </div></div><figcaption aria-live="polite">Your friend sees nothing.</figcaption></figure>
</div></section>
<section class="band ends"><div class="wide two-col"><div class="copy"><h2>The same theft, three endings</h2><p>We ran 500 simulated thefts of an open phone. Each lit window is one point lost out of 100.</p><button class="btn lamp" data-go="futures">Watch it minute by minute</button><p>This is a simulation with guessed values. It is not a prediction.</p></div>
  <ul class="towers">${FUTURES.map(([n, t]) => `<li>${windows(n)}<b>${n} lost</b><span>${t}</span></li>`).join("")}</ul></div></section>
<section class="band proof"><div class="wide two-col">
  <div class="copy"><h2>Tested, with the bad results too</h2><p>We wrote the situations and the right answers before the test. It is a small test with made-up situations, not a promise about real thefts.</p><h3>Why use AI at all?</h3><p>People in trouble do not write like a form. AI understood every message about what went wrong. Simple code missed more than a third of them.</p><p>Once the problem was clear, plans by AI and by code did about equally well in our simulation. So AI understands the person, and code keeps the plan safe.</p></div>
  <table><caption class="fsr">Final test results</caption><tbody>
    <tr><th scope="row">AI understood what went wrong</th><td>15 of 15</td></tr>
    <tr><th scope="row">Simple code understood the same words</th><td>9 of 15</td></tr>
    <tr><th scope="row">The AI\u2019s first plan was safe</th><td>15 of 16</td></tr>
    <tr><th scope="row">A bad plan reached the person</th><td>0 of 16</td></tr>
    <tr><th scope="row">AI read the first message fully right</th><td>9 of 10</td></tr>
    <tr><th scope="row">Average loss in our simulation, plans with AI and by code alone</th><td>27.2 and 27.1</td></tr></tbody></table>
</div></section>
<section class="band asked"><div class="wide two-col"><div class="copy"><h2>Questions people ask</h2></div><div>${ASKED.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></div></section>
<footer class="last"><div class="wide"><h2>Still have your phone? Close the doors tonight.</h2><div class="pair"><button class="btn lamp" data-go="drill">Take the theft drill</button><button class="btn ghost" data-start="real">My phone is stolen</button></div><p>ThiefMind is a free student project by Aman. Never type a password, PIN or bank number into the rescue.</p></div></footer>`;

/** Closes one window for each part the person has read, and moves the thief along. Returns a function that stops it. */
export function openHome(place) {
  const all = [...document.querySelectorAll(".beat")];
  let at = -1;
  const draw = () => {
    const line = innerWidth < 860 ? innerHeight * .74 : innerHeight * .66;
    const n = all.filter((b) => b.firstChild.getBoundingClientRect().top < line).length - 1;
    if (n === at) return;
    at = n;
    all.forEach((b, k) => b.classList.toggle("on", k === n));
    ORDER.forEach((job, k) => document.querySelector(`[data-r=${job}]`).setAttribute("class", `room ${k < n ? "safe" : ""}`));
    place(n < 1 ? "" : ORDER[n] ?? "gone");
  };
  addEventListener("scroll", draw, { passive: true }); addEventListener("resize", draw);
  draw();
  return () => { removeEventListener("scroll", draw); removeEventListener("resize", draw); };
}
/** The example phone: what a friend sees on a normal day, and after a theft. */
export function showDay(day) {
  const f = document.querySelector(".friend");
  f.dataset.pin = day;
  for (const b of f.querySelectorAll("[data-day]")) b.setAttribute("aria-pressed", String(b.dataset.day === day));
  f.querySelector("figcaption").textContent = day === "on" ? "With your PIN, your friend sees the last place. This is an example map." : "Your friend sees nothing.";
}
