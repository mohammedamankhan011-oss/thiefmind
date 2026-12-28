/* The secrets of "Find my phone". Used by the page, the server and the tests. Only WebCrypto, no libraries.

   owner key   -> id, a password for the owner page, and a key that hides the names and link secrets
   link        -> id + link secret. From the secret come a password for the link and a salt for the PIN
   PIN + salt  -> a proof for the server, and the key that opens the private key
   The server never gets a PIN, a link secret or an owner key. It gets only values made from them. */
const { subtle } = globalThis.crypto, enc = new TextEncoder(), dec = new TextDecoder();
export const random = (n) => crypto.getRandomValues(new Uint8Array(n));
export const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
export const unb64 = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
const join = (...parts) => { const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all; };

/** Text for paper: no letters that look like numbers. */
const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export function toPaper(bytes) {
  let bits = "";
  for (const b of bytes) bits += b.toString(2).padStart(8, "0");
  return bits.match(/.{5}/g).map((five) => LETTERS[parseInt(five, 2)]).join("").match(/.{4}/g).join("-");
}
/** Reads the owner key back. Returns null if it cannot be one. */
export function fromPaper(text) {
  const clean = String(text).toUpperCase().replace(/[\s-]/g, "").replaceAll("O", "0").replace(/[IL]/g, "1");
  if (!/^[0-9A-HJKMNP-TV-Z]{32}$/.test(clean)) return null;
  const bits = [...clean].map((c) => LETTERS.indexOf(c).toString(2).padStart(5, "0")).join("");
  return Uint8Array.from(bits.match(/.{8}/g), (eight) => parseInt(eight, 2));
}

async function derive(secret, use, length = 32, salt = new Uint8Array()) {
  const key = await subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info: enc.encode("thiefmind find " + use) }, key, length * 8));
}
const aes = (raw, use) => subtle.importKey("raw", raw, "AES-GCM", false, [use]);
async function lock(raw, bytes, about) {
  const iv = random(12);
  return b64(join(iv, new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(about) }, await aes(raw, "encrypt"), bytes))));
}
async function unlock(raw, text, about) {
  const all = unb64(text);
  return new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12), additionalData: enc.encode(about) }, await aes(raw, "decrypt"), all.slice(12)));
}

/** Everything the owner key gives: 20 random bytes, so nobody can guess it. */
export async function ownerFrom(key) {
  return { id: b64(await derive(key, "id", 16)), auth: b64(await derive(key, "owner")), box: await derive(key, "box") };
}
export const makeLink = (id, secret) => b64(join(unb64(id), secret));
export function readLink(text) {
  if (!/^[\w-]{64}$/.test(text)) return null;
  const all = unb64(text);
  return { id: b64(all.slice(0, 16)), secret: all.slice(16) };
}
export const linkAuth = async (secret) => b64(await derive(secret, "link"));

const CURVE = { name: "ECDH", namedCurve: "P-256" };
export const PIN_ROUNDS = 200_000;
/** Slow on purpose. The first half opens the private key and stays here. The second half is the proof for the server. */
async function fromPin(pin, secret) {
  const key = await subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const all = new Uint8Array(await subtle.deriveBits({ name: "PBKDF2", hash: "SHA-512", salt: await derive(secret, "pin"), iterations: PIN_ROUNDS }, key, 512));
  return { wrapKey: all.slice(0, 32), proof: b64(all.slice(32)) };
}
export const pinProof = fromPin;

/** A new key pair for one person. box lets the owner see the name and share the link again. */
export async function makePerson({ id, box }, slot, name, pin, secret = random(32)) {
  const pair = await subtle.generateKey(CURVE, true, ["deriveBits"]), { wrapKey, proof } = await fromPin(pin, secret);
  return {
    slot, auth: await linkAuth(secret), proof,
    pub: b64(new Uint8Array(await subtle.exportKey("raw", pair.publicKey))),
    wrap: await lock(wrapKey, new Uint8Array(await subtle.exportKey("pkcs8", pair.privateKey)), "key " + id),
    box: await lock(box, enc.encode(JSON.stringify([name, b64(secret)])), `person ${id} ${slot}`),
  };
}
export async function openBox({ id, box }, slot, text) {
  const [name, secret] = JSON.parse(dec.decode(await unlock(box, text, `person ${id} ${slot}`)));
  return { name: String(name), secret: unb64(secret) };
}
/** The key stays in the memory of the page and cannot be read out again. */
export const openKey = async (id, wrapKey, wrap) => subtle.importKey("pkcs8", await unlock(wrapKey, wrap, "key " + id), CURVE, false, ["deriveBits"]);

const placeKey = (shared, mine, theirs) => derive(shared, "place", 32, join(mine, theirs));
/** Locks one place for one person. Only the private key behind their PIN can open it. */
export async function sealPlace(pub, place, about) {
  const to = unb64(pub), once = await subtle.generateKey(CURVE, true, ["deriveBits"]), from = new Uint8Array(await subtle.exportKey("raw", once.publicKey));
  const shared = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: await subtle.importKey("raw", to, CURVE, false, []) }, once.privateKey, 256));
  // Always the same length, so the size says nothing.
  return b64(from) + "." + await lock(await placeKey(shared, from, to), enc.encode(JSON.stringify(place).padEnd(160)), "place " + about);
}
export async function openPlace(key, pub, text, about) {
  const [first, rest] = text.split("."), from = unb64(first);
  const shared = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: await subtle.importKey("raw", from, CURVE, false, []) }, key, 256));
  const p = JSON.parse(dec.decode(await unlock(await placeKey(shared, from, unb64(pub)), rest, "place " + about)));
  // Anyone who can write to the database could lock something with the public key. So only real numbers are let in.
  if (![p.lat, p.lon, p.t, p.c, p.acc, p.batt].every(Number.isFinite) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) throw new Error("not a place");
  return { lat: p.lat, lon: p.lon, t: p.t, c: p.c, acc: p.acc, batt: p.batt, charging: p.charging === true };
}

/** PINs that a stranger tries first. */
export const weakPin = (pin) => /^(\d)\1{5}$/.test(pin) || /^(\d\d)\1\1$/.test(pin) || /^(\d{3})\1$/.test(pin) || "01234567890".includes(pin) || "09876543210".includes(pin);

/** The settings for OwnTracks. Names are from the official booklet and the source of the Android app 2.6.0. */
export const ownTracksConfig = (site, id, send) => ({
  _type: "configuration", mode: 3, url: site + "/api/place", username: id, password: send, deviceId: "phone", tid: "TM", encryptionKey: "",
  // Significant changes: a new place after about 100 metres, at most once a minute. "ping" repeats the last place every 15 minutes.
  monitoring: 1, locatorDisplacement: 100, locatorInterval: 60, pegLocatorFastestIntervalToInterval: true, ping: 15,
  // Needed for the battery level. autostart: also after a restart. The website can never send commands to the app.
  extendedData: true, autostartOnBoot: true, cmd: false, remoteConfiguration: false,
});
export const ownTracksLink = (config) => "owntracks:///config?inline=" + encodeURIComponent(btoa(JSON.stringify(config)));
