import { existsSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vite-plus/test";
import {
  createRandomProvider,
  mulberry32PseudoRandomAlgorithm,
  sfc32PseudoRandomAlgorithm,
} from "../src/deterministic.ts";
import { seedToUint32 } from "../src/pseudo-random-algorithms.ts";

// The word streams every language port must reproduce, from solidora/_shared-spec.
// A failure here breaks every user's recorded seeds: fix the code, never the file.

interface IStreams {
  version: number;
  length: number;
  seeds: { seed: number | string; uint32: number }[];
  streams: { algorithm: string; seed: number | string; words: number[] }[];
}

const file = new URL("spec/streams.json", import.meta.url);
if (!existsSync(file)) {
  throw new Error("Missing the golden values: run `vp run fetch-specs` first");
}
const spec = JSON.parse(readFileSync(file, "utf8")) as IStreams;
const algorithms = [sfc32PseudoRandomAlgorithm, mulberry32PseudoRandomAlgorithm];
const word = { atLeast: 0, atMost: 2 ** 32 - 1, as: "whole" } as const;

describe("Shared golden streams", () => {
  test("version 1, covering every algorithm", () => {
    expect(spec.version).toBe(1);
    expect(new Set(spec.streams.map((s) => s.algorithm))).toEqual(
      new Set(algorithms.map((a) => a.name)),
    );
  });

  test.each(spec.seeds)("seed $seed is $uint32 in 32 bits", ({ seed, uint32 }) => {
    expect(seedToUint32(seed)).toBe(uint32);
  });

  describe.each(spec.streams)("$algorithm with seed $seed", ({ algorithm: name, seed, words }) => {
    const algorithm = algorithms.find((a) => a.name === name)!;

    test("the algorithm gives the words", () => {
      expect(words).toHaveLength(spec.length);
      const next = algorithm.create(seedToUint32(seed));
      expect(words.map(() => next())).toEqual(words);
    });

    test("the seeded provider draws the words", () => {
      const provider = createRandomProvider()
        .asSeeded()
        .withSeed(seed)
        .withAlgorithm(algorithm)
        .create();
      expect(words.map(() => provider.generate(word))).toEqual(words);
    });
  });
});
