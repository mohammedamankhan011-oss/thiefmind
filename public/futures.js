/* Two futures: one simulated theft shown twice, on one 60-minute clock. Loaded only when the person opens it.
   Everything runs in this browser. It uses no AI and sends nothing. The fights come from src, built into sim/.
   It shows only which door is in danger, never how. */
import { DOOR_IDS, LENGTH, THEFTS, futureSettings, runPair, summarize, tellStory } from "./sim/futures.js";

export const PLEDGE = "This is a simulation with guessed values. It is not a prediction.";
/** The protections of the "safer" profile in src/config.ts. */
export const READY_MEANS = "It assumes a SIM PIN, hidden message text, theft protection, codes from an app and an extra bank lock.";
const NAME = {phone:"Phone",sim:"SIM",bank:"Bank",email:"Email",apps:"Other apps"};
const SIDES = [["nobody","If nobody acts"],["plan","With your plan"]];
const PLAY_MS = 20_000;

// ---------- Words. They come only from the numbers, so they are true even when the plan does not help. ----------

const num = (n) => String(Math.round(n * 10) / 10);
const points = (n) => `${num(n)} ${num(n) === "1" ? "point" : "points"}`;

/** How a door looks: a kind for the picture, and a word, so colour is never the only sign. */
export function doorLook(v) {
  const some = (n, word) => v.total > 1 && n < v.total ? `${n} of ${v.total} ${word}` : v.total > 1 ? `All ${word}` : word[0].toUpperCase() + word.slice(1);
  if (v.taken) return ["taken", some(v.taken, "taken")];
  // Safe at the end is not the same as never lost, so a door that was won back looks different.
  if (v.safe === v.total) return v.wonBack ? ["back", some(v.wonBack, "won back")] : ["safe", some(v.total, "safe")];
  if (v.danger) return ["danger", "In danger"];
  return ["calm", v.safe ? some(v.safe, "safe") : ""];
}
export function newsLine(news, view) {
  if (!news) return "No door has fallen yet.";
  const { taken, total } = view[news.door], what = {taken:"taken",safe:"safe",wonBack:"won back"}[news.what];
  // "Other" is the short name on the house. It holds five things, and one of them changed.
  if (total > 1) return news.what === "taken" ? `Other: ${taken} of ${total} taken.` : `Other: 1 ${what}.`;
  return `${NAME[news.door]}: ${what}.`;
}
export function exampleLine({ nobody, plan }) {
  const d = nobody - plan, both = `In this theft, the loss was ${num(nobody)} of 100 if nobody acts, and ${num(plan)} with your plan.`;
  return `${both} ${num(d) === "0" ? "Both futures ended the same." : d > 0 ? `Your plan saved ${points(d)}.` : `Your plan did worse, by ${points(-d)}.`}`;
}
export function averageLine({ saved, nobody }, ready = false) {
  if (num(saved) === "0" || saved < 0) return `On average, your plan did not help here${num(saved) === "0" ? "" : `. It was worse by ${points(-saved)}`}.`;
  const why = ready && nobody < 10 ? " Getting ready had already done most of the work." : "";
  return saved < 5 ? `On average, your plan helped only a little: ${points(saved)}.${why}` : `On average, your plan cut the loss by ${points(saved)}.`;
}
/** A short update for screen readers. */
export function spoken(minute, views) {
  const count = (v, kind) => DOOR_IDS.filter((d) => doorLook(v[d])[0] === kind).length, doors = (n) => `${n} ${n === 1 ? "door" : "doors"}`;
  return `Minute ${minute}. ` + SIDES.map(([id, title]) => `${title}: ${doors(count(views[id], "taken"))} taken, ${count(views[id], "back")} won back, ${count(views[id], "safe")} safe.`).join(" ");
}

// ---------- The house, drawn narrow so two fit side by side on a phone ----------

