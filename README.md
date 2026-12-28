# ThiefMind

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

Google Gemini reads the answer to "What happened?" and fills in four things: the phone type, whether it was open
or locked, how long ago it was taken, and which steps the person says are already done. The person can change every
answer, and a step counts as done only after they tap Yes.

### What normal code does

Everything else. Code chooses the steps, their order, the links and the safety advice. It rejects any AI reply that
is not on a fixed list, so words, links or phone numbers written by the AI are never shown. If the AI fails, is slow
or is skipped, the website asks three questions instead.

### Privacy limits

- The message is sent to Google Gemini when the person taps Next. "Skip AI" sends nothing to it. Google's own terms
  apply to what it receives. We ask Google not to store the request.
- Long numbers and anything that looks like a password, PIN or code are hidden before sending, and in the police
  complaint. This looks for patterns, mostly in English, so it can miss some. Never type secrets.
- Our server code does not save or log messages. The message and progress stay in the browser tab until it is
  closed or cleared.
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

- **AI in the project:** [Google Gemini](https://ai.google.dev), model `gemini-3.5-flash-lite`, for reading messages on the
  website and suggesting plans in the learning test
- **AI coding tools:** Claude Code by Anthropic helped build this project, including its code, tests and text
- **Font:** [Figtree](https://github.com/erikdkennedy/figtree), copyright The Figtree Project Authors,
  [SIL Open Font License 1.1](https://openfontlicense.org)
- **Runs on:** [Node.js](https://nodejs.org)
- **Development tools:** [TypeScript](https://www.typescriptlang.org) (Apache 2.0), [tsx](https://tsx.is) (MIT),
  [Vitest](https://vitest.dev) (MIT) and [@types/node](https://www.npmjs.com/package/@types/node) (MIT)
- **Safety information:** the Apple and Android help pages listed in [docs/PLAN.md](docs/PLAN.md)

The website itself uses no outside libraries.
