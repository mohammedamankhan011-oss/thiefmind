import { PROFILES } from "../src/config.js";
import { ITEM_IDS, type Settings, type Status, type Statuses } from "../src/types.js";

export const risky = (change: Partial<Settings> = {}): Settings => ({ ...PROFILES.risky, ...change });

export const life = (change: Partial<Statuses> = {}): Statuses => ({
  ...(Object.fromEntries(ITEM_IDS.map((id) => [id, "safe" as Status])) as Statuses),
  ...change,
});
