/**
 * The two AI players. Each side gets its own calls and its own memory (its own turns and lessons).
 * Calls are careful: one at a time, slow, counted, and every reply is saved and reused.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG } from "./config.js";
import { LINKS, thiefMoveCost } from "./graph.js";
import { LEARNING, type Proposal, type Proposer, type Situation } from "./learn.js";
import { MAX_MOVES, MOVE_IDS, type Side } from "./plan.js";
import type { Person } from "./people.js";
import { ITEM_IDS } from "./types.js";

export const MODEL = "gemini-3.5-flash-lite";
export const LIMITS = {
  totalCalls: 60,
  callsPerPerson: 12,
  /** Measured from the end of one call to the start of the next. */
  waitMs: 16_000,
  waitAfterErrorMs: 60_000,
};

/** Google said a limit is reached, or our own limit is. The run must stop, not retry. */
export class LimitReached extends Error {}

// ---------- What each side is told ----------

const MEANING: Record<Side, string> = {
  thief: `"has" = items you control right now. "failed" = your own moves that failed at least once.`,
  guardian: `"has" = items you have secured. "failed" = your own moves that failed at least once. You cannot see what the thief has taken.`,
};

function moveTable({ side, person }: Situation): string {
  if (side === "guardian") {
    return ITEM_IDS.map((id) => {
      const g = CONFIG.guardian[id];
      return `- ${id}: secures it. ${g.minutes.value} min, works ${pct(g.chance.value)} (${pct(g.chanceIfTaken.value)} if the thief already has it). Importance ${CONFIG.importance[id].value}`;
    }).join("\n");
  }
  return possibleLinks(person)
    .map((l) => {
      const { minutes, chance } = thiefMoveCost(l, { ...person, snatchedUnlocked: true });
      const needs = l.needs === "holding" ? "always possible" : l.needs === "lockScreen" ? `until the owner locks the phone${l.usesSmsCode ? " or the sim" : ""}` : `needs control of ${l.from}`;
      return `- ${l.id}: gets ${l.to} (${needs}). ${minutes} min, works ${pct(chance)}. Importance ${CONFIG.importance[l.to].value}`;
    })
    .join("\n");
}
/** General knowledge any owner has: which item can open which, with these settings. */
function opens({ person }: Situation): string {
  const links = possibleLinks(person).filter((l) => l.from !== l.to);
  return [...new Set(links.map((l) => l.from))]
    .map((from) => `- ${from} -> ${[...new Set(links.filter((l) => l.from === from).map((l) => l.to))].join(", ")}`)
    .join("\n");
}

/** Moves that the settings do not rule out completely. */
const possibleLinks = (person: Person) =>
  LINKS.filter((l) => !(l.usesSmsCode && person.codesBy === "app"))
    .filter((l) => !(l.blockedBySimPin && person.simPinOn) && !(l.blockedByHiddenPreviews && person.previewsHidden));
const pct = (chance: number) => `${+(100 * chance).toFixed(1)}%`;

