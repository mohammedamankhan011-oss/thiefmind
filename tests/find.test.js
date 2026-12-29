import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { b64, fromPaper, linkAuth, makeLink, makePerson, openBox, openKey, openPlace, sealPlace, ownTracksConfig, ownTracksLink, ownerFrom, pinProof, random, readLink, toPaper, weakPin } from "../public/vault.js";
import { KEEP_PLACES, KEEP_SECONDS, LOCK_SECONDS, createFindHandler, createPlaceHandler, readPlace } from "../web/find.js";
import { ago, battery, exact, freshness } from "../public/find.js";
import { circle, tilesFor } from "../public/map.js";
import { createStore, storeFromEnv } from "../web/store.js";
import { fakeUpstash } from "./fake-store.js";

const START = Date.UTC(2026, 11, 28, 12), LAT = 12.971599, LON = 77.594566, wide = { create: { perPerson: 1e6, personMs: 1, total: 1e6, totalMs: 1 } };
for (const k of ["open", "look", "owner"]) wide[k] = wide.create;
let time, redis, find, place, logs, rounds;
/** PIN work is slow on purpose. Tests use fewer rounds, and one test checks the real number. */
const derive = crypto.subtle.deriveBits.bind(crypto.subtle);
beforeEach(() => {
  time = START; redis = fakeUpstash(() => time); logs = [];
  const getStore = () => createStore({ url: "https://db.test", token: "test", fetch: redis.fetch });
  find = createFindHandler({ getStore, clock: () => time, limits: wide });
  place = createPlaceHandler({ getStore, clock: () => time, allow: () => true });
  rounds = new Set(); vi.spyOn(crypto.subtle, "deriveBits").mockImplementation((how, ...rest) => { if (how.iterations) rounds.add(how.iterations); return derive(how.iterations ? { ...how, iterations: 1000 } : how, ...rest); });
  for (const how of ["log", "warn", "error", "info"]) vi.spyOn(console, how).mockImplementation((...a) => logs.push(a.join(" ")));
});
afterEach(() => { vi.restoreAllMocks(); expect(logs).toEqual([]); });

const ask = async (body, headers = {}) => { const r = await find(new Request("http://x/api/find", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) })); return { status: r.status, ...(await r.json()) }; };
/** The same request as HttpMessageProcessorEndpoint.kt in OwnTracks Android 2.6.0. */
const message = (more = {}) => ({ _type: "location", BSSID: "aa:bb:cc:dd:ee:ff", SSID: "HomeWifi", _id: "1f2e3d4c", acc: 14, alt: 900, batt: 71, bs: 1, conn: "w", created_at: time / 1000, lat: LAT, lon: LON, m: 1, source: "fused", t: "p", tid: "TM", topic: "owntracks/http/TM", tst: time / 1000 - 5, vac: 2, vel: 0, ...more });
const post = async (user, pass, body = message()) => { const r = await place(new Request("http://x/api/place", { method: "POST", headers: { authorization: "Basic " + btoa(`${user}:${pass}`), "content-type": "application/json; charset=utf-8", "x-limit-u": user, "x-limit-d": "phone" }, body: typeof body === "string" ? body : JSON.stringify(body) })); return { status: r.status, body: await r.json() }; };

async function setup(pins = ["482913", "705526"]) {
  const key = random(20), owner = await ownerFrom(key), send = b64(random(32)), secrets = pins.map(() => random(32));
  const people = await Promise.all(pins.map((pin, i) => makePerson(owner, "ab"[i], ["Asha", "Ravi"][i], pin, secrets[i])));
  expect(await ask({ do: "create", id: owner.id, auth: owner.auth, send, people })).toMatchObject({ status: 200 });
  const change = (more) => ask({ do: "owner", id: owner.id, auth: owner.auth, ...more });
  return { key, owner, send, secrets, people, pins, change, links: secrets.map((s) => makeLink(owner.id, s)), post: (body) => post(owner.id, send, body) };
}
async function open(link, pin) {
  const { id, secret } = readLink(link), { proof, wrapKey } = await pinProof(pin, secret), r = await ask({ do: "open", id, auth: await linkAuth(secret), proof });
  if (r.status !== 200) return r;
  const key = await openKey(id, wrapKey, r.wrap);
  return { ...r, id, key, read: () => Promise.all(r.places.map(([, text]) => openPlace(key, r.pub, text, r.pid))) };
}
const stored = () => JSON.stringify([...redis.data].map(([k, e]) => [k, e.value instanceof Map ? [...e.value] : e.value])) + redis.sent.join("\n");

