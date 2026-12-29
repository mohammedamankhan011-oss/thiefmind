/* "Find my phone". Three pages in one file:
     find.html            make a setup, or open the owner page with the owner key
     find.html#<link>     the page of a trusted person
   PINs, keys and links stay in the memory of this page. They are never saved in the browser, so a reload asks again. */
import { b64, fromPaper, linkAuth, makeLink, makePerson, openBox, openKey, openPlace, ownTracksConfig, ownTracksLink, ownerFrom, pinProof, random, readLink, toPaper, weakPin } from "./vault.js";

export const POLL_MS = 15_000, OLD_SECONDS = 30 * 60;
const WARNING = "Give this place to the police. Never go after the thief.", BETA = "Beta: not yet tested on a real phone";
const APP = "https://play.google.com/store/apps/details?id=org.owntracks.android";
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const out = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg>`;
const outside = `target="_blank" rel="noopener noreferrer"`;
const tickSign = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.500l5 5L20 6.500"/></svg>`;

export function ago(seconds) {
  const s = Math.max(0, Math.floor(seconds)), some = (n, word) => `${n} ${word}${n === 1 ? "" : "s"} ago`;
  return s < 60 ? "just now" : s < 3600 ? some(Math.floor(s / 60), "minute") : s < 86400 ? some(Math.floor(s / 3600), "hour") : some(Math.floor(s / 86400), "day");
}
const clockTime = (s) => new Date(s * 1000).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
/** What the person must know about how fresh the place is. t: measured. c: sent by the phone. now: the server's clock. */
export function freshness({ t, c }, now) {
  const offline = now - c > OLD_SECONDS, old = now - t > OLD_SECONDS;
  if (offline) return { old: true, title: `This place is old: ${ago(now - t)}.`, more: "The phone may be off, offline or without the app. It may be somewhere else now." };
  if (old) return { old: true, title: `The phone was online ${ago(now - c)}, but this place was measured ${ago(now - t)}.`, more: "The phone may not have moved, or it cannot measure its place." };
  return { old: false, title: `Last update: ${ago(now - c)}.`, more: "" };
}
export const exact = (m) => (m < 0 ? "Not known" : m < 1000 ? `Within about ${Math.max(m, 1)} metres` : `Only within about ${(m / 1000).toFixed(1)} km`);
export const battery = ({ batt, charging }) => (batt < 0 ? "Not known" : `${batt}%${charging ? ", charging" : batt <= 15 ? ", nearly empty" : ""}`);