const BOX = {phone:[14,172],sim:[106,172],bank:[14,100],email:[106,100]};
function house(id, title, icons) {
  const mark = (d, x, y) => `<svg class="fi" x="${x - 12}" y="${y}" width="24" height="24" viewBox="0 0 24 24">${icons[d]}</svg><svg class="fl" x="${x - 12}" y="${y}" width="24" height="24" viewBox="0 0 24 24">${icons.lock}</svg><g class="ft" transform="translate(${x} ${y + 23}) scale(.98)"><circle cy="-18" r="4.6"/><path d="M-8 1q0-13 8-13t8 13z"/></g>`;
  const words = (d, x, y) => `<text x="${x}" y="${y}">${d === "apps" ? "Other" : NAME[d]}</text><text class="fw" x="${x}" y="${y + 17}"></text>`;
  const rooms = DOOR_IDS.map((d) => {
    if (d === "apps") return `<g class="fr" data-door="apps"><path class="fb" d="M100 14L186 100H14Z"/>${mark(d, 100, 33)}${words(d, 100, 74)}</g>`;
    const [x, y] = BOX[d], hall = x < 100 ? 94 : 101;
    return `<g class="fr" data-door="${d}"><rect class="fb" x="${x}" y="${y}" width="80" height="72"/>${mark(d, x + 40, y + 5)}${words(d, x + 40, y + 46)}<rect class="fd" x="${hall}" y="${y + 8}" width="5" height="56" rx="1"/></g>`;
  }).join("");
  return `<svg class="fh" id="house-${id}" viewBox="0 0 200 250" role="img" aria-label="${title}"><defs><pattern id="hatch-${id}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#eef1f1"/><path d="M0 0V7" stroke="#c3cdce" stroke-width="3"/></pattern></defs>
    <rect x="94" y="100" width="12" height="144" fill="#d9e7e8"/>${rooms}<path d="M0 244.5H200" stroke="#8fabad" stroke-width="1.5"/><path d="M4 103L100 8l96 95" fill="none" stroke="#0b5f66" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function drawHouse(svg, side, title, view, minute) {
  for (const door of DOOR_IDS) {
    const room = svg.querySelector(`[data-door=${door}]`), [kind, word] = doorLook(view[door]);
    room.setAttribute("class", `fr ${kind}`);
    room.querySelector(".fb").style.fill = kind === "taken" ? `url(#hatch-${side})` : "";
    room.querySelector(".fw").textContent = word;
  }
  svg.setAttribute("aria-label", `${title}, minute ${minute}. ${DOOR_IDS.map((d) => `${NAME[d]}: ${doorLook(view[d])[1].toLowerCase() || "not reached"}`).join(". ")}.`);
}

// ---------- The page ----------

const cache = new Map();
/** Runs the thefts in small pieces, so the page never freezes. Returns null if the person left. */
async function calculate(settings, order, alive) {
  const key = JSON.stringify([settings, order]);
  if (cache.has(key)) return cache.get(key);
  const pairs = [];
  while (pairs.length < THEFTS) {
    // First let the page draw, then work for a moment.
    await new Promise((done) => setTimeout(done));
    if (!alive()) return null;
    const until = performance.now() + 24;
    while (pairs.length < THEFTS && performance.now() < until) pairs.push(runPair(pairs.length + 1, settings, order));
  }
  const sum = summarize(pairs), { seed } = sum.example;
  const got = {sum,nobody:tellStory(seed, settings, null),plan:tellStory(seed, settings, order)};
  cache.set(key, got);
  return got;
}

