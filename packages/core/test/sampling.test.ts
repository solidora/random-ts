import { describe, expect, test } from "vite-plus/test";
import { drawDistinctWeightedPositions, positionDrawer } from "../src/sampling.ts";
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