const SAY = {
  off: "Find my phone is switched off right now. Nothing is wrong with your phone. The rescue still works.",
  store: "Find my phone cannot reach its database right now. Please try again in a few minutes. The rescue still works.",
  too_many: "Too many tries. Please wait 10 minutes.",
  offline: "There is no answer. Check the internet and try again.",
  locked: "Too many wrong tries. This link is locked for 15 minutes.",
  wrong: "The link or the PIN is not right. Ask the owner of the phone.",
};
const say = (error) => SAY[error] ?? "Something went wrong. Please try again.";
async function ask(body) {
  try {
    const r = await fetch("/api/find", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
    const got = await r.json();
    return r.ok ? got : { error: got.error ?? "broken" };
  } catch { return { error: "offline" }; }
}

if (globalThis.document) start();
function start() {
  const main = document.querySelector("main"), $ = (q) => main.querySelector(q);
  let stop = () => {};
  /** Shows one page and forgets the page before it. */
  function show(html, onClick) {
    stop(); stop = () => {};
    main.innerHTML = html; main.onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled) onClick(b); };
    scrollTo(0, 0); const h = $("h1"); h.tabIndex = -1; h.focus({ preventScroll: true });
  }
  const tell = (text, where = "#msg") => { const p = $(where); if (p) { p.textContent = text; p.hidden = !text; } };
  const busy = async (button, words, work) => { const before = button.innerHTML; button.disabled = true; button.textContent = words; try { return await work(); } finally { button.disabled = false; button.innerHTML = before; } };
  /** Runs while the page is visible, and stops when it is hidden. Runs at once when the page comes back. */
  function whileVisible(run, ms) {
    let timer = 0, ended = false, going = false;
    const next = () => { clearTimeout(timer); if (!ended && !document.hidden) timer = setTimeout(go, ms()); };
    const go = async () => { if (going || ended || document.hidden) return; going = true; clearTimeout(timer); try { await run(); } finally { going = false; next(); } };
    const seen = () => { if (document.hidden) clearTimeout(timer); else go(); };
    document.addEventListener("visibilitychange", seen); next();
    return () => { ended = true; clearTimeout(timer); document.removeEventListener("visibilitychange", seen); };
  }
  const pinField = (id, label) => `<label for="${id}">${label}<input id="${id}" inputmode="numeric" maxlength="6" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></label>`;
  const pinFrom = (id) => $("#" + id).value.replace(/\D/g, "");
  const pinWrong = (pin) => (!/^\d{6}$/.test(pin) ? "A PIN needs 6 numbers." : weakPin(pin) ? "This PIN is easy to guess. Choose another one." : "");
  const msg = `<p id="msg" class="note bad" role="alert" hidden></p>`;

  // ---------- The trusted person ----------
  function askPin(link, note = "") {
    show(`<h1>Where is the phone?</h1><p>Type the PIN that the owner of the phone told you. Without it, this page shows nothing.</p>
      ${pinField("pin", "6-digit PIN")}${msg}<button class="btn" data-open>Show the place</button>
      <div class="note"><b>${WARNING}</b></div><p class="mute">No PIN yet? Then everything is normal. Keep this link for later. ${BETA}.</p><a class="btn txt" href="/">Start the rescue</a>`, (b) => busy(b, "Checking\u2026", open));
    tell(note);
    $("#pin").addEventListener("keydown", (e) => { if (e.key === "Enter") $("[data-open]").click(); });
    async function open() {
      const pin = pinFrom("pin"); if (!/^\d{6}$/.test(pin)) return tell("The PIN has 6 numbers.");
      const { proof, wrapKey } = await pinProof(pin, link.secret), r = await ask({ do: "open", id: link.id, auth: await linkAuth(link.secret), proof });
      if (!$("#pin")) return;
      $("#pin").value = "";
      if (r.error) return tell(say(r.error));
      let key; try { key = await openKey(link.id, wrapKey, r.wrap); } catch { return tell(say()); }
      showPlace(link, { ...r, key });
    }
  }
  async function showPlace(link, me) {
    const { openMap } = await import("./map.js");
    let places = [], newest = 0, late = 0, map = null, silent = "";
    const now = () => Math.floor(Date.now() / 1000) + late;
    show(`<h1>Where the phone is</h1><div class="note"><b>${WARNING}</b></div><p id="fresh" class="fresh" role="status">No place has arrived yet. This page looks again every 15 seconds.</p><p id="more" hidden></p>${msg}
      <section class="lockit"><h2>Lock the phone now</h2><p>Type the stolen phone\u2019s number on Google\u2019s page. Then the thief needs the owner\u2019s screen lock to open it.</p><a class="btn" href="https://android.com/lock" ${outside}>Open android.com/lock${out}</a>
        <details><summary>It does not work</summary><ul class="dots"><li>The phone must still have its working SIM. If the phone is offline, ask for the lock anyway. It locks when the phone is online again.</li><li>Google allows this only twice in 24 hours.</li><li>If Google asks a security question, ask the owner for the answer.</li><li>Remote Lock may be off on that phone. Then let the owner sign in at <a href="https://android.com/find" ${outside}>android.com/find</a> on your device, in a private window, and tap \u201cMark as lost\u201d.</li></ul></details></section>
      <div id="map" class="map" role="group" aria-label="Map with the last place of the phone" hidden></div>
      <div id="has" class="sect" hidden><ul class="rows facts"><li><span>Place measured<small id="when"></small></span></li><li><span>How exact<small id="exact"></small></span></li><li><span>Battery<small id="batt"></small></span></li></ul>
      <a id="google" class="btn" ${outside}>Open in Google Maps${out}</a></div><section class="sect"><h2>Then close the other doors</h2><p>Block the SIM, tell the bank, protect the email and the other apps. One step at a time, with the words to say.</p><a class="btn" href="/#help=sim,bank,email,apps&phone=android" target="_blank">Next: block the SIM</a></section>
      <details id="before" hidden><summary>Earlier places</summary><ul class="rows" id="list"></ul></details>
      <p class="mute">If the phone is off or offline, or the app is stopped or removed, you see only the last place. A thief can also send a wrong place. The map pictures come from OpenStreetMap, so it can see which area you look at. Google sees the place if you open Google Maps.</p><button class="btn txt" data-close>Close and forget</button>`, (b) => { if ("close" in b.dataset) location.replace("/"); });
    const google = (p) => `https://www.google.com/maps/search/?api=1&query=${p.lat}%2C${p.lon}`;
    function draw() {
      tell(silent); if (!places.length) return;
      const p = places[0], f = freshness(p, now());
      if ($("#fresh").textContent !== f.title) $("#fresh").textContent = f.title;
      $("#fresh").classList.toggle("old", f.old); $("#more").textContent = f.more; $("#more").hidden = !f.more;
      $("#when").textContent = `${clockTime(p.t)} (${ago(now() - p.t)})`; $("#exact").textContent = exact(p.acc); $("#batt").textContent = battery(p); $("#google").href = google(p); $("#has").hidden = false;
    }
    async function take(r) {
      late = r.now - Math.floor(Date.now() / 1000);
      if (r.places.length) {
        const read = await Promise.all(r.places.map(([, text]) => openPlace(me.key, me.pub, text, me.pid).catch(() => null)));
        if (!$("#map")) return;
        // The time inside each place decides, not the order the server gives.
        places = read.filter(Boolean).sort((x, y) => y.c - x.c); newest = r.places[0][0];
        if (places.length) {
          $("#map").hidden = false; map ??= openMap($("#map")); map.show(places);
          $("#before").hidden = places.length < 2; $("#list").innerHTML = places.slice(1).map((q) => `<li><span>${clockTime(q.t)}<small>${exact(q.acc)}</small></span><a class="mini" href="${google(q)}" ${outside} aria-label="Open ${clockTime(q.t)} in Google Maps">Open</a></li>`).join("");
        }
      }
      draw();
    }
    await take(me);
    const end = whileVisible(async () => {
      const r = await ask({ do: "look", id: link.id, session: me.session, n: newest });
      if (!$("#map")) return;
      if (r.error === "wrong") return askPin(link, "Please type the PIN again. If it does not work any more, the owner changed it.");
      silent = r.error ? `${say(r.error)} You see the last place that arrived.` : "";
      if (r.error) draw(); else await take(r);
    }, () => POLL_MS);
    stop = () => { end(); map?.close(); };
  }

  // ---------- The owner ----------
  const LIMITS = `<ul class="dots"><li>If the phone is off or offline, or the app is stopped or removed, you see only the last place. A thief can do this.</li><li>We cannot promise that a phone will be found. Also use Google\u2019s own page, <a href="https://www.google.com/android/find" ${outside}>android.com/find</a>.</li><li>The phone sends its place to our server. The server locks it with a key that only your people can open, and does not save the open place. The newest 20 places stay. Everything is deleted after 30 days without an update.</li></ul>`;
  const STOP = `<p>Open the owner page and tap \u201cDelete everything\u201d. Then remove the OwnTracks app from your phone.</p>`;
  /** The first question. Each phone has its own best way. */
  function choose() {
    show(`<h1>Find my phone</h1><p>Set this up once, while you still have your phone. After a theft, a person you trust can find it and lock it in a few taps.</p><p><b>Which phone do you want to protect?</b></p>
      <div class="choice"><button data-android><div>Android<span>Samsung, Google, Xiaomi and most others</span></div></button><button data-iphone><div>iPhone<span>Made by Apple</span></div></button></div>${msg}
      <button class="btn txt" data-key>I have an owner key</button>`, (b) => ("android" in b.dataset ? intro() : "iphone" in b.dataset ? iphone() : enter()));
  }
  /** Apple does not let other apps do this as well as its own Find My, so we only help to set that up. Nothing is sent or saved. */
  function iphone() {
    const steps = `${location.origin}/#help=phone,sim,bank,email,apps&phone=iphone`, words = "If I call you and say that my iPhone was stolen, please open this link and do the steps with me. Please pin this message now.";
    show(`<h1>Set up your iPhone once</h1><p>On an iPhone, Apple\u2019s own Find My is the best way. A person in your Apple family can see it on a map and lock it from their own Apple device. They need no PIN from us.</p>
      <section class="sect"><h2>Do this now</h2><ol class="nums"><li>Open Settings and tap your name, then <b>Find My</b>. Turn on <b>Find My iPhone</b> and <b>Send Last Location</b>.</li><li>In Settings, open <b>Family</b> or <b>Family Sharing</b> and add a person you trust. Then tap <b>Location Sharing</b> and share your location with them.</li><li>In Settings, open <b>Face ID & Passcode</b> (or Touch ID & Passcode) and turn on <b>Stolen Device Protection</b>. It needs iOS 17.3 or newer.</li><li>Nobody in your family has an Apple device? Learn your Apple Account password by heart. Then you can sign in at <a href="https://www.icloud.com/find" ${outside}>icloud.com/find</a> on any device. You do not need a code there.</li></ol><a class="btn two" href="https://support.apple.com/101593" ${outside}>Read Apple\u2019s help page${out}</a></section>
      <section class="sect"><h2>Send them the steps</h2><p>This link shows a person you trust what to do, one step at a time. It holds nothing private.</p><button class="btn" data-steps>Send the steps</button><p id="ok" class="note" role="status" hidden></p></section>
      <section class="lockit"><h2>If your iPhone is stolen</h2><ol class="nums"><li>Call the person you trust.</li><li>They open the <b>Find My</b> app, tap <b>Devices</b> and choose your iPhone.</li><li>They turn on <b>Lost Mode</b>. It locks the iPhone when it is online.</li></ol></section>
      <p class="mute">Find My and a passcode must be on before the theft. Menus can look different on some versions.</p><button class="btn txt" data-other>I have an Android phone</button>`, async (b) => {
      if ("other" in b.dataset) return intro();
      if (navigator.share) { try { await navigator.share({ text: words, url: steps }); return; } catch (e) { if (e.name === "AbortError") return; } }
      try { await navigator.clipboard.writeText(`${words}\n${steps}`); tell("The message is copied. Paste it into a chat with the person you trust.", "#ok"); } catch { tell(`Copy this link: ${steps}`, "#ok"); }
    });
  }
  async function intro() {
    show(`<h1>Set up your Android phone</h1><p class="beta">${BETA}</p><p>Your Android phone sends its place through a free app, OwnTracks. One or two people you trust get a private link. They see nothing until you tell them a PIN. Then they see its last place, and can lock it on Google\u2019s page.</p>
      <div class="note"><b>Use this only on your own phone.</b> The people you choose can see where you are when they have the PIN.</div>${msg}
      <button class="btn" data-make>Set it up</button><button class="btn two" data-key>I have an owner key</button>
      <section class="sect"><h2>What you should know</h2>${LIMITS}</section><section class="sect"><h2>How to stop</h2>${STOP}</section>`, (b) => ("make" in b.dataset ? make() : enter()));
    const r = await ask({ do: "check" });
    if (r.error && $("[data-make]")) { tell(say(r.error)); for (const b of main.querySelectorAll("button")) b.disabled = true; }
  }
  const personFields = (n, title) => `<fieldset><legend>${title}</legend><label for="name${n}">Name<input id="name${n}" maxlength="30" autocomplete="off"></label>${pinField("pin" + n, "6-digit PIN for this person")}<button class="link" data-random="pin${n}">Make ${n === 1 ? "another" : "a"} PIN</button></fieldset>`;
  const randomPin = (id) => { let pin; do pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, "0"); while (weakPin(pin)); $("#" + id).value = pin; };
  function make() {
    show(`<h1>Who do you trust?</h1><p>Choose one or two people. Each one gets a link and a PIN.</p><p><b>Write the PIN on paper and do not send it now.</b> Tell it only when your phone is gone. We made one for you. You can change it, but do not use a birthday or a PIN you use somewhere else.</p>
      ${personFields(1, "First person")}<details><summary>Add a second person</summary>${personFields(2, "Second person")}</details>
      <label class="tick" for="mine"><input type="checkbox" id="mine"><span>This is my own phone.</span></label>${msg}<button class="btn" data-next>Next</button>`, (b) => (b.dataset.random ? randomPin(b.dataset.random) : busy(b, "Making the keys\u2026", save)));
    randomPin("pin1");
    async function save() {
      const people = [1, 2].map((n) => ({ name: $("#name" + n).value.trim(), pin: pinFrom("pin" + n) })).filter((p, i) => i === 0 || p.name || p.pin);
      for (const p of people) { if (!p.name) return tell("Please write a name for each person."); const bad = pinWrong(p.pin); if (bad) return tell(`${p.name}: ${bad}`); }
      if (people[1]?.pin === people[0].pin) return tell("Use a different PIN for each person.");
      if (!$("#mine").checked) return tell("Please confirm that this is your own phone.");
      const key = random(20), owner = await ownerFrom(key), send = b64(random(32));
      const r = await ask({ do: "create", id: owner.id, auth: owner.auth, send, people: await Promise.all(people.map((p, i) => makePerson(owner, "ab"[i], p.name, p.pin))) });
      if (r.error) return tell(say(r.error));
      showKey(toPaper(key), owner, send);
    }
  }
  function showKey(paper, owner, send) {
    show(`<h1>Write down your owner key</h1><p>With this key you can change a PIN, remove a person or delete everything. <b>We show it only once.</b></p><p class="key" id="key">${paper}</p>
      <div class="note"><b>Keep it on paper or on another device, not on this phone.</b> Write the PINs next to it. If you lose the key, nobody can get it back. Then stop OwnTracks on the phone, and everything is deleted after 30 days.</div>
      <label class="tick" for="wrote"><input type="checkbox" id="wrote"><span>I wrote down the owner key and the PINs.</span></label>${msg}<button class="btn" data-next>Next</button>`, () => ($("#wrote").checked ? guide(owner, send) : tell("Please write them down first.")));
  }
  function enter(note = "") {
    show(`<h1>Open the owner page</h1><label for="okey">Your owner key<input id="okey" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="60"></label><p class="mute">It has 32 letters and numbers. We do not save it in this browser.</p>${msg}<button class="btn" data-go>Open</button>`, (b) => busy(b, "Opening\u2026", async () => {
      const key = fromPaper($("#okey").value); if (!key) return tell("This is not a complete owner key. Please check each letter.");
      const owner = await ownerFrom(key), r = await ask({ do: "owner", id: owner.id, auth: owner.auth });
      if (r.error) return tell(r.error === "wrong" ? "This owner key does not work. Everything may already be deleted." : say(r.error));
      $("#okey").value = ""; await ownerPage(owner, "", r);
    }));
    tell(note); $("#okey").addEventListener("keydown", (e) => { if (e.key === "Enter") $("[data-go]").click(); });
  }
  /** Connecting OwnTracks, one small step on each screen. The page looks for the first place by itself.
      since: the last place before this. An older place does not prove that the new connection works. */
  function guide(owner, send, step = 1, since = 0) {
    const c = ownTracksConfig(location.origin, owner.id, send), next = (t) => `<button class="btn" data-next>${t}</button>`;
    const PAGES = [
      ["Get the OwnTracks app", `<p>It is free. It sends the place of this phone to your private page.</p><a class="btn" href="${APP}" ${outside}>Open Google Play${out}</a>
        <p>Install it and open it once. When it asks:</p><ul class="dots"><li>Notifications: <b>Allow</b></li><li>Location: <b>Precise</b>, then <b>Allow all the time</b></li></ul><button class="btn two" data-next>I did this</button>`],
      ["Let us fill in the settings", `<p>In OwnTracks, open the menu, then <b>Preferences</b>, then <b>Remote Control</b>. Turn on <b>Allow external configuration</b>. When it asks, tap <b>Enable</b>.</p><p class="mute">An older version does not have this switch. Then just go on.</p>${next("It is on")}`],
      ["Connect", `<p>Tap the button. OwnTracks opens with a list of settings. Tap <b>Apply</b> at the bottom, then come back here.</p><p class="mute">An older version has a save sign at the top.</p><a class="btn" id="own" href="${esc(ownTracksLink(c))}">Connect OwnTracks</a><button class="btn two" data-next>I did this</button>
        <details><summary>The button does not work? Do it by hand</summary><p>In OwnTracks, open Preferences, Connection, and type this:</p><dl class="hand">${[["Mode", "HTTP"], ["URL", c.url], ["Device ID", c.deviceId], ["Tracker ID", c.tid], ["Username", c.username], ["Password", c.password]].map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl><p>Then go to the map, tap the sign for the monitoring mode and choose \u201cSignificant Changes\u201d. In Preferences, Reporting, leave \u201cExtended data\u201d on. It sends the battery level.</p></details>`],
      ["Send the first place", `<p>Open the OwnTracks map and tap the <b>arrow sign</b> at the top. Then come back here.</p><p class="wait" role="status"><i></i>Waiting for your phone\u2026</p><p class="mute">This page changes by itself when the place arrives. Nothing after a minute? Check that location and internet are on, then tap the arrow sign again.</p><button class="btn two" data-back>Go back one step</button><button class="btn txt" data-later>Do this later</button>`],
    ];
    const [title, body] = PAGES[step - 1];
    show(`<p class="mute">Step ${step} of ${PAGES.length}</p><div class="bar" aria-hidden="true">${PAGES.map((_, i) => `<i class="${i < step ? "on" : ""}"></i>`).join("")}</div><h1>${title}</h1>${body}${msg}${step === 1 ? `<p class="mute">If this page starts again, choose \u201cI have an owner key\u201d and type the key from your paper.</p>` : ""}`, (b) => {
      if ("next" in b.dataset) guide(owner, send, step + 1, since);
      if ("back" in b.dataset) guide(owner, send, step - 1, since);
      if ("later" in b.dataset) return ownerPage(owner, send);
    });
    if (step < 3) return;
    const look = async () => {
      const r = await ask({ do: "owner", id: owner.id, auth: owner.auth });
      if (!$(".bar")) return;
      if (r.error) { if (step === 4) tell(say(r.error)); return; }
      tell(""); if (r.got > since) connected(owner, send, r);
    };
    stop = whileVisible(look, () => 5000);
  }
  function connected(owner, send, r) {
    show(`<div class="yes">${tickSign}</div><h1>Your phone is connected</h1><p>Its first place has arrived. Two small things keep it working:</p>
      <ol class="nums"><li>Open the phone\u2019s Settings, then Apps, OwnTracks, Battery. Choose <b>Unrestricted</b>. If not, Android may stop the app. Some brands need more: see <a href="https://dontkillmyapp.com" ${outside}>dontkillmyapp.com</a>.</li><li>In OwnTracks, open Preferences, then Remote Control. Turn <b>Allow external configuration</b> off again.</li></ol>
      <button class="btn" data-go>Next: send the private link</button>`, () => ownerPage(owner, send, r));
  }
  async function ownerPage(owner, send, first) {
    const act = (more = {}) => ask({ do: "owner", id: owner.id, auth: owner.auth, ...more });
    let got = first ?? await act(), people = [];
    if (got.error) return enter(say(got.error));
    const names = async () => { people = await Promise.all(got.people.map(async (p) => ({ slot: p.slot, ...(await openBox(owner, p.slot, p.box)) }))); };
    await names();
    const linkOf = (p) => `${location.origin}/find.html#${makeLink(owner.id, p.secret)}`;
    const status = () => { const on = got.got > 0, p = $("#status"); if (!p) return; const words = on ? `Connected. Last update: ${ago(got.now - got.got)}.` : "Not connected yet. No place has arrived."; if (p.textContent !== words) p.textContent = words; p.classList.toggle("old", !on); };
    const connect = () => (send
      ? `<p>Four small steps, one at a time. Do them on the phone you want to find.</p><button class="btn${got.got > 0 ? " two" : ""}" data-guide>Connect ${got.got > 0 ? "again" : "this phone"}</button>`
      : `<p>To connect a phone, or connect it again, make a new connection. The old connection then stops.</p><button class="btn two" data-new>Make a new connection</button>`);
    function draw(note = "") {
      show(`<h1>Your phone and your people</h1><p class="beta">${BETA}</p><p id="status" class="fresh" role="status"></p>${msg}<p id="ok" class="note" role="status" hidden></p>
        <section class="sect"><h2>1. Send the links</h2><p>Send each person their own link. Do not send the PIN with it.</p><ul class="rows people">${people.map((p) => `<li><span>${esc(p.name)}</span><button data-share="${p.slot}" aria-label="Send the link to ${esc(p.name)}">Send link</button><button data-pin="${p.slot}" aria-label="Change the PIN of ${esc(p.name)}">Change PIN</button><button data-remove="${p.slot}" aria-label="Remove ${esc(p.name)}">Remove</button></li>`).join("") || "<li><span>Nobody yet.</span></li>"}</ul>${people.length < 2 ? `<button class="btn two" data-add>Add a person</button>` : ""}</section>
        <section class="sect"><h2>2. Connect your Android phone</h2>${connect()}</section>
        <section class="sect"><h2>3. Let them lock it too</h2><p>On this phone, open Settings, then Google, All services, Theft protection. Turn on <b>Remote Lock</b> and verify your phone number. Your phone needs a screen lock and Google\u2019s Find Hub turned on. After a theft, a person you trust can lock the screen with your phone number. If you add a security question, they need the answer too. Nobody can open it or change your screen lock this way.</p></section>
        <section class="sect"><h2>If your phone is stolen</h2><p>Call your people and tell each one their PIN. They see the last place, and they can lock the phone on Google\u2019s page. When you have the phone back, change the PINs. The old PINs stop at once.</p><p>If a link stays locked because someone types wrong PINs, remove the person and add them again. That makes a new link.</p></section>
        <section class="sect"><h2>How to stop</h2>${STOP}<button class="btn two" data-delete>Delete everything</button></section>
        <button class="btn" data-leave>Finish and close</button><p class="mute">Your owner key is not saved here. You need it to open this page again.</p>`, click);
      status(); tell(note, "#ok");
      stop = whileVisible(async () => { const r = await act(); if (!$("#status")) return; if (r.error) { if (r.error === "wrong") enter(); return; } got = r; status(); }, () => (got.got ? 60_000 : 5000));
    }
    async function change(more, note) { const r = await act(more); if (r.error) { tell(say(r.error)); return false; } got = r; await names(); draw(note); return true; }
    async function click(b) {
      const d = b.dataset, p = people.find((x) => x.slot === (d.share ?? d.pin ?? d.remove));
      if (d.share) {
        const words = `This is a private link to find my phone. Please pin this message, so you can find it fast. It shows nothing now. If my phone is stolen, I will tell you a PIN.`;
        if (navigator.share) { try { await navigator.share({ text: words, url: linkOf(p) }); return; } catch (e) { if (e.name === "AbortError") return; } }
        try { await navigator.clipboard.writeText(`${words}\n${linkOf(p)}`); tell(`The link for ${p.name} is copied. Paste it into a message to ${p.name}.`, "#ok"); } catch { tell(`Copy this link for ${p.name}: ${linkOf(p)}`, "#ok"); }
        $("#ok").scrollIntoView({ block: "center" });
      }
      if (d.pin) personPage(p);
      if ("add" in d) personPage(null);
      if (d.remove) sure(`Remove ${p.name}?`, "The link stops at once. This person sees nothing more.", "Remove", () => change({ change: "remove", slot: p.slot }, `${p.name} is removed.`));
      if ("delete" in d) sure("Delete everything?", "All places, links and PINs are deleted now. You cannot undo this. Also remove the OwnTracks app, or it keeps sending its place to our server, which throws it away.", "Delete everything", async () => {
        const r = await act({ change: "delete" }); if (r.error) { tell(say(r.error)); return; }
        show(`<h1>Everything is deleted</h1><p>All places, links and PINs are gone from our database.</p><div class="note"><b>One more step:</b> remove the OwnTracks app from your phone. It still sends its place until you do, but nothing is saved.</div><a class="btn" href="/">Back to ThiefMind</a>`, () => {});
      });
      if ("new" in d) await busy(b, "Making it\u2026", async () => { const next = b64(random(32)), r = await act({ change: "send", send: next }); if (r.error) return tell(say(r.error)); guide(owner, next); });
      if ("guide" in d) guide(owner, send, 1, got.got);
      if ("leave" in d) location.replace("/");
    }
    function sure(title, words, yes, run) {
      show(`<h1>${esc(title)}</h1><p>${words}</p>${msg}<button class="btn" data-yes>${yes}</button><button class="btn two" data-no>Go back</button>`, (b) => ("yes" in b.dataset ? busy(b, "One moment\u2026", run) : draw()));
    }
    function personPage(p) {
      show(`<h1>${p ? `New PIN for ${esc(p.name)}` : "Add a person"}</h1>${p ? "<p>The old PIN and the old places stop at once. The link stays the same.</p>" : `<label for="name1">Name<input id="name1" maxlength="30" autocomplete="off"></label>`}${pinField("pin1", "6-digit PIN")}<button class="link" data-random="pin1">Make a PIN for me</button><p>Write the PIN on paper, next to your owner key.</p>${msg}<button class="btn" data-save>Save</button><button class="btn two" data-no>Go back</button>`, (b) => {
        if (b.dataset.random) return randomPin("pin1");
        if ("no" in b.dataset) return draw();
        return busy(b, "Making the keys\u2026", async () => {
          const pin = pinFrom("pin1"), name = p?.name ?? $("#name1").value.trim(); if (!name) return tell("Please write a name."); const bad = pinWrong(pin); if (bad) return tell(bad);
          const slot = p?.slot ?? (people.some((x) => x.slot === "a") ? "b" : "a");
          await change({ change: "person", person: await makePerson(owner, slot, name, pin, p?.secret) }, p ? `${name} has a new PIN. The old PIN does not work any more.` : `${name} is added. Now send the link.`);
        });
      });
    }
    draw();
  }

  // A page that the browser kept in memory must not come back with keys on it.
  addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });
  addEventListener("hashchange", () => location.reload());
  const hash = location.hash.slice(1), link = readLink(hash);
  if (link) askPin(link); else { choose(); if (hash) tell("This link is not complete. Ask for it again."); }
}
