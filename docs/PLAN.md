# ThiefMind plan

## The idea

A phone is stolen. A Thief AI and a Guardian AI fight over a safe, simulated copy of a
person's digital life. The person learns their weakest points before a real theft.

## Part 1: the simulation (done)

TypeScript and Vitest. No database.

- [x] 1. New project with Vitest, git and this plan
- [x] 2. Digital life as a graph: nine items, four states, and links between them
- [x] 3. Six settings that change the risk
- [x] 4. A 60-minute fight, with a time and a chance for each move and a delayed owner
- [x] 5. Every number in one file, marked "official source" or "assumption"
- [x] 6. One simple thief, plus a random guardian and a checklist guardian
- [x] 7. Seeded randomness, and 100 fights scored by weighted loss
- [x] 8. A minute-by-minute story, then results tables

## How it works

| File | Job |
| --- | --- |
| `src/config.ts` | Every time, chance and weight, and the two example people |
| `src/types.ts` | The names of items, states and settings |
| `src/graph.ts` | The links, and how settings change them |
| `src/players.ts` | The thief and the two guardians |
| `src/fight.ts` | Runs one 60-minute fight |
| `src/report.ts` | Runs many fights and formats the results |
| `src/cli.ts` | Prints everything |
| `src/people.ts` | The five invented people, and the 50/50 unlocked assumption |
| `src/plan.ts` | Plans as checked JSON: ordered moves with simple conditions |
| `src/learn.ts` | The learning loop, shared by AI with code and code-only |
| `src/ai.ts` | What each AI is told, and slow, counted, saved AI calls |
| `scripts/learn.ts` | Runs the learning and the final test |

Item states:

- **safe**: the thief has no way in right now
- **exposed**: the thief has at least one way to try
- **taken**: the thief controls it
- **locked**: the owner secured it for the rest of the fight

The loss score adds up the importance of every item the thief ended up with. An item that
was taken and then won back counts as half.

## Part 2: learning (done)

A thief and a guardian answer each other for 5 rounds. Each turn has 3 new plans and 96 small
code changes. A winner is kept only if it also does better on separate practice fights. The
guardian must do well against every strong thief found so far. Both versions start from last
night's best order. The only difference is who writes the 3 new plans: Gemini or code.

- A side sees only its own information, plans, results and lessons. See `View` in `src/types.ts`.
- The guardian's score is half the average over all strong thieves and half the worst one.
- The final test uses 5,000 new fights per person against 5 thieves that were never used in learning.
  Each was built by code to hurt one of the five guardians.
- AI limits: one call at a time, at least 16 seconds apart, 12 per person, 60 in total. If a person's calls
  run out, code plans fill the turn. This happened in 5 of 50 turns, because Google was often busy.

Full results: [data/results.txt](../data/results.txt). Replies: [data/ai](../data/ai).

## Part 3: the website (done)

Plain HTML, CSS and JavaScript. No outside libraries, no login, no analytics. Only "Find my phone" uses a database.

| File | Job |
| --- | --- |
| `public/app.js` | The screens, and every word and link the person sees |
| `public/win.js` | Windows on top of a page: the browser's Back button closes them and the person stays on the page |
| `public/story.js` | What the page remembers, and why the AI was not used |
| `public/check.js` | Hides secrets, checks the AI's answer, and reads simple messages without AI |
| `public/moves.js` | The list of moves, the safety rules, and code's own plan |
| `public/house.js` | The drawing of the house at night, its rooms and the thief |
| `public/home.js` | The home page below the first screen. `tests/home.test.js` compares its numbers with the README |
| `public/drill.js` | The theft drill: questions, fixes, the paper card, and official pages for blocking a phone |
| `public/futures.js` | The "Two futures" screen |
| `src/futures.ts` | Runs one theft twice, the averages, and the choice of the example |
| `public/sim/` | The simulation from `src`, built for the browser with `npm run sim`. Do not edit by hand |
| `web/understand.js` | Asks Gemini to read the first message. Retries, backup model and request limits |
| `web/guardian.js` | The two agents and the safety check |
| `public/find.html`, `public/find.js` | "Find my phone": setup, owner page and the page of a trusted person |
| `public/map.js` | A small map that loads only the pictures in view |
| `public/vault.js` | All keys and locks of "Find my phone", for the browser and the server |
| `web/find.js` | Receives places from OwnTracks, checks PINs, and does the owner's changes |
| `web/store.js` | The database (Upstash Redis) over HTTPS |
| `web/server.js` | Runs the site on one computer. On Vercel, the files in `api/` do this |

