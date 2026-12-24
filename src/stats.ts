export const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** 95% margin of error for an average. */
export function margin(values: number[]): number {
  const m = mean(values);
  const variance = values.reduce((sum, v) => sum + (v - m) ** 2, 0) / (values.length - 1);
  return 1.96 * Math.sqrt(variance / values.length);
}

/** Points saved. Both sides use the same seeds, so we compare fight by fight. */
export const saved = (before: number[], after: number[]) => before.map((loss, i) => loss - after[i]!);
export const show = (values: number[]) => `${mean(values).toFixed(1)} ±${margin(values).toFixed(1)}`;
export const showSaved = (values: number[]) =>
  `${mean(values) < 0 ? "" : "+"}${mean(values).toFixed(2)} ±${margin(values).toFixed(2)}`;
export const seedsFrom = (first: number, count: number) => Array.from({ length: count }, (_, i) => first + i);