describe("a place, from the phone to the trusted person", () => {
  test("both people see it with their own link and PIN", async () => {
    const s = await setup();
    expect(await s.post()).toEqual({ status: 200, body: [] });
    for (const i of [0, 1]) expect(await (await open(s.links[i], s.pins[i])).read()).toEqual([{ lat: LAT, lon: LON, t: time / 1000 - 5, c: time / 1000, acc: 14, batt: 71, charging: false }]);
  });
  test("no plain place, PIN, secret or Wi-Fi name is in the database, in what we send to it, or in the logs", async () => {
    const s = await setup(); await s.post(); await open(s.links[0], s.pins[0]); await open(s.links[0], "111222"); await s.change({ change: "remove", slot: "b" });
    const all = stored();
    for (const bad of [String(LAT), String(LON), "12.97", "77.59", ...s.pins, "111222", "HomeWifi", "aa:bb", "Asha", "Ravi", s.send, s.owner.auth, b64(s.owner.box), b64(s.key), toPaper(s.key), ...s.links, ...s.secrets.map(b64), ...await Promise.all(s.secrets.map(linkAuth)), ...s.people.map((p) => p.proof)]) expect(all.includes(bad), bad).toBe(false);
  });
  test("the sending password can never read a place", async () => {
    const s = await setup(); await s.post();
    expect((await post(s.owner.id, s.send)).body).toEqual([]);
    expect((await ask({ do: "owner", id: s.owner.id, auth: s.send })).status).toBe(403);
    expect((await ask({ do: "open", id: s.owner.id, auth: s.send, proof: s.send })).status).toBe(403);
    expect((await ask({ do: "look", id: s.owner.id, session: s.send, n: 0 })).status).toBe(403);
  });
  test("the owner page gets times and names, but no place", async () => {
    const s = await setup(); expect((await s.change()).got).toBe(0); await s.post();
    const r = await s.change();
    expect(Object.keys(r).sort()).toEqual(["got", "now", "people", "status"]); expect(r.got).toBe(time / 1000);
    const box = await openBox(s.owner, "a", r.people[0].box);
    expect([box.name, makeLink(s.owner.id, box.secret)]).toEqual(["Asha", s.links[0]]);
  });
  test("a new place comes with the next look, and only the newest 20 are kept", async () => {
    const s = await setup(); await s.post(); const me = await open(s.links[0], s.pins[0]);
    const look = (n) => ask({ do: "look", id: me.id, session: me.session, n });
    expect((await look(1)).places).toEqual([]);
    for (let i = 0; i < 24; i++) { time += 60_000; await s.post(message({ lat: i })); }
    const { places } = await look(1);
    expect(places).toHaveLength(KEEP_PLACES);
    expect((await openPlace(me.key, me.pub, places[0][1], me.pid)).lat).toBe(23);
    expect((await openPlace(me.key, me.pub, places[19][1], me.pid)).lat).toBe(4);
  });
  test("a locked place cannot be opened by the other person, or moved to another setup, or changed", async () => {
    const s = await setup(); await s.post(); const [a, b] = [await open(s.links[0], s.pins[0]), await open(s.links[1], s.pins[1])], text = a.places[0][1];
    await expect(openPlace(b.key, b.pub, text, b.pid)).rejects.toThrow();
    await expect(openPlace(a.key, a.pub, text, "other")).rejects.toThrow();
    const at = text.length - 9; await expect(openPlace(a.key, a.pub, text.slice(0, at) + (text[at] === "A" ? "B" : "A") + text.slice(at + 1), a.pid)).rejects.toThrow();
    expect(b.places[0][1].length).toBe(text.length);
  });
});

