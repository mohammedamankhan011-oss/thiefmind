/**
 * "Find my phone". The phone sends its place to createPlaceHandler. The page talks to createFindHandler.
 * The server locks each place for each person before saving it, and cannot open it again.
 * Never logged: places, PIN proofs, secrets and internet addresses.
 *
 * In the database, for each setup (all of it disappears after 30 days without an update):
 *   v:<id>  owner, send   hashes of the two passwords
 *           a, b          one trusted person each: password hash, PIN check, public key, locked private key
 *           p:<pid>:<n>   locked places. n goes round, so only the newest 20 stay
 *           n, last, got  counters and times. No place
 *   c:<id>  one minute, while a setup is made. day:<date> counts new setups
 *   f:<..>  wrong PIN tries, 15 minutes.   s:<..>  a person who gave the right PIN, 2 hours.   g:<id>  save slowly, 2 seconds
 */
import { createECDH, createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { sealPlace } from "../public/vault.js";
import { createLimiter } from "./understand.js";
import { storeFromEnv } from "./store.js";

export const KEEP_PLACES = 20;
export const KEEP_SECONDS = 30 * 24 * 3600;
export const MAX_TRIES = 5;
export const LOCK_SECONDS = 15 * 60;
export const SESSION_SECONDS = 2 * 3600;
/** Newer places than this after the last one are skipped, to keep the free database plan. A manual send always counts. */
export const MIN_GAP_SECONDS = 55;
const NEW_PER_DAY = 200, MAX_BODY = 6000, SLOTS = ["a", "b"];

const scrypt = promisify(scryptCallback);
const hash = (text) => createHash("sha256").update(text).digest("base64url");
const same = (a, b) => typeof a === "string" && typeof b === "string" && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const slow = async (proof, salt) => (await scrypt(proof, salt, 32)).toString("base64url");
const json = (status, body) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const object = (flat) => { const o = Object.create(null); if (Array.isArray(flat)) for (let i = 0; i < flat.length; i += 2) o[flat[i]] = flat[i + 1]; return o; };
const text = (value, min, max = min) => typeof value === "string" && value.length >= min && value.length <= max && /^[\w-]+$/.test(value);
const isId = (v) => text(v, 22), isKey = (v) => text(v, 43);
const isPoint = (pub) => { if (!text(pub, 87)) return false; try { const e = createECDH("prime256v1"); e.generateKeys(); e.computeSecret(Buffer.from(pub, "base64url")); return true; } catch { return false; } };
const isPerson = (p) => SLOTS.includes(p?.slot) && isKey(p.auth) && isKey(p.proof) && isPoint(p.pub) && text(p.wrap, 150, 400) && text(p.box, 60, 400);
const person = (v, slot) => (v[slot] ? JSON.parse(v[slot]) : null);
const limit = (perPerson, total) => ({ perPerson, personMs: 10 * 60_000, total, totalMs: 10 * 60_000 });
const from = (request) => request.headers.get("x-real-ip") ?? "unknown";

/** What we keep from an OwnTracks message, or null. Wi-Fi names and everything else are dropped. Times are in seconds. */
export function readPlace(message, now) {
  const number = (v, min, max) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null);
  if (message?._type !== "location") return null;
  const lat = number(message.lat, -90, 90), lon = number(message.lon, -180, 180), oldest = now - KEEP_SECONDS;
  // tst is when the place was measured. created_at is when the phone wrote this message: a ping repeats an old place.
  const measured = number(message.tst, oldest, now + 300), sent = message.created_at === undefined ? measured : number(message.created_at, oldest, now + 300);
  if (lat === null || lon === null || measured === null || sent === null) return null;
  return {
    manual: message.t === "u",
    sent: Math.min(Math.floor(sent), now),
    place: {
      lat: +lat.toFixed(6), lon: +lon.toFixed(6), t: Math.min(Math.floor(measured), now), c: Math.min(Math.floor(sent), now),
      acc: Math.round(number(message.acc, 0, 1e6) ?? -1), batt: Math.round(number(message.batt, 0, 100) ?? -1), charging: message.bs === 2 || message.bs === 3,
    },
  };
}

/**
 * POST /api/place, from OwnTracks. The app sends a message again until it gets a 2xx, for weeks.
 * So a message that can never be saved gets 200 too. Only "try again later" gets 429 or 503.
 */
