# SnatchBack plan

## The idea

A phone is stolen. A Thief AI and a Guardian AI fight over a safe, simulated copy of a
person's digital life. The person learns their weakest points before a real theft.

## Tonight: only the simulation

TypeScript and Vitest. No website, no AI and no database yet.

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

Item states:

- **safe**: the thief has no way in right now
- **exposed**: the thief has at least one way to try
- **taken**: the thief controls it
- **locked**: the owner secured it for the rest of the fight

The loss score adds up the importance of every item the thief ended up with. An item that
was taken and then won back counts as half.

## Simplifications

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
- Never ask for or store real personal data.

## Later, not tonight

1. Let AI players choose moves through the `Player` interface in `src/types.ts`.
2. Add a website that shows the fight and the person's weakest points.
3. Add a database only if something needs saving.
