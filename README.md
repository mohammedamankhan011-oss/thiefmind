# ThiefMind

**Live website: https://thiefmind.vercel.app**

A stolen phone can open your bank, your email and your other accounts. Lists of steps already exist, but a list does not help
when a step fails. **ThiefMind changes the plan when real life goes wrong**, and code checks every plan before a person sees it.

![The first screen of ThiefMind. A house at night with lit rooms named Phone, SIM, Bank, Email and Apps, and a thief beside it.](docs/home.jpg)

## For judges, in one minute

| Question | Short answer | Proof |
|---|---|---|
| What is new? | One AI agent thinks like the thief. A second one plans the rescue around that guess and every step that already failed. The same agents also run a theft drill **before** a theft. | [web/guardian.js](web/guardian.js) |
| Can the AI give bad advice? | In a rescue it can only choose from a fixed list of moves. Code tests each plan and sends a bad one back with the reasons. | [public/moves.js](public/moves.js) |
| What if the AI is down? | A second model is asked. If that fails too, code makes a safe plan, and the page says so. | [web/understand.js](web/understand.js) |
| Does it work? | In a small final test, 15 of 16 first AI plans were safe, and no unsafe plan reached the person. | [Reliability test](#reliability-test) |
| Where was AI **not** better? | In our simulation, plans by AI and by code did about equally well: 27.2 and 27.1. We show that too. | [What we found](#what-we-found) |
| How is location protected? | Each place is locked with a separate key for each trusted person. The PIN never leaves the browser. | [Find my phone](#find-my-phone) |
| Is the code tested? | 497 automated tests, and a type check for the simulation. The website uses no outside libraries. | [tests](tests) |

ThiefMind has two parts:

- **A website** for a stolen phone. Before a theft it helps people get ready. After one it guides them step by step, and
  the plan changes when a step fails.
- **A simulation** of a fight between a phone thief and a guardian. It uses no real accounts or data.
  Almost every number is an assumed value, so results are not predictions.

![How ThiefMind works. Code hides secrets, Gemini reads the message, code checks the answer and the person confirms it. When a step fails, a Thief agent and a Guardian agent make a new plan, and code checks it, sends it back once or replaces it.](docs/architecture.png)

## Try the agents in 2 minutes

No account or key is needed on the live website.

1. Tap **My phone is stolen** and type: `A man on a bike grabbed my Samsung 20 minutes ago while I was using the map.`
2. Tap **Next**, check the facts, and tap **Next** again.
3. Tap **It didn't work** and type: `It says my phone is switched off.`
4. Tap **Change my plan**, then **How we decided**. It shows what the AI did and what code did.

For a safe try with the message already written, tap **Practice rescue** on the first screen. A short video is under **How to use**.

Or tap **I still have my phone** and answer as if your own phone were gone. The agents plan around your weak answers.

| To see | Open |
|---|---|
| The agents' loop and prompts | [web/guardian.js](web/guardian.js) |
| The safety rules and the list of moves | [public/moves.js](public/moves.js) |
| Retries, the backup model and time limits | [web/understand.js](web/understand.js) |
| The theft drill: questions, fixes and countries | [public/drill.js](public/drill.js) |
| What we measured, with the bad results | [Reliability test](#reliability-test) |
| What it cannot do | [Privacy limits](#privacy-limits) and [Find my phone, limits](#find-my-phone) |

## Run it yourself

You need [Node.js](https://nodejs.org) 22 (22.12 or newer), 24 or 26.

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

**3. It finds the right answer in the helper.** "Ask the AI" is on the first screen, and "Help" is on the other pages except Find my phone.
A person asks in their own words. Gemini chooses one or two of our checked answers in [public/help.js](public/help.js).
For an unusual case, such as being abroad with a closed bank, it also writes up to four steps for that person:

```
question -> Writer (AI)    chooses answers, and writes steps. Each step must name the checked fact it comes from
         -> Safety code    refuses numbers, unknown websites, promises and dangerous advice
         -> Checker (AI)   compares each step with its fact
         -> the person     sees the steps, or only our checked answer if anything failed or took too long
```

A question about danger always gets our own words, never the AI's. If the AI is off or busy, simple code chooses an
answer by looking for words, and the page says so. The code is in [web/ask.js](web/ask.js).

### What normal code does

Code owns the list of possible moves, every word and link on the page, and the safety rules. Examples: never repeat a
failed move, try to lock the phone before blocking the SIM, and block the SIM first when codes go to the stolen phone.
In a rescue, the AI can only choose from the list and set the order. Words, links or phone numbers written by the AI
are never shown there. Only the helper shows sentences written by the AI, after the checks above.
Without AI, the website asks three questions and code makes every plan.

If the first Gemini model is busy or gives no answer in 2 seconds, the site also asks a second one and uses the first
good answer. A silent or busy first model is also asked again.

If the AI still cannot read the first message, code reads simple English words in it, and the person checks the answers.
If the AI fails after a step didn't work, code makes the plan. The page always says why the AI was not used, such as no
internet or too many requests.

### Before a theft

"Get ready" on the home page lists six things to do while the person still has the phone, for Android or iPhone. It uses no
AI and cannot check the phone's settings. The ticks stay in the browser tab.

### Theft drill

A fire drill, but for a phone. The person puts the phone face down and answers six questions, such as "Your email asks for a
code. Where does it go?". Two weak spots to look for: the login code goes to the stolen phone, and the bank's number is
only inside it.

```
six answers -> weak answers become failed steps -> Thief agent -> Guardian agent -> Safety check -> a rescue that still works
```

- **The agents do real work here.** They are the same two agents and the same safety check as in the rescue. They must plan
  around everything that would fail for this person, before any theft happens.
- The page lists only the fixes this person needs, with links to the official Google and Apple pages.
- It makes a paper card with the plan and empty lines for the bank's number, the phone company, a trusted person and the IMEI.
- It shows how to block the phone itself by its IMEI, with official pages for India, the United Kingdom, the United States,
  Brazil and Australia, and general advice for other countries.
- Only the phone type and the failed steps go to Gemini. The questions, fixes and links are fixed text. If the AI fails, code
  makes the plan and the page says so.
- The reliability test below did not test the drill. We ran ten made-up mixes of weak answers once on the live site, with one
  to four failed steps each. All 10 first AI plans were safe. One took 17 seconds, but the page waits at most 10.5, so a
  person would have got code's plan there. Results: [data/drill-check.txt](data/drill-check.txt).

**Why the drill asks for the IMEI.** We cannot promise that a phone comes back, but these facts show what helps:

- [City of London Police](https://www.cityoflondon.police.uk/news/city-of-london/news/2025/may/city-of-london-police-tactics-preventing-phone-theft/)
  recovered more than 1,000 stolen phones in two years. Fewer than half went back, because the owner could not be found.
- In a [UK survey by Neighbourhood Watch](https://www.ourwatch.org.uk/news/mobile-phone-theft-what-our-survey-reveals), 29% of
  phone theft victims did not know their IMEI.
- By 29 April 2026, [India's official register](https://pib.gov.in/PressReleasePage.aspx?PRID=2256945) had blocked 5.05 million
  phones by IMEI, and 1.03 million were recovered, about 1 in 5.

### Two futures

"Two futures" shows the same simulated theft twice, on one 60-minute clock. On the left nobody acts. On the right the
owner follows the plan. Doors fall or close as the minutes pass.

It runs the project's own simulation inside the browser. It uses no AI and sends nothing.

**How the example is chosen.** The page runs 500 simulated thefts, seeds 1 to 500, for each future. It shows the average
loss of both. The animated example is the theft whose difference between the two futures is closest to the average
difference. If two are equally close, the lower seed wins. We never pick the best-looking one.

Average loss with the usual order of steps (0 means nothing was lost, 100 means everything):

| The phone was | Got ready first | Nobody acts | With the plan |
|---|---|---|---|
| Open | No | 83.4 | 48.4 |
| Open | Yes | 35.6 | 23.7 |
| Locked | No | 55.9 | 25.8 |
| Locked | Yes | 5.0 | 3.1 |

**What it cannot show**

- **This is a simulation with guessed values. It is not a prediction.** Other guesses would give other averages.
- Only the difference is matched to the average. The example's own two losses can be higher or lower than the averages.
- The right side uses only the order of the person's steps. It does not know which steps really worked.
- In some thefts the plan does not help, and in a few it does worse. The page shows that as it is.
- If the person has not said whether the phone was open or locked, the page uses "open" and says so.

After a change in `src`, run `npm run sim` to rebuild the browser files in `public/sim`. A test fails if they are old.

### Find my phone

The owner sets it up once, before a theft. If an Android phone is stolen, one or two people the owner trusts can see its last
place on a map, open Google's page to lock it, and go straight to the next steps without any questions.

On an iPhone, Apple's own Find My is better, because a person in the same Apple family can find the phone and turn on Lost
Mode. So for an iPhone, ThiefMind only shows how to set that up, and makes a link with the steps. The rest of this part is about
Android.

1. The free app [OwnTracks](https://owntracks.org) on the phone sends its place to ThiefMind: after a move of about 100
   metres, at most once a minute, and a repeat about every 15 minutes. A website alone cannot do this in the background.
2. Each trusted person has a private link. It shows nothing without a PIN.
3. After a theft, the owner tells them the PIN. Link + PIN show the last place, its time, how exact it is and the battery.
   The same page helps them lock the phone: Google's own Remote Lock (android.com/lock) needs its phone number, and Remote Lock must be on before the theft. ThiefMind
   itself cannot lock a phone or change its screen lock. No website can, and that is safer.
4. When the phone is back, the owner changes the PIN with an owner key that was shown once.

**Give the place to the police. Never go after the thief.** We cannot promise that a phone will be found.

**How it is protected**

- Our server locks each place with a separate public key for each person, then saves only the locked place.
- The private key is saved only in locked form. It opens with the PIN and the secret in that person's link together.
- The PIN, the link secret and the owner key never leave the browser. The server gets only values made from them.
- After 5 wrong PINs a link is locked for 15 minutes. A wrong PIN and a link that does not exist get the same answer.
- The phone's password can only send places. It can never read one.
- A new PIN makes a new key, stops the old PIN at once and removes that person's old places. The link stays the same.
- The newest 20 places stay. Everything is deleted after 30 days without an update, or at once with "Delete everything".

**Limits**

- If the phone is off or offline, or the app is stopped or removed, only the last place is shown. A thief can do this.
- A thief who opens OwnTracks can copy its password and send wrong places. A thief who finds a link in the phone's
  messages can keep it locked with wrong PINs. The owner can then remove the person and add them again with a new link.
- Our server sees each place for a moment, before it locks it. The database (Upstash) sees only locked places, but it can
  see when a phone sent one. Vercel, our web host, sees the phone's internet address.
- Map pictures come from OpenStreetMap, only after a correct PIN. It sees which area is viewed and the name of our site.
  "Open in Google Maps" shows the place to Google.
- The free database plan has a monthly limit. If it is reached, this feature stops, but the rescue still works.
- Use it only on your own phone. The people you choose can see where you are when they have the PIN.

It needs an Upstash Redis database and two settings on the server: `KV_REST_API_URL` and `KV_REST_API_TOKEN`. Without
them, only this feature is off.

### Privacy limits

- The message is sent to Google Gemini when the person taps Next. "Answer 3 questions instead" sends nothing to it. Google's own terms
  apply to what it receives.
- After a failed step, the phone type, whether it was open or locked, the steps done, the failed moves and any words typed
  there are sent too. We ask Google not to store the request.
- A question to the helper is sent to Google Gemini too, with the question before it, the name of the answer
  read just before it and the rescue steps that are done. Tapping a ready
  question sends nothing. The chat stays in the page until it is reloaded or closed.
- Long numbers and anything that looks like a password, PIN or code are hidden before sending, and in the police
  complaint. This looks for patterns, mostly in English, so it can miss some. Never type secrets.
- Our server code does not save or log messages. The message and progress stay in the browser tab until it is
  closed or cleared.
- The server logs only the Gemini model name and error status, never the message or the key.
- The request limit is basic: it is kept in memory and uses the visitor's internet address.
- The website cannot check whether a step really worked. It shows what the person marked as done.

### If many people use it

- The rescue saves nothing about a person on our server. Only the request limit keeps an internet address in memory for a short time. So the web host can run many copies of it at the same time.
- Google's limit for Gemini or our own request limit is reached first. Then code makes the plans, so a rescue still works. More use needs a paid plan.
- A firewall rule on the web host allows 60 requests a minute from one internet address. The code has its own limits too.
- Find my phone needs a database, so it has its own monthly limit. If it stops, the rescue still works.
- Help to block a phone in a new country is one more entry in [public/drill.js](public/drill.js). The pages are in English only for now.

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

## Reliability test

We tested the website's AI on 16 failed steps and 10 first messages, using the real Gemini models.
**The situations are made up, and this is a small test.** It does not show how the site would do in real thefts.

| | Final test | Practice 1 | Practice 2 |
|---|---|---|---|
| First AI plan was safe | **15 of 16** | 8 of 16 | 12 of 16 |
| Unsafe AI plan, then fixed by the AI | **1 of 16** | 4 of 16 | 3 of 16 |
| Unsafe AI plan, so code made the plan | **0 of 16** | 2 of 16 | 1 of 16 |
| No AI plan in time, so code made it | **0 of 16** | 2 of 16 | 0 of 16 |
| Plan shown to the person broke a safety rule | **0 of 16** | 0 of 16 | 0 of 16 |
| Understood what went wrong, with AI | **15 of 15** | 11 of 13 | 13 of 13 |
| Understood what went wrong, simple code only | **9 of 15** | 7 of 13 | 8 of 13 |
| First message read fully right | **9 of 10** | 9 of 10 | 10 of 10 |
| Time for a new plan, middle / slowest | **2.3 s / 4.9 s** | 3.4 s / 7.5 s | 2.5 s / 7.6 s |

What went wrong in the final test:

- The bank kept the person on hold, but the AI's first plan put the bank first again. The safety check sent the plan
  back, and the AI fixed it. This took 2.9 seconds. The home page shows this run.
- One message said the phone was stolen 8 minutes ago. The AI chose "less than an hour ago", not "just now".

How we tested:

- We used the first practice results to improve the site, then ran the practice set again. The final test uses
  different situations.
- The first final run was cut off by a lost internet connection and a restart, after 13 of 16 plans. No result was saved.
  We changed nothing before this full run.

Full results: [final report](data/reliability-final.txt), [final details](data/reliability-final.json),
[practice 1](data/reliability-practice-before.txt), [practice 2](data/reliability-practice.txt).
To run the practice set again (about 7 minutes, needs a Gemini key): `npm run reliability`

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
- **Phone app for Find my phone:** [OwnTracks for Android](https://github.com/owntracks/android),
  [Eclipse Public License 1.0](https://github.com/owntracks/android/blob/master/LICENSE.md). It is a separate app and not part of our code
- **Map:** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), data under the
  [Open Database License](https://opendatacommons.org/licenses/odbl/), pictures from tile.openstreetmap.org under its
  [tile policy](https://operations.osmfoundation.org/policies/tiles/)
- **Runs on:** [Node.js](https://nodejs.org)
- **Development tools:** [TypeScript](https://www.typescriptlang.org) (Apache 2.0), [tsx](https://tsx.is) (MIT),
  [Vitest](https://vitest.dev) (MIT) and [@types/node](https://www.npmjs.com/package/@types/node) (MIT)
- **Safety information:** the Apple and Android help pages listed in [docs/PLAN.md](docs/PLAN.md), and
  [Google, find a lost Android device](https://support.google.com/android/answer/6160491) and
  [Apple, find a lost iPhone](https://support.apple.com/101593). For "Get ready":
  [Google, theft protection](https://support.google.com/android/answer/15146908) and
  [Apple, Stolen Device Protection](https://support.apple.com/guide/personal-safety/ips93055ab1a/web). For the theft drill:
  [Google, backup codes](https://support.google.com/accounts/answer/1187538),
  [Google, back up](https://support.google.com/android/answer/2819582) and [Apple, back up](https://support.apple.com/108366).
  For blocking a phone: [Sanchar Saathi](https://www.sancharsaathi.gov.in),
  [Ofcom](https://www.ofcom.org.uk/phones-and-broadband/mobile-phones/lost-or-stolen-phone),
  [Immobilise](https://www.immobilise.com) (a private register that the UK police search),
  [FCC](https://www.fcc.gov/consumers/guides/protect-your-mobile-device), [Celular Seguro](https://celularseguro.mj.gov.br) and
  [AMTA](https://amta.org.au/lost-and-stolen-phones)

The website itself uses no outside libraries.