**The rescue.** The person says what happened. The page asks only what it still needs, then shows one step at a time for
five doors: phone, SIM, bank, email and other apps. Family can do some steps through a link. The end page has a police
complaint to copy. "Practice" is the same rescue, but its buttons do not open real sites. "Get ready" is a checklist for
before a theft.

**Theft drill.** Six questions, asked as if the phone were gone. A weak answer becomes a failed move, such as `lock_account`
with `no_signin`, so `web/guardian.js` runs unchanged and must plan around several failures. The IMEI and backup questions
have no move, so they lead only to a fix. The page guesses the country from the browser's language and sends it nowhere.

**Two futures.** The same simulated theft, shown twice: nobody acts, and with the person's plan. Both sides use the same
seed and settings. The nine things in the simulation become five doors: "Other" holds the payment app, photos, chats,
social media and saved passwords. The README explains how the example is chosen. The page cannot say what would happen in
a real theft. It is hidden for family helpers.

**Find my phone.** The README explains it for users. Why it is built this way:

- It is a separate page, so an error in it cannot break the rescue. It saves nothing in the browser.
- Each person has their own key pair. With one shared key, a new PIN for one person would need the other person's PIN.
- The browser makes a proof from PIN + link secret, and the server keeps only a scrypt value of that proof. A stolen
  database is not enough to guess a PIN, because the link secret is not in it.
- A try is counted before it is checked, in one database step. Many tries at once give no more than 5 checks. A correct
  PIN gives back only its own try, so a thief with the same link gets no new tries.
- After a correct PIN the page gets a pass for 2 hours. So looking every 15 seconds costs only 2 database commands.
- OwnTracks repeats a message for weeks until it gets a 2xx. So data that can never be saved also gets 200, and only
  "try again later" gets 429 or 503.
- An OwnTracks ping repeats the last place. `created_at` says when the phone was online, `tst` when the place was measured.
- OwnTracks 2.6 blocks setup links until "Allow external configuration" is on, so the page asks for that first.

**The two agents.** They run only after a step fails.

1. The Thief agent guesses which door is in danger next. It does not see the owner's plan or failed moves.
2. The Guardian agent sees that guess and every failed move. It picks one move for each open door, and the order.
3. The safety check is normal code. It rejects a plan that repeats a failed move, misses a door or breaks an order rule.
   A rejected plan goes back once, with the reasons. The browser checks the plan again.

The AI only picks from fixed lists. Text written by the AI never reaches the page.

**Backups**

- First model slow for 2 seconds, busy or lost: a second Gemini model is asked too, and the first model is asked again.
- Used-up free limit: only the second model is asked.
- Message still not read: code reads simple English words. If it is unsure, the page asks the question.
- No safe AI plan within 10 seconds: code makes the plan. The Thief agent may use at most 4 of those seconds.
- The page always says why the AI was not used, for example no internet or too many requests.
- "Answer 3 questions instead" and the family page never use AI.

**Tests**

- `npm test` uses only fake AI replies. It covers the simulation, the learning loop, the secret hiding, the message
  reader, the safety rules, the agents' loop, the retries, the page's memory, Two futures, Find my phone (with a fake database) and the local server.
- `npm run reliability` asks the real Gemini models. The results are in the README. The situations are made up.
- The screens themselves were checked by hand and with temporary browser scripts. There is no permanent browser test.

## Simplifications

These are about the simulation.


- Almost every number is an assumption. Results compare choices inside the game.
  They do not predict real thefts.
- "Codes by SMS or app" is one setting for all accounts. Real accounts differ.
- Theft protection mixes ideas from different phones. The one-hour delay is Apple's.
- The owner never needs a code to secure an account, which is kinder than real life.
- The guardian cannot see what the thief has taken.
- If both sides finish in the same minute, the thief goes first.

## Sources

- Used as a number: [Apple, Stolen Device Protection](https://support.apple.com/en-us/120340) (one-hour delay)
- Background only: [Apple, SIM PIN](https://support.apple.com/en-asia/118228)
- Background only: [Android, theft protection and Remote Lock](https://support.google.com/android/answer/15146908?hl=en)

## Safety rules

- Thief moves stay general, such as "uses the open email to reset an account".
- Never add real instructions for bypassing locks or breaking into accounts.
- Never ask for passwords, PINs or codes of the person's accounts. The PIN of "Find my phone" is made only for it.
  The website sends the first message to Gemini, after hiding what looks secret.
- Never show how a thief does something. Only say which door is in danger.

## Later

Future work, **not built**:

- [ ] Our own Android app for "Find my phone", so people do not need OwnTracks

The database is used only for "Find my phone".