test("a fake place with web code, planted in the database with the public key, is refused", async () => {
  const s = await setup(); await s.post(); const me = await open(s.links[0], s.pins[0]), real = (await me.read())[0];
  const plant = async (more) => openPlace(me.key, me.pub, await sealPlace(me.pub, { ...real, ...more }, me.pid), me.pid);
  for (const more of [{ lat: "<img src=x>" }, { acc: "<b>" }, { t: null }, { lon: 999 }]) await expect(plant(more)).rejects.toThrow("not a place");
  expect(await plant({ extra: "<b>", charging: "<b>" })).toEqual(real);
});

describe("PIN and link", () => {
  test("a PIN always gets 200,000 rounds, in the setup and at the link", async () => { const s = await setup(); await open(s.links[0], s.pins[0]); expect([...rounds]).toEqual([200_000]); });
  test("a wrong PIN, a removed link and a link that never existed look the same", async () => {
    const s = await setup(), wrong = await open(s.links[0], "000001"), never = await open(makeLink(b64(random(16)), random(32)), "482913");
    await s.change({ change: "remove", slot: "b" });
    const removed = await open(s.links[1], s.pins[1]), mixed = await open(makeLink(s.owner.id, random(32)), "482913");
    for (const r of [wrong, never, removed, mixed]) expect(r).toEqual({ status: 403, error: "wrong" });
  });
  test("swapped links: each PIN works only with its own link", async () => {
    const s = await setup(); expect((await open(s.links[0], s.pins[1])).status).toBe(403); expect((await open(s.links[1], s.pins[0])).status).toBe(403);
  });
  test.each([["real", true], ["made up", false]])("after 5 wrong tries a %s link is locked for 15 minutes", async (_, real) => {
    const s = await setup(), link = real ? s.links[0] : makeLink(b64(random(16)), random(32)), seen = [];
    for (let i = 0; i < 6; i++) seen.push((await open(link, "00000" + i)).error);
    expect(seen).toEqual(["wrong", "wrong", "wrong", "wrong", "locked", "locked"]);
    expect((await open(link, s.pins[0])).error).toBe("locked");
    expect((await open(s.links[1], s.pins[1])).status).toBe(200);
    time += LOCK_SECONDS * 1000 - 1000; expect((await open(link, s.pins[0])).error).toBe("locked");
    time += 1000; expect((await open(link, s.pins[0])).status).toBe(real ? 200 : 403);
  });
  test("40 tries at the same moment give no more than 5 checks", async () => {
    const s = await setup(); redis.slow = 8; const { id, secret } = readLink(s.links[0]), auth = await linkAuth(secret);
    const { proof } = await pinProof(s.pins[0], secret), tries = Array.from({ length: 40 }, (_, i) => ask({ do: "open", id, auth, proof: i === 39 ? proof : b64(random(32)) }));
    const all = await Promise.all(tries), n = (e) => all.filter((r) => r.error === e).length;
    expect(n("wrong") + all.filter((r) => r.status === 200).length).toBeLessThanOrEqual(5); expect(n("locked")).toBeGreaterThanOrEqual(35);
  });
  test("the right person does not give a thief with the same link new tries", async () => {
    const s = await setup(); for (let i = 0; i < 3; i++) await open(s.links[0], "00000" + i);
    for (let i = 0; i < 3; i++) expect((await open(s.links[0], s.pins[0])).status).toBe(200);
    expect((await open(s.links[0], "000004")).error).toBe("wrong"); expect((await open(s.links[0], "000005")).error).toBe("locked");
  });
  test("someone who is already looking is not stopped when a thief locks the link", async () => {
    const s = await setup(); await s.post(); const me = await open(s.links[0], s.pins[0]); for (let i = 0; i < 6; i++) await open(s.links[0], "00000" + i);
    expect((await ask({ do: "look", id: me.id, session: me.session, n: 0 })).places).toHaveLength(1);
  });
  test("after 2 hours the PIN is needed again", async () => {
    const s = await setup(), me = await open(s.links[0], s.pins[0]); time += 2 * 3600_000; expect((await ask({ do: "look", id: me.id, session: me.session, n: 0 })).status).toBe(403);
  });
  test("weak PINs", () => { for (const p of ["111111", "123456", "987654", "012345", "121212", "123123"]) expect(weakPin(p), p).toBe(true); for (const p of ["482913", "705526", "100200"]) expect(weakPin(p), p).toBe(false); });
});

