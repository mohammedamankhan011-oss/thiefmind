/* The rules of a rescue. Used by the browser and the server, so both check a plan in the same way.
   The AI may only choose from these moves. The words for each move are in app.js, never from the AI. */

export const JOBS = ["phone", "sim", "bank", "email", "apps"];

/** What can go wrong. Each job shows only its own list. */
export const PROBLEMS = {
  phone: ["offline", "no_signin", "not_setup", "other"],
  sim: ["no_answer", "needs_proof", "other"],
  bank: ["no_answer", "needs_proof", "other"],
  email: ["code_lost", "locked_out", "other"],
  apps: ["code_lost", "other"],
};

/**
 * Every move, in the order code prefers them.
 * kind: only for this phone type. blockedBy: useless after these problems. onlyAfter: makes sense only after this problem.
 * backup: only after another way failed. needsSim: does not work once the SIM is blocked.
 */
export const MOVES = {
  lock_wait: { job: "phone", onlyAfter: "offline" },
  lock_number: { job: "phone", kind: "android", needsSim: true, blockedBy: ["offline", "not_setup"] },
  lock_account: { job: "phone", kind: "android", blockedBy: ["no_signin"] },
  lock_signed_in: { job: "phone", kind: "android" },
  lost_web: { job: "phone", kind: "iphone", blockedBy: ["no_signin"] },
  lost_family: { job: "phone", kind: "iphone" },
  sim_call: { job: "sim", blockedBy: ["no_answer"] },
  sim_online: { job: "sim", blockedBy: ["needs_proof"] },
  sim_shop: { job: "sim", backup: true },
  bank_call: { job: "bank" },
  bank_online: { job: "bank" },
  bank_branch: { job: "bank", backup: true },
  email_password: { job: "email", blockedBy: ["code_lost", "locked_out"] },
  email_device: { job: "email" },
  email_recover: { job: "email", backup: true },
  apps_password: { job: "apps" },
  apps_help: { job: "apps", backup: true },
};
const MAX_TRIED = 20;

/**
 * The state of one rescue. jobs: what this person does (family may do the rest). done: closed jobs.
 * tried: every move that failed, oldest first. It is the memory that stops the agents repeating a mistake.
 * Returns a clean copy, or null if anything is not on the lists.
 */
export function checkState(v) {
  if (!v || typeof v !== "object") return null;
  const jobs = (list) => (Array.isArray(list) && list.every((j) => JOBS.includes(j)) ? JOBS.filter((j) => list.includes(j)) : null);
  const mine = jobs(v.jobs), done = jobs(v.done);
  if (!mine?.length || !done) return null;
  if (!["android", "iphone"].includes(v.kind) || !["open", "locked", "unknown"].includes(v.lock)) return null;
  if (!Array.isArray(v.tried) || v.tried.length > MAX_TRIED) return null;
  const tried = [];
  for (const t of v.tried) {
    if (!t || !Object.hasOwn(MOVES, t.move) || !PROBLEMS[MOVES[t.move].job].includes(t.problem)) return null;
    tried.push({ move: t.move, problem: t.problem });
  }
  return { kind: v.kind, lock: v.lock, jobs: mine, done, tried };
}

const problemsOf = (state, job) => state.tried.filter((t) => MOVES[t.move].job === job).map((t) => t.problem);

/** The moves that still make sense for one job. */
export function movesFor(state, job) {
  const problems = problemsOf(state, job);
  // The lock request waits for an offline phone, so other ways to send it only waste time.
  if (job === "phone" && problems.includes("offline") && !state.tried.some((t) => t.move === "lock_wait")) return ["lock_wait"];
  return Object.keys(MOVES).filter((id) => {
    const m = MOVES[id];
    return m.job === job && (!m.kind || m.kind === state.kind) && !state.tried.some((t) => t.move === id)
      && !m.blockedBy?.some((p) => problems.includes(p)) && (!m.onlyAfter || problems.includes(m.onlyAfter))
      && !(m.backup && !problems.length) && !(m.needsSim && state.done.includes("sim"));
  });
}

/** Jobs that are not done and still have a move left. */
export const openJobs = (state) => state.jobs.filter((j) => !state.done.includes(j) && movesFor(state, j).length > 0);

/** After "nobody answered": the job to do meanwhile, or undefined if every other job must wait for this one. */
function meanwhile(state) {
  const last = state.tried.at(-1);
  if (last?.problem !== "no_answer") return undefined;
  const busy = MOVES[last.move].job;
  return openJobs(state).find((j) => j !== busy && !(busy === "sim" && problemsOf(state, j).includes("code_lost")));
}