export function createPlaceHandler({ getStore = storeFromEnv, allow = createLimiter(Date.now, limit(200, 5000)), clock = Date.now } = {}) {
  const fine = () => json(200, []);
  return async (request) => {
    const [, id, send] = /^([\w-]{22}):([\w-]{43})$/.exec(Buffer.from(/^Basic ([\w+/=]{1,200})$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? "", "base64").toString()) ?? [];
    if (!id) return json(401, { error: "not_allowed" });
    if (!allow(from(request))) return json(429, { error: "too_many" });
    const now = Math.floor(clock() / 1000);
    let got = null;
    try {
      if (Number(request.headers.get("content-length")) <= MAX_BODY) {
        const body = await request.text();
        if (body.length <= MAX_BODY) got = readPlace(JSON.parse(body), now);
      }
    } catch { /* Not JSON. */ }
    if (!got) return fine();
    const store = getStore();
    if (!store) return json(503, { error: "off" });
    try {
      const v = object((await store.run(["HGETALL", `v:${id}`]))[0]);
      if (!same(v.send, hash(send))) return fine();
      const after = got.sent - Number(v.last ?? 0);
      if (after <= 0 || (after < MIN_GAP_SECONDS && !got.manual)) return fine();
      // One save at a time for each phone.
      if ((await store.run(["SET", `g:${id}`, "1", "NX", "EX", "2"]))[0] !== "OK") return json(429, { error: "too_many" });
      const n = Number(v.n ?? 0) + 1, fields = [];
      for (const p of SLOTS.map((slot) => person(v, slot))) if (p) fields.push(`p:${p.pid}:${n % KEEP_PLACES}`, `${n}:${await sealPlace(p.pub, got.place, p.pid)}`);
      const [, , exists] = await store.together(
        ["HSET", `v:${id}`, "n", String(n), "last", String(got.sent), "got", String(now), ...fields],
        ["EXPIRE", `v:${id}`, String(KEEP_SECONDS)],
        ["HEXISTS", `v:${id}`, "owner"],
      );
      // The owner deleted everything in this moment, so this must not bring it back.
      if (!exists) await store.run(["DEL", `v:${id}`]);
      return fine();
    } catch {
      return json(503, { error: "store" });
    }
  };
}

