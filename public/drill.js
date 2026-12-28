/* The theft drill: like a fire drill, for a phone. The person answers six questions as if the phone were already gone.
   A weak answer becomes a failed step, so the two agents plan the rescue this person would really need.
   Only the phone type and the failed steps go to the AI. No page and no network here, so tests can check it. */
import { MOVES } from "./moves.js";

/** Each question has three answers. Only the first one gets through. door: the room of the house that it closes. */
const ASK = {
  signin:{door:"phone",
    android:["You borrow a friend\u2019s phone. Can you sign in to your Google account on it?",["Yes, right now","I know the password, and I have a way in without my phone"],["No, it would ask for a code","The code goes to my own phone"]],
    iphone:["You borrow a friend\u2019s phone. Can you sign in to iCloud on it?",["Yes, right now","I know my Apple Account password by heart"],["No","I do not remember the password"]]},
  proof:{door:"sim",both:["You call your phone company to block the SIM. They ask for proof that the number is yours. Do you have it?",["Yes","I know what they ask for, and it is not in my phone"],["No","It is in my phone"]]},
  number:{door:"bank",both:["Now you must block your bank cards. Where is the bank\u2019s number?",["On paper, or on a card at home","I can read it without my phone"],["Only in my phone","Or in the banking app"]]},
  code:{door:"email",both:["You open your email on a computer. It asks for a code. Where does the code go?",["Somewhere else","Another device, a backup email or saved codes"],["To the stolen phone","By text message or in an app"]]},
  backup:{door:"apps",both:["You never see this phone again. What do you lose?",["Almost nothing","I checked my backup in the last month"],["Photos, chats or contacts","They are only on the phone"]]},
  imei:{door:"",both:["The police find a phone like yours. Can you prove that it is yours?",["Yes","I have its IMEI number on paper or on the box"],["No","I do not have that number"]]},
};
export const QUESTIONS = Object.keys(ASK);
export const ANSWERS = ["yes","no","unsure"];
export const doorOf = (id) => ASK[id].door;
export const question = (id, kind) => { const [q,yes,no] = ASK[id][kind] || ASK[id].both; return {q,a:[["yes",...yes],["no",...no],["unsure","I\u2019m not sure",""]]}; };

const CODES = "https://support.google.com/accounts/answer/1187538";
/** What goes wrong in the rescue, what to do about it tonight, and what the card and the agents should know. */
const GAP = {
  signin:{
    android:{move:"lock_account",problem:"no_signin",stuck:"You cannot sign in to lock the phone.",fix:"Save Google backup codes on paper",how:"In your Google Account, open 2-Step Verification, then Backup codes. Each code works once, without your phone. If you do not use 2-Step Verification, add a recovery email.",link:["Google\u2019s help page",CODES]},
    iphone:{move:"lost_web",problem:"no_signin",stuck:"You cannot sign in to lock the phone.",fix:"Learn your Apple Account password",how:"You need it on a borrowed device. If iCloud then asks for a code, tap \u201cFind Devices\u201d instead.",link:["Apple\u2019s help page","https://support.apple.com/101593"]}},
  proof:{both:{move:"sim_call",problem:"needs_proof",stuck:"The phone company cannot be sure it is you.",fix:"Ask your phone company two things",how:"What proof do they need to block a SIM, and which number do you call? Write both on paper."}},
  number:{both:{move:"bank_call",problem:"other",note:"I do not have the bank's phone number. It is only in the stolen phone.",stuck:"You do not have the bank\u2019s number.",fix:"Write down the block-card number",how:"Take it from the back of your card or the bank\u2019s official website. Do it now, because a number found in a hurry can be a fake one."}},
  code:{both:{move:"email_password",problem:"code_lost",stuck:"The login code goes to the thief.",fix:"Give your email a second way in",how:"Add a backup email or save backup codes on paper. Then the code does not go only to your phone."}},
  backup:{
    android:{stuck:"Some of your photos, chats or contacts are gone.",fix:"Turn on backup and check it",how:"Open Settings, then Google, All services, Backup. Look at what is included. Photos and chat apps often have their own backup, so check those too.",link:["Google\u2019s help page","https://support.google.com/android/answer/2819582"]},
    iphone:{stuck:"Some of your photos, chats or contacts are gone.",fix:"Turn on backup and check its date",how:"Open Settings, tap your name, then iCloud, iCloud Backup. The last backup date is there. Photos and chat apps can have their own backup, so check those too.",link:["Apple\u2019s help page","https://support.apple.com/108366"]}},
  imei:{both:{stuck:"The police cannot tell which phone is yours.",fix:"Write your IMEI on paper",how:"Dial *#06# to see it. It is your phone\u2019s own number. The police and phone companies use it to know which phone is yours."}},
};
export const gapFor = (id, kind) => ({id,...(GAP[id][kind] || GAP[id].both)});