describe("the owner", () => {
  test("a new PIN: the old PIN, the old key and the open page stop at once, the link stays, the other person keeps everything", async () => {
    const s = await setup(); await s.post(); const before = await open(s.links[0], s.pins[0]), other = await open(s.links[1], s.pins[1]);
    const next = await makePerson(s.owner, "a", "Asha", "918273", s.secrets[0]);
    expect((await s.change({ change: "person", person: next })).status).toBe(200);
    expect((await ask({ do: "look", id: before.id, session: before.session, n: 0 })).status).toBe(403);
    expect((await open(s.links[0], s.pins[0])).status).toBe(403);
    time += 60_000; await s.post(message({ lat: 1 }));
    const now = await open(s.links[0], "918273");
    expect((await now.read()).map((p) => p.lat)).toEqual([1]);
    await expect(openPlace(before.key, before.pub, now.places[0][1], now.pid)).rejects.toThrow();
    expect((await ask({ do: "look", id: other.id, session: other.session, n: 0 })).places).toHaveLength(2);
    expect(stored().slice(0, stored().indexOf("\n")).includes(before.places[0][1])).toBe(false);
  });
  test("a removed person sees nothing more, and their places are gone", async () => {
    const s = await setup(); await s.post(); const me = await open(s.links[1], s.pins[1]);
    expect((await s.change({ change: "remove", slot: "b" })).people).toHaveLength(1);
    expect((await ask({ do: "look", id: me.id, session: me.session, n: 0 })).status).toBe(403);
    expect([...redis.data.get(`v:${s.owner.id}`).value.keys()].filter((k) => k.startsWith("p:"))).toHaveLength(1);
  });
  test("delete everything leaves nothing, and the phone cannot bring it back", async () => {
    const s = await setup(); await s.post(); time += 60_000; await s.change({ change: "delete" });
    expect(await s.post()).toEqual({ status: 200, body: [] });
    expect([...redis.data.keys()].filter((k) => k.includes(s.owner.id))).toEqual([]);
    expect((await open(s.links[0], s.pins[0])).status).toBe(403); expect((await s.change()).status).toBe(403);
  });
  test("saving, changing and deleting at the same moment never leaves data behind", async () => {
    redis.slow = 6;
    for (let i = 0; i < 12; i++) {
      const s = await setup(["482913"]), next = await makePerson(s.owner, "a", "Asha", "918273", s.secrets[0]);
      await Promise.all([s.post(), s.change({ change: "person", person: next }), s.change({ change: "send", send: b64(random(32)) }), s.change({ change: "delete" })]);
      time += 2000; for (const [k, e] of redis.data) if (k.includes(s.owner.id) && !(e.until <= time)) throw Error("left: " + k);
      time += 60_000;
    }
  }, 30_000);
  test("a new connection stops the old one, and shows Connected only after a new place", async () => {
    const s = await setup(); await s.post(); const send = b64(random(32)); time += 60_000;
    expect((await s.change({ change: "send", send })).got).toBe(0);
    await s.post(); expect((await s.change()).got).toBe(0);
    await post(s.owner.id, send); expect((await s.change()).got).toBe(time / 1000);
  });
  test("only the owner key can change something, and nobody can write over a setup", async () => {
    const s = await setup(), auth = b64(random(32));
    for (const change of [undefined, "delete", "remove", "send", "person"]) expect((await ask({ do: "owner", id: s.owner.id, auth, change, slot: "a", send: s.send, person: s.people[0] })).status).toBe(403);
    time += 40 * 24 * 3600_000 / 2; await s.post(); time += 25 * 24 * 3600_000;
    expect((await ask({ do: "create", id: s.owner.id, auth, send: auth, people: s.people })).status).toBe(403);
    expect((await open(s.links[0], s.pins[0])).status).toBe(200);
  });
  test("the owner key can be written on paper and read back", () => {
    const key = random(20), paper = toPaper(key);
    expect(paper).toMatch(/^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/);
    expect(fromPaper(paper)).toEqual(key); expect(fromPaper(` ${paper.toLowerCase().replaceAll("-", " ").replaceAll("0", "o").replaceAll("1", "l")} `)).toEqual(key);
    for (const bad of ["", "abc", paper + "A", paper.slice(0, -1) + "U"]) expect(fromPaper(bad)).toBe(null);
  });
});

