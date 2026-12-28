/**
 * Runs the website's agents on made-up situations with the real AI and counts what happened, failures included.
 *   npm run reliability          practice situations
 *   npm run reliability final    final situations
 * Needs GEMINI_API_KEY in .env.local. Takes about 7 minutes, because it waits to stay under the free limit.
 */
import { writeFileSync } from "node:fs";
import { hideSecrets } from "../public/check.js";
import { JOBS, MOVES, brokenRules, checkState, readProblem } from "../public/moves.js";
import { runGuardian } from "../web/guardian.js";
import { BACKUP_MODEL, MODEL, sendFromKey, understand } from "../web/understand.js";
import { MESSAGES, PLANS } from "./situations.js";

const set = process.argv[2] === "final" ? "final" : "practice";
const send = sendFromKey();
if (!send) { console.error("Add GEMINI_API_KEY to .env.local first."); process.exit(1); }

const CALLS_A_MINUTE = 10;
let calls = [];
const counted = (...args) => { calls.push(Date.now()); return send(...args); };
/** Waits before a situation starts, so the wait is not part of the measured time. */
async function wait() {
  while ((calls = calls.filter((t) => Date.now() - t < 60_000)).length > CALLS_A_MINUTE - 3) await new Promise((done) => setTimeout(done, 1000));
}
async function timed(run) {
  await wait();
  const start = Date.now(), value = await run();
  return [value, (Date.now() - start) / 1000];
}

const words = (text) => text.split(" ").filter(Boolean);
const plans = [];
for (const [name, kind, lock, done, tried, note, want] of PLANS[set]) {
  const state = checkState({ kind, lock, jobs: JOBS, done: words(done), tried: words(tried).map((t) => ({ move: t.split(":")[0], problem: t.split(":")[1] })) });
  const last = state.tried.at(-1);
  // The website hides secrets before the AI sees the note, so the test must too.
  const [got, seconds] = await timed(() => runGuardian(state, hideSecrets(note.trim()), counted));
  const now = { ...state, tried: [...state.tried.slice(0, -1), { ...last, problem: got.problem }] };
  plans.push({
    name, note, want, understood: got.problem, byWords: note && last.problem === "other" ? readProblem(MOVES[last.move].job, note) : null,
    thiefBy: got.thiefBy, planBy: got.planBy, rejected: got.rejected, plan: got.plan, breaksRules: brokenRules(got.plan, now), seconds,
  });
  console.log(`${plans.length}/${PLANS[set].length} ${name}: plan by ${got.planBy}, ${got.rejected.length} sent back, read as ${got.problem} (${seconds.toFixed(1)} s)`);
}

const messages = [];
for (const [text, phone, lock, time, done] of MESSAGES[set]) {
  const want = { phone, lock, time, done: words(done) };
  const [got, seconds] = await timed(() => understand(text, counted));
  const wrong = got ? Object.keys(want).filter((k) => String(got[k]) !== String(want[k])) : null;
  messages.push({ text, want, got, wrong, seconds });
  console.log(`${messages.length}/${MESSAGES[set].length} message: ${!got ? "no answer" : wrong.length ? `wrong: ${wrong.join(", ")}` : "all correct"} (${seconds.toFixed(1)} s)`);
}

const count = (list, test) => `${list.filter(test).length} of ${list.length}`;
const middle = (list) => [...list].map((x) => x.seconds).sort((a, b) => a - b)[Math.floor(list.length / 2)].toFixed(1);
const slowest = (list) => Math.max(...list.map((x) => x.seconds)).toFixed(1);
const read = plans.filter((p) => p.byWords !== null), answered = messages.filter((m) => m.got);
const lines = [
  `Reliability test, ${set} situations, ${new Date().toISOString().slice(0, 10)}`,
  `Models: ${MODEL}, backup ${BACKUP_MODEL}`,
  "The situations and expected answers are made up. This is a small test, not a promise about real thefts.",
  "",
  "CHANGING THE PLAN AFTER A FAILED STEP",
  `First AI plan was safe:                    ${count(plans, (p) => p.planBy === "ai" && !p.rejected.length)}`,
  `AI plan was unsafe, then fixed by the AI:  ${count(plans, (p) => p.planBy === "ai" && p.rejected.length)}`,
  `AI plan was unsafe, code made the plan:    ${count(plans, (p) => p.planBy === "code" && p.rejected.length)}`,
  `AI gave no plan in time, code made it:     ${count(plans, (p) => p.planBy === "code" && !p.rejected.length)}`,
  `Final plan broke a safety rule:            ${count(plans, (p) => p.breaksRules.length)}`,
  `Thief agent guess came from AI:            ${count(plans, (p) => p.thiefBy === "ai")}`,
  `Understood the owner's words, with AI:     ${count(read, (p) => p.understood === p.want)}`,
  `Same words, simple code only:              ${count(read, (p) => p.byWords === p.want)}`,
  `Time: middle ${middle(plans)} s, slowest ${slowest(plans)} s`,
  "",
  "READING THE FIRST MESSAGE",
  `Every answer correct:                      ${count(messages, (m) => m.wrong?.length === 0)}`,
  `At least one wrong answer:                 ${count(messages, (m) => m.wrong?.length)}`,
  `No answer (the person gets 3 questions):   ${count(messages, (m) => !m.got)}`,
  `Single answers correct:                    ${answered.reduce((n, m) => n + 4 - m.wrong.length, 0)} of ${answered.length * 4}`,
  `Time: middle ${middle(messages)} s, slowest ${slowest(messages)} s`,
  "",
  "WHAT WENT WRONG",
  ...plans.flatMap((p) => [
    ...p.rejected.map((r) => `- ${p.name}: sent back ${r.plan.join(", ")} because: ${r.broken.join(" ")}`),
    ...(p.understood === p.want ? [] : [`- ${p.name}: read as ${p.understood}, expected ${p.want}`]),
    ...(p.planBy === "code" && !p.rejected.length ? [`- ${p.name}: no AI plan`] : []),
  ]),
  ...messages.flatMap((m) => (!m.got ? [`- "${m.text}": no answer`] : m.wrong.map((k) => `- "${m.text}": ${k} was ${m.got[k]}, expected ${m.want[k]}`))),
];
writeFileSync(`data/reliability-${set}.txt`, `${lines.join("\n")}\n`);
writeFileSync(`data/reliability-${set}.json`, `${JSON.stringify({ plans, messages }, null, 1)}\n`);
console.log(`\n${lines.join("\n")}`);