export const newDrill = (kind = "") => ({kind,a:{},how:null});
/** The next question, or "" when the drill is over. */
export const nextQuestion = (d) => QUESTIONS.find(id => !d.a[id]) || "";
export const gaps = (d) => QUESTIONS.filter(id => d.a[id] && d.a[id] !== "yes").map(id => gapFor(id, d.kind));
/** The rescue as the agents see it: every weak answer is a step that already failed. note explains the last one. */
export function drillState(d) {
  const failed = gaps(d).filter(g => g.move), last = failed.at(-1);
  return {state:{kind:d.kind,lock:"open",jobs:["phone","sim","bank","email","apps"],done:[],tried:failed.map(({ move, problem }) => ({move,problem}))},note:last?.note || ""};
}
/** What failed, in plain words. The bank gap has no fixed problem, so its own words are shown. */
export const failedWords = (d) => gaps(d).filter(g => g.move).map(g => g.stuck);

// ---------- Where the phone itself is blocked ----------

/** Checked in December 2026. All are official pages except Immobilise, a private register that the UK police search. IMEI blocking does not bring a phone back, but it helps the police and makes the phone hard to use. */
export const PLACES = {
  IN:["India","Report the theft to the police first. Then block the phone on Sanchar Saathi, the government\u2019s site, with your IMEI. The police are told if someone uses it.",["Open sancharsaathi.gov.in","https://www.sancharsaathi.gov.in"]],
  GB:["United Kingdom","Tell your phone company to block the phone too, not only the SIM. Add it to Immobilise now, before a theft. The police use it to find the owner of a phone.",["Open Ofcom\u2019s advice","https://www.ofcom.org.uk/phones-and-broadband/mobile-phones/lost-or-stolen-phone"],["Open immobilise.com","https://www.immobilise.com"]],
  US:["United States","Report the theft to your phone company and the police, and give both the IMEI. Ask the phone company to confirm in writing that the phone is blocked.",["Open the FCC\u2019s advice","https://www.fcc.gov/consumers/guides/protect-your-mobile-device"]],
  BR:["Brazil","Use Celular Seguro, the government\u2019s site. You sign in with gov.br. It can block the phone, the line and the apps of banks that take part. Add a person you trust there now.",["Open celularseguro.mj.gov.br","https://celularseguro.mj.gov.br"]],
  AU:["Australia","Ask your phone company to block the phone by its IMEI. Then it stops working on every Australian network. Also report it to the police.",["Open AMTA\u2019s advice","https://amta.org.au/lost-and-stolen-phones"]],
  "":["Another country","Ask your phone company to block the phone by its IMEI, not only the SIM. Not every country can do this. Give the IMEI to the police too."],
};
/** A first guess from the browser's language, such as en-IN. Nothing is sent. The person can change it. */
export const guessPlace = (language = "") => { const r = /[-_]([A-Z]{2})\b/.exec(language)?.[1]; return r && r in PLACES ? r : ""; };
export function placeHTML(at, icon) {
  const [,text,...links] = PLACES[at] || PLACES[""];
  return `<label for="place">Your country<select id="place">${Object.entries(PLACES).map(([v,[name]]) => `<option value="${v}"${v === at ? " selected" : ""}>${name}</option>`).join("")}</select></label>
    <p>${text}</p>${links.map(([t,url]) => `<a class="btn two" href="${url}" target="_blank" rel="noopener noreferrer">${t}${icon("out")}</a>`).join("")}`;
}

// ---------- The paper card ----------

/** plan: the titles of the steps, already safe text. */
export const cardHTML = (plan) => `<div class="card"><h3>If my phone is stolen</h3><p>Go somewhere safe. Borrow a phone. Open <b>thiefmind.vercel.app</b></p>
  <ol>${plan.map(t => `<li>${t}</li>`).join("")}</ol>
  <dl>${["Bank, block cards","Phone company, block SIM","A person I trust","My IMEI"].map(t => `<div><dt>${t}</dt><dd></dd></div>`).join("")}</dl>
  <p><b>Never write a password or a PIN on this card.</b></p></div>`;