/** Checks a whole plan. Returns the broken rules in plain words, so the Guardian agent can fix them. */
export function brokenRules(plan, state) {
  if (!Array.isArray(plan) || !plan.every((id) => typeof id === "string" && Object.hasOwn(MOVES, id))) return ["Use only move names from the list."];
  const broken = [], open = openJobs(state), order = plan.map((id) => MOVES[id].job), last = state.tried.at(-1);
  for (const id of plan) if (!open.includes(MOVES[id].job) || !movesFor(state, MOVES[id].job).includes(id)) broken.push(`${id} is not possible now.`);
  for (const job of open) {
    const n = order.filter((j) => j === job).length;
    if (n !== 1) broken.push(`Use exactly one move for ${job}, not ${n}.`);
  }
  const before = (a, b) => !order.includes(a) || !order.includes(b) || order.indexOf(a) < order.indexOf(b);
  if (!problemsOf(state, "phone").length && !before("phone", "sim")) broken.push("Try to lock the phone before blocking the SIM, because the lock may need the SIM.");
  for (const job of ["email", "apps"]) if (problemsOf(state, job).includes("code_lost") && !before("sim", job)) broken.push(`Codes go to the stolen phone, so block the SIM before ${job}.`);
  if (meanwhile(state) && order[0] === MOVES[last.move].job) broken.push(`Nobody answered for ${order[0]}, so do another job first and come back.`);
  return broken;
}

const SAYS = {
  phone: { offline: /(?:switched|turned|powered)[ -]?off|offline|(?:not |un)reachable|no (?:internet|signal|network|battery)|battery (?:is |has )?(?:dead|died|empty)/, no_signin: /(?:can.?t|cannot|can not|could ?n.?t|unable to) (?:sign|log) ?in|forgot|\bcode\b/, not_setup: /not (?:set ?up|turned on|available|supported)|refused|says? no\b/ },
  sim: { no_answer: /no ?(?:one|body) |on hold|not answer|n.t answer/, needs_proof: /\bid\b|proof|identity|document/ },
  email: { code_lost: /\b(?:code|otp)\b/, locked_out: /locked out|password (?:is |was )?(?:wrong|changed|n.?ot work|doesn.?t work)/ },
  apps: { code_lost: /\b(?:code|otp)\b/ },
};
SAYS.bank = SAYS.sim;
/** A simple reading of the owner's words, used only when the AI could not read them. English only. */
export function readProblem(job, note) {
  const text = note.toLowerCase();
  if (/\b(?:is|was)(?: not|n.t) (?:switched|turned|powered) ?off/.test(text)) return "other";
  return Object.keys(SAYS[job]).find((p) => SAYS[job][p].test(text)) ?? "other";
}

/** The plan made by code alone. It always follows the rules, so it is the safety net when the AI fails. */
export function codePlan(state) {
  const jobs = openJobs(state), first = meanwhile(state) ?? jobs[0];
  return [first, ...jobs.filter((j) => j !== first)].filter(Boolean).map((job) => movesFor(state, job)[0]);
}

/** The part code expects the thief to try next. An open phone usually leads to the email. */
export function codeTarget(state) {
  const open = JOBS.filter((j) => !state.done.includes(j));
  if (open.includes("phone") && state.lock === "locked" && !problemsOf(state, "phone").length) return "phone";
  if (open.includes("phone") && open.includes("email")) return "email";
  return open.find((j) => j !== "phone") ?? open[0] ?? "";
}

/** Checks everything the server sends back. state is the browser's own copy. */
export function checkGuardian(v, state) {
  if (!v || typeof v !== "object" || !JOBS.includes(v.target) || state.done.includes(v.target)) return null;
  const last = state.tried.at(-1);
  if (!last || !PROBLEMS[MOVES[last.move].job].includes(v.problem)) return null;
  if (last.problem !== "other" && v.problem !== last.problem) return null;
  const now = { ...state, tried: [...state.tried.slice(0, -1), { ...last, problem: v.problem }] };
  if (brokenRules(v.plan, now).length) return null;
  const by = (x) => (x === "ai" ? "ai" : "code");
  const fixes = Number.isInteger(v.fixes) && v.fixes >= 0 && v.fixes <= 2 ? v.fixes : 0;
  // Shown on the page, so keep only known moves and work out the reasons here.
  const rejected = (Array.isArray(v.rejected) ? v.rejected : []).slice(0, 2)
    .map((r) => (Array.isArray(r?.plan) ? r.plan.filter((id) => typeof id === "string" && Object.hasOwn(MOVES, id)).slice(0, 8) : []))
    .map((plan) => ({ plan, broken: brokenRules(plan, now) })).filter((r) => r.broken.length);
  return { target: v.target, problem: v.problem, plan: [...v.plan], thiefBy: by(v.thiefBy), planBy: by(v.planBy), fixes, rejected };
}
