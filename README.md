# ThiefMind

A safe, simulated fight between a phone thief and a guardian. It uses no real accounts or
data. Almost every number is an assumption, so results are not predictions.

You need [Node.js](https://nodejs.org) 22 or newer.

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
