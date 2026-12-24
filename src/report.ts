import { runFight, type FightResult } from "./fight.js";
import { ITEM_NAMES } from "./graph.js";
import { ITEM_IDS, type GuardianOption, type ItemId, type Player, type Settings } from "./types.js";

export interface Summary {
  fights: number;
  averageLoss: number;
  bestLoss: number;
  worstLoss: number;
  /** For each item, the percent of fights in which the thief ever controlled it. */
  takenPercent: Record<ItemId, number>;
}

/** Runs seeds 1, 2, 3... so every guardian and every setting faces the same seeds. */
export function runMany(settings: Settings, guardian: Player<GuardianOption>, fights = 100): Summary {
  const results = Array.from({ length: fights }, (_, i) => runFight({ seed: i + 1, settings, guardian }));
  const losses = results.map((r) => r.lossPercent);
  return {
    fights,
    averageLoss: losses.reduce((sum, loss) => sum + loss, 0) / fights,
    bestLoss: Math.min(...losses),
    worstLoss: Math.max(...losses),
    takenPercent: Object.fromEntries(
      ITEM_IDS.map((id) => [id, (100 * results.filter((r) => r.everTaken.includes(id)).length) / fights]),
    ) as Record<ItemId, number>,
  };
}

export function formatStory(result: FightResult): string {
  const lines = result.events.map(
    (e) => `  ${String(e.minute).padStart(2)} min | ${e.who.padEnd(5)} | ${e.text}`,
  );
  const ending = ITEM_IDS.map((id) => {
    const wonBack = result.statuses[id] === "locked" && result.everTaken.includes(id);
    return `  ${ITEM_NAMES[id].padEnd(17)} ${result.statuses[id]}${wonBack ? " (won back)" : ""}`;
  });
  return [...lines, "", "How each item ended:", ...ending].join("\n");
}

export function formatTable(headers: string[], rows: string[][]): string {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]!.length)));
  const line = (cells: string[]) =>
    "  " + cells.map((c, i) => (i === 0 ? c.padEnd(widths[i]!) : c.padStart(widths[i]!))).join("  ");
  return [line(headers), "  " + widths.map((w) => "-".repeat(w)).join("  "), ...rows.map(line)].join("\n");
}
