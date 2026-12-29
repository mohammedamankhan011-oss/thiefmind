/* What the page remembers about one theft, and the rules for changing it. No page, no network, so tests can check it. */
import { MOVES } from "./moves.js";

export const ORDER = ["phone","sim","bank","email","apps"];
export const ASKS = ["ask1","ask2","ask3"];
/** Where each question keeps its answer. */
export const FIELD = {ask1:"kind",ask2:"lock",ask3:"ago"};

/* tried: failed moves and why. plan: the moves the agents chose. how: how the last plan was made. failing: the move that just failed.
   picked: answers the person chose, which reading the message again must not change.
   byCode: why code read the message instead of AI (a key of WHY), or "".
   from: the page that opened Two futures, for Back.
   drill: the answers of the theft drill, or null. place: the country for blocking the phone, or null before a choice.
   qs: the questions to ask. ai: what was read, or null. note: shown above the first question. */
export const fresh = () => ({practice:false,text:"",kind:"",lock:"",ago:"",at:0,done:{},via:{},family:[],now:"",helper:null,past:[],qs:[...ASKS],ai:null,note:"",noAI:false,
  tried:[],plan:[],target:"",how:null,failing:"",story:null,byCode:"",picked:[],from:"",prep:[],prepKind:"",drill:null,place:null});
/** What belongs to the person and not to one theft: the Get ready ticks, the theft drill and the country. */
export const keep = ({ prep, prepKind, drill, place }) => ({prep,prepKind,drill,place});

/** A changed message is a new story, so nothing from the old one may stay: no answers, done steps or failed moves. */
export function newStory(s) {
  const next = s.story !== null && s.story !== s.text ? {...fresh(),practice:s.practice,at:s.at,text:s.text,...keep(s)} : s;
  next.story = next.text;
  return next;
}

/** The person answers a question. */
export function pick(s, ask, value) {
  // The other phone type has other ways to lock it, so the phone step starts again. Other failures still count.
  if (ask === "ask1" && s.kind && s.kind !== value) {
    delete s.done.phone; delete s.via.phone; delete s.ai?.said.phone;
    Object.assign(s, {tried:s.tried.filter(x => MOVES[x.move].job !== "phone"),plan:[],target:"",how:null,now:"",past:[]});
  }
  if (!s.picked.includes(ask)) s.picked.push(ask);
  s[FIELD[ask]] = value;
}

/** Fills in what was read from the message. Returns false if it said nothing useful. */
export function fillIn(s, got) {
  const found = {ask1:got.phone,ask2:got.lock,ask3:got.time}, known = ASKS.filter(id => found[id] !== "unknown");
  if (!known.length && !got.done.length) return false;
  for (const id of known) if (!s.picked.includes(id)) s[FIELD[id]] = found[id];
  // A step counts as done only after the person taps Yes.
  s.ai = {text:s.text,done:got.done,said:Object.fromEntries(got.done.filter(i => s.done[i] === "yes").map(i => [i,"yes"]))};
  s.qs = ASKS.filter(id => !known.includes(id)); s.note = "";
  return true;
}

// ---------- Why the AI was not used ----------

export const WHY = {
  offline:"There is no internet.",
  unreachable:"We could not reach our server.",
  many:"Too many requests came in a short time.",
  slow:"The AI took too long.",
  busy:"The AI is busy or did not answer.",
  off:"The AI is switched off on this site.",
  broken:"The AI did not give a usable answer.",
  skipped:"You chose not to use the AI.",
  nowait:"You chose not to wait for the AI.",
  helper:"The family page does not use AI for its plan.",
  none:"There was nothing left for the AI to plan.",
};
export const why = (reason) => WHY[reason] || WHY.busy;

/** The true reason a request to our server failed. status is 0 if there was no reply. */
export function failReason({ online, timedOut = false, status = 0, error = "" }) {
  if (status === 429) return "many";
  if (status === 503) return error === "ai_off" ? "off" : "busy";
  if (status) return "broken";
  return !online ? "offline" : timedOut ? "slow" : "unreachable";
}

// ---------- Get ready ----------

/** What to do before a theft. Settings are from the official Google and Apple help pages linked on the page. Each part closes one door. */
export const PREP = {
  android:[
    ["lock","phone","Turn on the theft locks","Open Settings, then Google, All services, Theft protection. Turn on Theft Detection Lock, Offline Device Lock and Remote Lock. Verify your number for Remote Lock."],
  ],
  iphone:[
    ["protect","phone","Turn on Stolen Device Protection","First turn on Find My. Then open Settings, Face ID & Passcode, Stolen Device Protection. It needs iOS 17.3 or newer."],
  ],
  both:[
    ["imei","phone","Write down your IMEI","Dial *#06# to see it. The police form asks for this number. Keep it on paper, not only on the phone."],
    ["pin","sim","Ask about a SIM PIN","It stops a thief using your SIM in another phone. Ask your phone company how to set it. Do not guess, because wrong tries can block the SIM."],
    ["numbers","bank","Save two phone numbers","Find the block-card number and the block-SIM number on the official websites. Keep them on paper or with family."],
    ["backup","email","Add a backup email","Then you can get back in without a text code, which would go to the stolen phone."],
    ["apps","apps","Hide codes and lock payment apps","Hide message text on the lock screen. Turn on the app lock in every payment app."],
  ],
};
export const prepList = (kind) => [...PREP[kind],...PREP.both];
/** A door is ready when every part for it is ticked. */
export const prepDone = (s, kind, job) => prepList(kind).filter(p => p[1] === job).every(p => s.prep.includes(p[0]));
export const tick = (s, id) => { s.prep = s.prep.includes(id) ? s.prep.filter(x => x !== id) : [...s.prep,id]; };