export function buildPrompt(s: Situation): string {
  const thief = s.side === "thief";
  const { owner, fight } = CONFIG;
  const history = s.history.map((t) => {
    const scores = t.proposals.map((p) => (p.problem ? `rejected (${p.problem})` : p.score!.toFixed(1))).join(", ");
    return `Round ${t.round}: your best plan then scored ${t.currentScore.toFixed(1)}. Your 3 new plans scored ${scores}. After small code changes the best result was ${t.kept ? "kept" : "not kept"} (${t.checkBefore.toFixed(1)} -> ${t.checkAfter.toFixed(1)} on separate fights). Your lesson: ${t.lesson ?? "none"}`;
  });

  return `You plan for the ${thief ? "THIEF" : "GUARDIAN (the phone's owner)"} in a board-game-like simulation of a stolen phone. Everything is invented. Only the abstract moves below exist.

RULES
- A fight lasts ${fight.lengthMinutes.value} minutes. Each side does one move at a time. A move takes its full time, then works or fails by chance.
- There are nine items. Loss is the importance of every item the thief holds at the end, plus half for items the thief held but lost again. The maximum is 100.
- Half of the phones are stolen unlocked (the thief starts with "phone"), half locked.
- The owner starts acting between minute ${owner.noticeMinMinutes.value + owner.borrowMinMinutes.value} and minute ${owner.noticeMaxMinutes.value + owner.borrowMaxMinutes.value}.
- When the owner secures an item, it is locked for the rest of the fight. Moves that need it stop working for the thief.
- ${thief ? `You can try each move at most ${fight.maxTriesPerThiefMove.value} times.` : "You can try again after a failure."}
- YOUR GOAL: make the average loss as ${thief ? "HIGH" : "LOW"} as possible.${thief ? "" : " Your score is half the average over all strong thieves and half the worst thief, so do well against all of them."}

YOUR MOVES
${moveTable(s)}
${thief ? "" : `\nTHE OWNER'S SETTINGS\nSIM PIN ${s.person.simPinOn ? "on" : "off"}, message previews ${s.person.previewsHidden ? "hidden" : "visible"}, theft protection ${s.person.theftProtectionOn ? "on" : "off"}, codes by ${s.person.codesBy}, extra bank lock ${s.person.bankExtraLock ? "on" : "off"}. You cannot change them.\n\nWHICH ITEMS CAN HELP A THIEF OPEN OTHERS\n${opens(s)}\n`}
HOW A PLAN WORKS
A plan is {"retry": "now" or "later", "moves": [{"move": id, "if": conditions}, ...]}. There can be at most ${MAX_MOVES} moves.
Each time you are free, the game goes down the list and starts the first move that is possible and whose conditions are all true. With "retry": "later" it prefers the moves you have tried least often. If no condition fits, conditions are ignored.
"if" is optional. All given conditions must be true:
- "minuteAtLeast": 0-60, "minuteBelow": 0-60
- "phoneWasUnlocked": true or false (when it was stolen)
- "has": [items], "hasNot": [items], "failed": [move ids]
${MEANING[s.side]}
The same move may appear several times with different conditions. End the list with every useful move without conditions.

YOUR BEST PLAN NOW (average score ${s.currentScore.toFixed(1)})
${JSON.stringify(s.current)}

PRACTICE FIGHTS WITH IT
${s.report}

YOUR MEMORY
${history.length ? history.join("\n") : "This is your first round."}

YOUR TASK (round ${s.round} of ${LEARNING.rounds})
Think about what costs you the most, how moves open or close other moves, and what to do differently when the phone was unlocked or locked.
Propose exactly ${LEARNING.proposals} new, clearly different plans that could beat your best plan. Code will test them and make small improvements.
Also write one short lesson in plain words (at most 25 words) about what the results teach you, for your own memory.`;
}

export function replySchema(side: Side) {
  const items = { type: "array", items: { type: "string", enum: [...ITEM_IDS] } };
  const moveId = { type: "string", enum: [...MOVE_IDS[side]] };
  const minute = { type: "integer", minimum: 0, maximum: 60 };
  return {
    type: "object",
    additionalProperties: false,
    required: ["lesson", "plans"],
    properties: {
      lesson: { type: "string" },
      plans: {
        type: "array",
        minItems: LEARNING.proposals,
        maxItems: LEARNING.proposals,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["retry", "moves"],
          properties: {
            retry: { type: "string", enum: ["now", "later"] },
            moves: {
              type: "array",
              minItems: 1,
              maxItems: MAX_MOVES,
              items: {
                type: "object",
                additionalProperties: false,
                required: ["move"],
                properties: {
                  move: moveId,
                  if: {
                    type: "object",
                    additionalProperties: false,
                    properties: {
                      minuteAtLeast: minute,
                      minuteBelow: minute,
                      phoneWasUnlocked: { type: "boolean" },
                      has: items,
                      hasNot: items,
                      failed: { type: "array", items: moveId },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}

/** Reads the outer reply only. Each plan inside is checked later, one by one. */
export function readReply(text: string): Proposal {
  const reply = JSON.parse(text) as { lesson?: unknown; plans?: unknown };
  if (!Array.isArray(reply?.plans)) throw new Error("the reply has no list of plans");
  const lesson = typeof reply.lesson === "string" ? reply.lesson.replace(/\s+/g, " ").trim().slice(0, 240) : undefined;
  return { plans: reply.plans.slice(0, LEARNING.proposals), ...(lesson && { lesson }) };
}

// ---------- Careful calls ----------

export type Send = (prompt: string, schema: object) => Promise<{ status: number; body: string }>;

interface SavedReply {
  prompt: string;
  status: number;
  /** The text the AI wrote. */
  text?: string;
  usage?: unknown;
  problem?: string;
}

export class CarefulAi {
  private readonly ledger: string;
  constructor(
    private readonly folder: string,
    private readonly send: Send,
    private readonly sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms)),
    private readonly say: (text: string) => void = () => {},
  ) {
    mkdirSync(folder, { recursive: true });
    this.ledger = join(folder, "calls.log");
  }

  /** One line per call, written BEFORE the call, so a crash can never hide one. */
  calls(): string[] {
    return existsSync(this.ledger) ? readFileSync(this.ledger, "utf8").split("\n").filter(Boolean) : [];
  }

  proposer(personKey: string): Proposer {
    return async (situation) => {
      const prompt = buildPrompt(situation);
      const name = `${personKey}-round${situation.round}-${situation.side}`;
      for (let attempt = 1; ; attempt++) {
        const file = join(this.folder, `${name}-try${attempt}.json`);
        let saved: SavedReply;
        if (existsSync(file)) {
          saved = JSON.parse(readFileSync(file, "utf8")) as SavedReply;
          if (saved.prompt !== prompt) throw new Error(`${file} was saved for a different question. The code or numbers changed.`);
        } else {
          saved = await this.call(personKey, name, prompt, replySchema(situation.side));
          writeFileSync(file, JSON.stringify(saved, null, 2) + "\n");
        }
        if (saved.text !== undefined) {
          try {
            return readReply(saved.text);
          } catch {
            this.say(`${name}: the reply was not usable, so I will ask again.`);
          }
        }
      }
    };
  }

  private async call(personKey: string, name: string, prompt: string, schema: object): Promise<SavedReply> {
    const calls = this.calls();
    if (calls.length >= LIMITS.totalCalls) throw new LimitReached(`Our own limit of ${LIMITS.totalCalls} AI calls is used up.`);
    if (calls.filter((c) => c.includes(` ${personKey}-`)).length >= LIMITS.callsPerPerson) {
      throw new LimitReached(`Our own limit of ${LIMITS.callsPerPerson} AI calls for person ${personKey} is used up.`);
    }
    // Always wait first, even after a restart, so two calls can never be too close.
    await this.sleep(LIMITS.waitMs);
    appendFileSync(this.ledger, `${new Date().toISOString()} ${name}\n`);
    this.say(`AI call ${calls.length + 1} of at most ${LIMITS.totalCalls}: ${name}`);

    let result: Awaited<ReturnType<Send>>;
    try {
      result = await this.send(prompt, schema);
    } catch (error) {
      await this.sleep(LIMITS.waitAfterErrorMs);
      return { prompt, status: 0, problem: `no answer (${(error as Error).name})` };
    }
    const { status, body } = result;
    if (status === 429) throw new LimitReached(`Google says a limit is reached. ${body.slice(0, 600)}`);
    if (status >= 400 && status < 500) throw new Error(`Google refused the call (${status}). ${body.slice(0, 600)}`);
    if (status !== 200) {
      await this.sleep(LIMITS.waitAfterErrorMs);
      return { prompt, status, problem: "server error" };
    }
    const reply = JSON.parse(body) as {
      status?: string;
      usage?: unknown;
      steps?: { type: string; content?: { type: string; text?: string }[] }[];
    };
    const text = (reply.steps ?? [])
      .filter((s) => s.type === "model_output")
      .flatMap((s) => s.content ?? [])
      .map((c) => (c.type === "text" ? (c.text ?? "") : ""))
      .join("");
    if (!text) return { prompt, status, usage: reply.usage, problem: `no text (${reply.status})` };
    return { prompt, status, text, usage: reply.usage };
  }
}

/** Sends one question to Gemini. The key stays in the header and is never saved or printed. */
export function geminiSender(key: string): Send {
  return async (prompt, schema) => {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key, "Api-Revision": "2026-05-20" },
      body: JSON.stringify({
        model: MODEL,
        input: prompt,
        store: false,
        generation_config: { thinking_level: "high" },
        response_format: { type: "text", mime_type: "application/json", schema },
      }),
      signal: AbortSignal.timeout(280_000),
    });
    return { status: response.status, body: (await response.text()).split(key).join("[hidden]") };
  };
}
