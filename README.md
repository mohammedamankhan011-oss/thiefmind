# ThiefMind

**Live website: https://thiefmind.vercel.app**

ThiefMind has two parts:

- **A website** that helps someone, step by step, after their phone is stolen.
- **A simulation** of a fight between a phone thief and a guardian. It uses no real accounts or data.
  Almost every number is an assumed value, so results are not predictions.

You need [Node.js](https://nodejs.org) 22.9 or newer.

## The website

```
npm install
npm run web
```

Then open http://localhost:3000.

The AI is optional. To turn it on, make a file called `.env.local` with your own Gemini key.
Git ignores this file. Never share it.

```
GEMINI_API_KEY=your-key
```

### What the AI does

**1. It reads the message.** Google Gemini reads the answer to "What happened?" and fills in the phone type, whether it
was open or locked, how long ago it was taken, and which steps are already done. The person can change every answer, and
a step counts as done only after they tap Yes.

**2. Two agents change the plan when a step fails.** After "It didn't work" and a reason:

```
failed step + memory of every failed move
        |
   Thief agent      guesses what is in danger next (it never sees the owner's plan)
        |
   Guardian agent   reads the memory and that guess, and writes a new plan
        |
   Safety check     normal code tests the plan against the rules
        |     \
        |      broken rule: sent back to the Guardian once, with the reasons
        |
   new plan         or code's own plan, if the AI fails, is too slow or breaks the rules twice
```

"How we decided" on the page shows which parts were made by AI and which by code. The loop is in
[web/guardian.js](web/guardian.js) and the rules are in [public/moves.js](public/moves.js).

### What normal code does

Code owns the list of possible moves, every word and link on the page, and the safety rules. Examples: never repeat a
failed move, try to lock the phone before blocking the SIM, and block the SIM first when codes go to the stolen phone.
The AI can only choose from the list and set the order. Words, links or phone numbers written by the AI are never shown.
Without AI, the website asks three questions and code makes every plan.

If the first Gemini model is busy or gives no answer in 2 seconds, the site also asks a second one and uses the first
good answer. A silent or busy first model is also asked again. If the AI still fails after a step didn't work, code reads simple English
words in the person's note, such as "switched off".

### Privacy limits

- The message is sent to Google Gemini when the person taps Next. "Skip AI" sends nothing to it. Google's own terms
  apply to what it receives.
- After a failed step, the phone type, the steps done, the failed moves and any words typed there are sent too. We ask Google not to store the request.
- Long numbers and anything that looks like a password, PIN or code are hidden before sending, and in the police
  complaint. This looks for patterns, mostly in English, so it can miss some. Never type secrets.
- Our server code does not save or log messages. The message and progress stay in the browser tab until it is
  closed or cleared.
- The server logs only the Gemini model name and error status, never the message or the key.
- The request limit is basic: it is kept in memory and uses the visitor's internet address.
- The website cannot check whether a step really worked. It shows what the person marked as done.

## The simulation

```
npm install
npm start
npm test
```

Add plain words to change the fight, in any order:

```
npm start 7 random safer
```

- a number: the seed. The same seed repeats the same fight.
- `random` or `checklist`: the guardian in the story
- `risky` or `safer`: the example person's settings

See [docs/PLAN.md](docs/PLAN.md) for the design and [src/config.ts](src/config.ts) for the numbers.

To see how much a better action order or better fixes could help (takes about a minute):

```
npm run headroom
```

To run the learning test, where a smart thief and a guardian keep answering each other:

```
npm run learn
```

It takes about 30 minutes. The AI replies are saved in `data/ai`, so running it again needs no key and makes
no new calls. If you change the simulation, the saved replies no longer fit and it stops with a message.
The last results are in [data/results.txt](data/results.txt).

### What we found

**Plans made with AI did not beat code-only learning.** Average loss was 27.2 with AI and 27.1 with code only (lower is
better), which counts as a match under the rule we set before the test. Both did better than the simple checklist (32.8).

These numbers come from a simulation built on assumed values. They compare choices inside the game and do not
predict real thefts.

## Tests

```
npm test
npm run typecheck
```

On Windows, if every test file fails to start, open the folder with a capital drive letter, such as `C:\`.

## Credits

- **AI in the project:** [Google Gemini](https://ai.google.dev), model `gemini-3.5-flash-lite`, for reading messages and
  planning on the website, and suggesting plans in the learning test. `gemini-3.1-flash-lite` is the website's backup
- **AI coding tools:** Claude and Claude Code by Anthropic helped build this project, including its code, tests and text
- **Font:** [Figtree](https://github.com/erikdkennedy/figtree), copyright The Figtree Project Authors,
  [SIL Open Font License 1.1](https://openfontlicense.org)
- **Runs on:** [Node.js](https://nodejs.org)
- **Development tools:** [TypeScript](https://www.typescriptlang.org) (Apache 2.0), [tsx](https://tsx.is) (MIT),
  [Vitest](https://vitest.dev) (MIT) and [@types/node](https://www.npmjs.com/package/@types/node) (MIT)
- **Safety information:** the Apple and Android help pages listed in [docs/PLAN.md](docs/PLAN.md), and
  [Google, find a lost Android device](https://support.google.com/android/answer/6160491) and
  [Apple, find a lost iPhone](https://support.apple.com/101593)

The website itself uses no outside libraries.