describe("time", () => {
  test("everything is deleted after 30 days without an update, and changes by the owner do not make it longer", async () => {
    const s = await setup(); await s.post(); time += 20 * 24 * 3600_000; await s.change({ change: "remove", slot: "b" });
    time += 9 * 24 * 3600_000; expect((await open(s.links[0], s.pins[0])).places).toHaveLength(1);
    time += 24 * 3600_000; expect((await open(s.links[0], s.pins[0])).status).toBe(403);
    time += 24 * 3600_000 * 2; for (const [, e] of redis.data) expect(e.until).toBeDefined();
  });
  test("an update keeps it for 30 more days", async () => {
    const s = await setup(); time += 29 * 24 * 3600_000; await s.post(); time += 29 * 24 * 3600_000; expect((await open(s.links[0], s.pins[0])).status).toBe(200);
  });
  test("every key in the database has an end", async () => {
    const s = await setup(); await s.post(); await open(s.links[0], s.pins[0]); await open(s.links[0], "000000"); await s.change({ change: "send", send: s.send });
    for (const [k, e] of redis.data) expect(e.until - time, k).toBeLessThanOrEqual(KEEP_SECONDS * 1000);
  });
});

describe("what the phone sends", () => {
  const now = START / 1000;
  test("fake, wrong and huge data is dropped, and the app is not asked to send it again", async () => {
    const s = await setup();
    const bad = ["", "[]", "null", "{", '"x"', "x".repeat(50_000), JSON.stringify(message({ junk: "x".repeat(10_000) })), ...[{ lat: 91 }, { lat: "12" }, { lat: null }, { lon: -181 }, { lat: undefined }, { tst: now + 9999 }, { tst: 5 }, { tst: undefined }, { created_at: now + 9999 }, { created_at: "x" }, { _type: "waypoint" }, { _type: "status" }].map(message)];
    for (const body of bad) expect(await s.post(body)).toEqual({ status: 200, body: [] });
    expect((await s.change()).got).toBe(0);
  });
  test("strange extra values become unknown", () => expect(readPlace(message({ acc: -4, batt: 700, bs: "x" }), now).place).toMatchObject({ acc: -1, batt: -1, charging: false }));
  test("a wrong, missing or very long password", async () => {
    const s = await setup();
    expect((await post(s.owner.id, b64(random(32)))).status).toBe(200); expect((await post("jane", "x")).status).toBe(401); expect((await post("a".repeat(9000), "x")).status).toBe(401);
    expect((await place(new Request("http://x", { method: "POST", body: "{}" }))).status).toBe(401); expect((await s.change()).got).toBe(0);
  });
  test("not more than one place a minute, but a place sent by hand always counts", async () => {
    const s = await setup(); await s.post(); const n = async () => (await open(s.links[0], s.pins[0])).places.length;
    time += 10_000; await s.post(); expect(await n()).toBe(1);
    await s.post(message({ t: "u", created_at: time / 1000 + 1 })); time += 3000; expect(await n()).toBe(1 + 1);
    time += 60_000; await s.post(); expect(await n()).toBe(3);
  });
  test("a ping repeats an old place: the phone is online, but the place keeps its own time", async () => {
    const s = await setup(), measured = now - 5; await s.post(); time += 15 * 60_000; await s.post(message({ tst: measured }));
    expect((await (await open(s.links[0], s.pins[0])).read())[0]).toMatchObject({ t: measured, c: time / 1000 });
  });
  test("places that waited while the phone was offline all arrive, because the app is told to try again", async () => {
    const s = await setup(); let again = 0;
    for (let i = 0; i < 5; i++) { const body = message({ created_at: now - 3600 + i * 600, tst: now - 3600 + i * 600, lat: i }); while ((await s.post(body)).status === 429) { again++; time += 1000; } }
    expect(again).toBeGreaterThan(0); expect((await (await open(s.links[0], s.pins[0])).read()).map((p) => p.lat)).toEqual([4, 3, 2, 1, 0]);
  });
  test("one save uses few commands", async () => { const s = await setup(), before = redis.commands; await s.post(); expect(redis.commands - before).toBeLessThanOrEqual(5); });
});