/** POST /api/find, from our own page. Each wrong answer looks the same, so nobody learns if a link exists. */
export function createFindHandler({ getStore = storeFromEnv, clock = Date.now, limits = {} } = {}) {
  const allow = Object.fromEntries(Object.entries({ create: limit(10, 100), open: limit(30, 600), look: limit(200, 5000), owner: limit(200, 2000) }).map(([k, l]) => [k, createLimiter(clock, limits[k] ?? l)]));
  const no = () => json(403, { error: "wrong" }), bad = () => json(400, { error: "bad_request" });
  const seconds = () => Math.floor(clock() / 1000);
  const setup = async (store, id) => object((await store.run(["HGETALL", `v:${id}`]))[0]);
  const keep = async (p) => { const salt = randomBytes(16).toString("base64url"); return JSON.stringify({ pid: randomBytes(9).toString("base64url"), auth: hash(p.auth), salt, pin: await slow(p.proof, salt), pub: p.pub, wrap: p.wrap, box: p.box }); };
  const places = (v, pid) => Object.keys(v).filter((k) => k.startsWith(`p:${pid}:`));
  const newest = (v, pid) => places(v, pid).map((k) => { const at = v[k].indexOf(":"); return [Number(v[k].slice(0, at)), v[k].slice(at + 1)]; }).sort((x, y) => y[0] - x[0]);

  const actions = {
    /** Is the database there? Uses no command. */
    check: async () => json(200, { on: true }),

    async create(store, { id, auth, send, people }) {
      if (!isId(id) || !isKey(auth) || !isKey(send) || !Array.isArray(people) || !people.length || people.length > 2 || !people.every(isPerson) || new Set(people.map((p) => p.slot)).size !== people.length) return bad();
      const day = `day:${new Date(clock()).toISOString().slice(0, 10)}`;
      const [, made] = await store.together(["SET", day, "0", "NX", "EX", "172800"], ["INCR", day]);
      if (made > NEW_PER_DAY) return json(429, { error: "too_many" });
      // Never write over a setup that exists. The short claim stops two at the same moment.
      const [mineNow, taken] = await store.together(["SET", `c:${id}`, "1", "NX", "EX", "60"], ["HEXISTS", `v:${id}`, "owner"]);
      if (mineNow !== "OK" || taken) return no();
      const fields = [];
      for (const p of people) fields.push(p.slot, await keep(p));
      await store.together(["HSET", `v:${id}`, "owner", hash(auth), "send", hash(send), ...fields], ["EXPIRE", `v:${id}`, String(KEEP_SECONDS)]);
      return json(200, { ok: true });
    },

    /** Link + PIN. The try is counted before it is checked, so many tries at once do not help. */
    async open(store, { id, auth, proof }) {
      if (!isId(id) || !isKey(auth) || !isKey(proof)) return bad();
      const mine = hash(auth), tries = `f:${hash(id + mine)}`;
      const [, count, flat] = await store.together(["SET", tries, "0", "NX", "EX", String(LOCK_SECONDS)], ["INCR", tries], ["HGETALL", `v:${id}`]);
      if (count > MAX_TRIES) return json(429, { error: "locked" });
      const v = object(flat), p = SLOTS.map((slot) => person(v, slot)).find((x) => x && same(x.auth, mine));
      // Do the slow work for a wrong link too, so the time says nothing.
      const right = same(await slow(proof, p?.salt ?? "no such link here"), p?.pin ?? "");
      if (!right) {
        if (count < MAX_TRIES) return no();
        await store.run(["EXPIRE", tries, String(LOCK_SECONDS)]);
        return json(429, { error: "locked" });
      }
      // Give back this one try, but not the wrong ones: a thief with the link may be trying at the same time.
      const session = randomBytes(32).toString("base64url");
      await store.together(["SET", tries, "1", "NX", "EX", String(LOCK_SECONDS)], ["DECR", tries], ["SET", `s:${hash(session)}`, `${id} ${p.pid}`, "EX", String(SESSION_SECONDS)]);
      return json(200, { session, pid: p.pid, pub: p.pub, wrap: p.wrap, now: seconds(), places: newest(v, p.pid) });
    },

    /** Every 15 seconds while the page is visible. n is the newest place the page already has. */
    async look(store, { id, session, n }) {
      if (!isId(id) || !isKey(session) || !Number.isInteger(n)) return bad();
      const [who, flat] = await store.run(["GET", `s:${hash(session)}`], ["HGETALL", `v:${id}`]);
      const v = object(flat), p = SLOTS.map((slot) => person(v, slot)).find((x) => x && who === `${id} ${x.pid}`);
      if (!p) return no();
      const list = newest(v, p.pid);
      return json(200, { now: seconds(), places: list.length && list[0][0] > n ? list : [] });
    },

    /** Everything the owner can do. Always needs the owner's password. */
    async owner(store, { id, auth, change, person: next, slot, send }) {
      if (!isId(id) || !isKey(auth)) return bad();
      const v = await setup(store, id), key = `v:${id}`;
      if (!same(v.owner, hash(auth))) return no();
      if (change === "delete") { await store.run(["DEL", key, `c:${id}`, `g:${id}`]); return json(200, { ok: true }); }
      const write = async (...commands) => {
        const [ttl] = await store.run(["TTL", key]);
        // Changes do not make it live longer. If it was deleted in this moment, it stays deleted.
        const done = await store.together(...commands, ["HEXISTS", key, "owner"], ["EXPIRE", key, String(Math.max(ttl, 1))]);
        if (!done.at(-2)) await store.run(["DEL", key]);
      };
      // Every place that does not belong to the other person goes, also one that was saved late for an older PIN.
      const forget = (s) => { const other = person(v, s === "a" ? "b" : "a"), gone = Object.keys(v).filter((k) => k.startsWith("p:") && !(other && k.startsWith(`p:${other.pid}:`))); return gone.length ? [["HDEL", key, ...gone]] : []; };
      if (change === "person") {
        if (!isPerson(next)) return bad();
        await write(["HSET", key, next.slot, await keep(next)], ...forget(next.slot));
      } else if (change === "remove") {
        if (!SLOTS.includes(slot)) return bad();
        await write(["HDEL", key, slot], ...forget(slot));
      } else if (change === "send") {
        if (!isKey(send)) return bad();
        await write(["HSET", key, "send", hash(send)], ["HDEL", key, "got", "last"]);
      } else if (change !== undefined) return bad();
      const now = change ? await setup(store, id) : v;
      return json(200, { now: seconds(), got: Number(now.got ?? 0), people: SLOTS.filter((s) => now[s]).map((s) => ({ slot: s, box: person(now, s).box })) });
    },
  };

  return async (request) => {
    const site = request.headers.get("sec-fetch-site");
    if (site && site !== "same-origin") return json(403, { error: "not_allowed" });
    if (!request.headers.get("content-type")?.startsWith("application/json")) return json(415, { error: "not_json" });
    if (Number(request.headers.get("content-length")) > MAX_BODY) return json(413, { error: "too_long" });
    let body;
    try {
      const got = await request.text();
      if (got.length > MAX_BODY) return json(413, { error: "too_long" });
      body = JSON.parse(got);
    } catch { return bad(); }
    if (typeof body !== "object" || !body || !Object.hasOwn(actions, body.do)) return bad();
    const store = getStore();
    if (!store) return json(503, { error: "off" });
    if (allow[body.do] && !allow[body.do](from(request))) return json(429, { error: "too_many" });
    try { return await actions[body.do](store, body); } catch { return json(503, { error: "store" }); }
  };
}
