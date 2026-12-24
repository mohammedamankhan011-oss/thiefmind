import type { Rng } from "./types.js";

/**
 * Seeded randomness: the same seed and label always give the same numbers.
 * Labels give each side its own stream, so one side's choices do not
 * change the other side's luck.
 */
export function createRng(seed: number, label: string): Rng {
  // Turn the seed and label into one starting number (FNV-1a hash).
  let state = 2166136261;
  for (const char of `${seed}:${label}`) {
    state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  }
  // Mulberry32: a small, well-known random number generator.
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number from min to max, including both ends. */
export function randomInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}