describe("the page asks", () => {
  test("wrong and huge requests are refused", async () => {
    const s = await setup();
    for (const body of ["", "{", "[]", "null", '{"do":"x"}', '{"do":"constructor"}', '{"do":"__proto__"}']) expect((await ask(body)).status).toBe(400);
    expect((await ask({ do: "create", x: "x".repeat(9000) })).status).toBe(413);
    const make = (more, p = {}) => ask({ do: "create", id: b64(random(16)), auth: s.owner.auth, send: s.send, people: [{ ...s.people[0], ...p }], ...more });
    for (const r of [make({ id: "x" }), make({ auth: 5 }), make({ people: [] }), make({ people: [s.people[0], s.people[0]] }), make({ people: [...s.people, s.people[0]] }), make({}, { slot: "owner" }), make({}, { pub: "A".repeat(87) }), make({}, { pub: "B" + "A".repeat(86) }), make({}, { wrap: "<b>" }), make({}, { proof: "1".repeat(6) })]) expect((await r).status).toBe(400);
    expect((await ask({ do: "check" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await ask({ do: "check" }, { "content-type": "text/plain" })).status).toBe(415);
    for (const [slot, change] of [["send", "remove"], ["owner", "remove"], ["a", "x"]]) expect((await s.change({ change, slot })).status).toBe(400);
  });
  test("one internet address cannot ask without end", async () => {
    const strict = createFindHandler({ getStore: () => createStore({ url: "https://db.test", token: "test", fetch: redis.fetch }), clock: () => time }), last = [];
    for (let i = 0; i < 31; i++) last.push((await strict(new Request("http://x", { method: "POST", headers: { "content-type": "application/json" }, body: '{"do":"open"}' }))).status);
    expect(last.slice(-2)).toEqual([400, 429]);
  });
  test("database missing or down: a clear answer, and the phone keeps its place to send later", async () => {
    const s = await setup(); redis.down = true;
    expect(await s.change()).toEqual({ status: 503, error: "store" }); expect((await open(s.links[0], s.pins[0])).status).toBe(503); expect((await s.post()).status).toBe(503);
    redis.down = false; expect((await s.post()).status).toBe(200); expect((await s.change()).got).toBeGreaterThan(0);
    vi.stubEnv("KV_REST_API_URL", ""); vi.stubEnv("KV_REST_API_TOKEN", ""); expect(storeFromEnv()).toBe(null); vi.unstubAllEnvs();
    find = createFindHandler({ getStore: () => null }); place = createPlaceHandler({ getStore: () => null, clock: () => time });
    expect(await ask({ do: "check" })).toEqual({ status: 503, error: "off" }); expect((await s.post()).status).toBe(503);
  });
  test("an error inside a database answer is an error, not an empty answer", async () => {
    const store = (answer, init) => createStore({ url: "https://db.test", token: "test", fetch: async () => Response.json(answer, init) });
    for (const s of [store([{ error: "ERR" }]), store({ error: "WRONGPASS" }, { status: 401 }), store([]), store([{ result: 1 }], { status: 500 })]) await expect(s.run(["GET", "x"])).rejects.toThrow("store");
  });
});

describe("OwnTracks", () => {
  test("the link is the official format, and the app can read it back", () => {
    const config = ownTracksConfig("https://thiefmind.vercel.app", b64(random(16)), b64(random(32))), link = ownTracksLink(config), url = new URL(link);
    expect([url.protocol, url.pathname, [...url.searchParams.keys()]]).toEqual(["owntracks:", "/config", ["inline"]]);
    expect(JSON.parse(atob(url.searchParams.get("inline")))).toEqual(config); expect(link.split("inline=")[1]).toMatch(/^[\w%]+$/);
    expect(config).toMatchObject({ _type: "configuration", mode: 3, url: "https://thiefmind.vercel.app/api/place", cmd: false, remoteConfiguration: false });
  });
  // The setting names in Preferences.kt of OwnTracks Android 2.6.0 that can be imported.
  test("every setting exists in the app", () => { for (const k of Object.keys(ownTracksConfig("", "", ""))) expect(["_type", "mode", "url", "username", "password", "deviceId", "tid", "encryptionKey", "monitoring", "locatorDisplacement", "locatorInterval", "pegLocatorFastestIntervalToInterval", "ping", "extendedData", "autostartOnBoot", "cmd", "remoteConfiguration"]).toContain(k); });
});

describe("what the trusted person reads", () => {
  const now = 1_000_000;
  test("times", () => expect([0, 59, 60, 119, 120, 3600, 7200, 86400, 200000, -5].map(ago)).toEqual(["just now", "just now", "1 minute ago", "1 minute ago", "2 minutes ago", "1 hour ago", "2 hours ago", "1 day ago", "2 days ago", "just now"]));
  test("says clearly when the place is old", () => {
    expect(freshness({ t: now - 60, c: now - 50 }, now)).toEqual({ old: false, title: "Last update: just now.", more: "" });
    expect(freshness({ t: now - 7200, c: now - 7200 }, now)).toMatchObject({ old: true, title: "This place is old: 2 hours ago." });
    expect(freshness({ t: now - 7200, c: now - 60 }, now)).toMatchObject({ old: true, title: "The phone was online 1 minute ago, but this place was measured 2 hours ago." });
  });
  test("how exact, and the battery", () => { expect([exact(-1), exact(14), exact(2400)]).toEqual(["Not known", "Within about 14 metres", "Only within about 2.4 km"]); expect([{ batt: -1 }, { batt: 71 }, { batt: 9 }, { batt: 9, charging: true }].map(battery)).toEqual(["Not known", "71%", "9%, nearly empty", "9%, charging"]); });
  test("the map asks only for the pictures you can see", () => {
    const list = tilesFor([256 * 5.5, 256 * 5.5], 4, 256, 256); expect(list.map((t) => t.key)).toEqual(["4/5/5"]); expect(list[0]).toMatchObject({ left: 0, top: 0 });
    expect(tilesFor([0, 0], 3, 300, 300).map((t) => t.key)).toEqual(["3/7/0", "3/0/0"]);
    expect(circle(0, 100, 16)).toBeCloseTo(41.9, 0);
  });
});

test("the page keeps its promises", () => {
  const page = readFileSync(new URL("../public/find.js", import.meta.url), "utf8"), map = readFileSync(new URL("../public/map.js", import.meta.url), "utf8"), csp = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")).headers[0].headers[0].value;
  expect(page).not.toMatch(/localStorage|sessionStorage|document\.cookie|indexedDB|console\./);
  for (const words of ["Give this place to the police. Never go after the thief.", "Beta: not yet tested on a real phone", "Use this only on your own phone", "How to stop", "OpenStreetMap"]) expect(page).toContain(words);
  expect(map).toContain("https://tile.openstreetmap.org/"); expect(map).toContain('referrerPolicy = "origin"'); expect(map).toContain("openstreetmap.org/copyright");
  expect(csp).toBe("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' https://tile.openstreetmap.org; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
});

test("the family links on the page are links that the rescue can read", () => {
  const read = (name) => readFileSync(new URL(`../public/${name}`, import.meta.url), "utf8"), page = read("find.js");
  const rule = new RegExp(read("app.js").match(/const asked = \/(.+?)\/\.exec/)[1]), links = page.match(/#help=[a-z,]+&phone=[a-z]+/g);
  expect(links).toEqual(["#help=sim,bank,email,apps&phone=android", "#help=phone,sim,bank,email,apps&phone=iphone"]);
  for (const link of links) expect(link).toMatch(rule);
});
test("what the page says about Remote Lock and Lost Mode follows the Google and Apple help pages", () => {
  const page = readFileSync(new URL("../public/find.js", import.meta.url), "utf8");
  for (const words of ["It locks when the phone is online again", "only twice in 24 hours", "verify your phone number", "<b>Location Sharing</b>", "It needs iOS 17.3 or newer", "It locks the iPhone when it is online"]) expect(page).toContain(words);
});
