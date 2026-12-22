import { describe, expect, test } from "vite-plus/test";
import {
  drawDistinctNumbers,
  drawDistinctWeightedPositions,
  positionDrawer,
} from "../src/sampling.ts";
import type { IRandomSource } from "../src/sources.ts";

/** A source whose whole draws return `tickets` in order. */
function tickets(values: number[]): IRandomSource {
  let index = 0;
  return {
    generateWhole: () => values[index++],
    generateFractional: () => 0,
  };
}

describe("positionDrawer", () => {
  test("gives each ticket to the position whose chances cover it, skipping no-chance ones", () => {
    const chances = [0, 2, 0, 0, 3, 1, 0];
    const expected = [1, 1, 4, 4, 4, 5];
    const draw = positionDrawer(chances.length, chances);
    const source = tickets(expected.map((_, ticket) => ticket));
    expect(expected.map(() => draw(source))).toEqual(expected);
  });

  test("gives every ticket to a single position", () => {
    const draw = positionDrawer(1, [2]);
    const source = tickets([0, 1]);
    expect([draw(source), draw(source)]).toEqual([0, 0]);
  });

  test("draws among all the tickets", () => {
    const totals: number[] = [];
    const source: IRandomSource = {
      generateWhole: (below) => totals.push(below) && 0,
      generateFractional: () => 0,
    };
    positionDrawer(3, [1, 2, 3])(source);
    positionDrawer(3, undefined)(source);
    expect(totals).toEqual([6, 3]);
  });
});

describe("drawDistinctWeightedPositions", () => {
  test("draws among the tickets left once a position is picked", () => {
    const totals: number[] = [];
    let ticket = 0;
    const source: IRandomSource = {
      generateWhole: (below) => {
        totals.push(below);
        return ticket++ % below;
      },
      generateFractional: () => 0,
    };
    expect(drawDistinctWeightedPositions(source, [1, 0, 2, 3], 3)).toEqual([0, 2, 3]);
    expect(totals).toEqual([6, 5, 3]);
  });
});

describe("drawDistinctNumbers", () => {
  const fractional = (size: number) => ({
    as: "fractional" as const,
    size,
    at: () => 0.25,
    sample: () => 0.75,
    admits: () => true,
  });

  test("draws positions up to 2^16 floats, and numbers past them", () => {
    // The seeded values depend on this limit: moving it would change what a seed draws.
    expect(drawDistinctNumbers(tickets([0]), fractional(2 ** 16), 1)).toEqual([0.25]);
    expect(drawDistinctNumbers(tickets([0]), fractional(2 ** 16 + 1), 1)).toEqual([0.75]);
  });
});
