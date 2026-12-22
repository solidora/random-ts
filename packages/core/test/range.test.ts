import { describe, expect, test } from "vite-plus/test";
import { prepareRange } from "../src/range.ts";
import type { IRandomSource } from "../src/sources.ts";

/** A source whose fractional draws return `value`. */
const fraction = (value: number): IRandomSource => ({
  generateWhole: () => 0,
  generateFractional: () => value,
});

describe("prepareRange, fractional", () => {
  const range = prepareRange({ atLeast: 8, atMost: 16, as: "fractional" });

  test("samples in proportion to the draw", () => {
    expect([0, 0.25, 0.5].map((draw) => range.sample(fraction(draw)))).toEqual([8, 10, 12]);
  });

  test("admits its inclusive bounds and nothing past them", () => {
    expect([7.9, 8, 16, 16.1].map(range.admits)).toEqual([false, true, true, false]);
  });
});
