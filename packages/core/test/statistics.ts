import { expect } from "vite-plus/test";

/**
 * Checks that `draw` spreads over `outcomes` evenly enough: Pearson's chi-squared statistic
 * stays under the 0.99999 quantile, so a fair source fails about once in 100,000 runs.
 */
export function expectUniform(
  draw: () => number,
  outcomes: number,
  samples: number = 6_000 * outcomes,
): void {
  const counts = Array.from({ length: outcomes }, () => 0);
  for (let i = 0; i < samples; i++) counts[draw()]++;
  const expected = samples / outcomes;
  const chiSquared = counts.reduce((sum, count) => sum + (count - expected) ** 2 / expected, 0);
  // Wilson-Hilferty approximation of the chi-squared 0.99999 quantile.
  const k = outcomes - 1;
  const limit = k * (1 - 2 / (9 * k) + 4.265 * Math.sqrt(2 / (9 * k))) ** 3;
  expect(chiSquared).toBeLessThan(limit);
}