/** lock: the person's answer, or "". order: the doors in the person's order, or null if there is no plan yet. Returns a function that stops everything. */
export function openFutures(main, { lock, order, icons, icon }) {
  const open = lock !== "locked", doors = order || DOOR_IDS, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let ready = false, before = null, minute = 0, timer = 0, run = 0, got = null;
  main.innerHTML = `<h1 tabindex="-1">Two futures</h1><p class="fsay">One simulated theft, shown twice. ${PLEDGE}</p>
    <p class="fclock"><b id="fmin">0</b><span>minutes after the theft</span></p>
    <div class="fpair">${SIDES.map(([id, title]) => `<section><h2>${title}</h2>${house(id, title, icons)}<p class="fnews" id="news-${id}"></p></section>`).join("")}</div>
    <div class="fctl"><input type="range" id="fslide" min="0" max="${LENGTH}" value="0" step="1" aria-label="Minutes after the theft">${still ? "" : `<div class="pair"><button class="btn two" data-fplay></button><button class="btn two" data-freplay>Replay</button></div>`}</div>
    <p id="fend"></p>
    <section class="note fres"><h2>Average of ${THEFTS} simulated thefts</h2><div id="favg"></div><p><b>${PLEDGE}</b></p></section>
    <div class="fready"><button role="switch" aria-checked="false" data-fready><span class="fsw" aria-hidden="true"></span><span>What if I had got ready first?</span></button><p class="mute">${READY_MEANS}</p></div>
    <section class="sect"><h2>How this works</h2><ul class="fhow"><li>${lock === "open" || lock === "locked" ? `You said the phone was ${lock}, so it is ${lock} in both futures.` : "We do not know if the phone was open or locked. Here it was open in both futures."}</li>
      <li>${order ? "The right side follows your order" : "You have no plan yet, so the right side follows the usual ThiefMind order"}: ${doors.map((d) => NAME[d]).join(", ")}. A step can fail and be tried again.</li>
      <li id="fstart"></li><li>0 means nothing was lost, and 100 means everything. Some doors count more. A door that was won back counts as half.</li>
      <li>We do not pick the best-looking theft. We show the one whose difference is closest to the average.</li></ul></section>
    <p class="fsr" role="status"></p>`;
  const $ = (q) => main.querySelector(q), say = (t) => { $("[role=status]").textContent = t; };
  const views = () => ({nobody:got.nobody.minutes[minute],plan:got.plan.minutes[minute]});
  const playing = () => timer !== 0;
  function draw() {
    const v = views(), end = minute === LENGTH;
    $("#fmin").textContent = minute; $("#fslide").value = minute; $("#fslide").setAttribute("aria-valuetext", `${minute} minutes after the theft`);
    for (const [id, title] of SIDES) { drawHouse($(`#house-${id}`), id, title, v[id], minute); $(`#news-${id}`).textContent = newsLine(got[id].news[minute], v[id]); }
    $("#fend").textContent = end ? exampleLine(got.sum.example) : "The result comes at minute 60.";
    if (!still) $("[data-fplay]").innerHTML = `${icon(playing() ? "pause" : "play")}${playing() ? "Pause" : "Play"}`;
  }
  function pause() { clearInterval(timer); timer = 0; }
  function play() {
    pause();
    if (minute === LENGTH) minute = 0;
    timer = setInterval(() => {
      if (document.hidden) return;
      minute++;
      if (minute === LENGTH) pause();
      draw();
      if (minute % 15 === 0) say(minute === LENGTH ? `${spoken(minute, views())} ${exampleLine(got.sum.example)}` : spoken(minute, views()));
    }, PLAY_MS / LENGTH);
    draw();
  }
  const enable = (on) => main.querySelectorAll("#fslide,[data-fplay],[data-freplay]").forEach((e) => { e.disabled = !on; });
  async function load() {
    const mine = ++run;
    pause(); enable(false); $("#favg").innerHTML = "<p>Calculating\u2026</p>";
    const next = await calculate(futureSettings(open, ready), doors, () => mine === run);
    if (!next || mine !== run) return;
    got = next;
    if (!ready) before = got.sum;
    const { sum } = got, bar = (title, n, cls) => `<div class="fbar"><span>${title}</span><b>${num(n)} of 100 lost</b><i class="${cls}" style="width:${Math.max(n, .5)}%"></i></div>`;
    $("#favg").innerHTML = `${bar(SIDES[0][1], sum.nobody, "a")}${bar(SIDES[1][1], sum.plan, "b")}<p>${averageLine(sum, ready)}${ready ? ` Without getting ready, it was ${num(before.nobody)} and ${num(before.plan)}.` : ""}</p>`;
    $("#fstart").textContent = `On the right, the owner notices, borrows a device and can start at minute ${got.plan.startMinute}.`;
    enable(true); minute = still ? LENGTH : 0;
    if (still) { draw(); say(exampleLine(sum.example)); } else play();
  }
  function onClick(e) {
    const b = e.target.closest("button"); if (!b) return;
    if ("fplay" in b.dataset) { if (playing()) { pause(); draw(); } else play(); }
    if ("freplay" in b.dataset) { minute = 0; play(); }
    if ("fready" in b.dataset) { ready = !ready; b.setAttribute("aria-checked", ready); load(); }
  }
  function onSlide() { pause(); minute = Number($("#fslide").value); draw(); }
  const onStop = () => say(spoken(minute, views()));
  main.addEventListener("click", onClick); $("#fslide").addEventListener("input", onSlide); $("#fslide").addEventListener("change", onStop);
  load();
  return () => { run++; pause(); main.removeEventListener("click", onClick); };
}
