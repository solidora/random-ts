import { describe, expect, test } from "vite-plus/test";
import { createRandomProvider as createSystemRandomProvider } from "../../../core/dist/index.mjs";
import {
  createRandomProvider as createDeterministicRandomProvider,
  mulberry32PseudoRandomAlgorithm,
} from "../../../core/dist/deterministic.mjs";
import { describeRandomProviderContract } from "../../../core/test/contract.ts";

const d6 = { atLeast: 1, atMost: 6, as: "whole" } as const;
const seeded = () => createDeterministicRandomProvider().asSeeded();

describe("e2e core", () => {
  describeRandomProviderContract("System provider", () => createSystemRandomProvider().create());
  describeRandomProviderContract("Seeded sfc32 provider", () => seeded().withSeed(42).create());
  describeRandomProviderContract("Seeded mulberry32 provider", () =>
    seeded().withSeed(42).withAlgorithm(mulberry32PseudoRandomAlgorithm).create(),
  );

  test("the default seeded provider draws its golden values", () => {
    const provider = seeded().create();
    expect([1, 2, 3, 4, 5].map(() => provider.generate(d6))).toEqual([3, 3, 1, 5, 2]);
  });

  test("a fixed provider returns its scripted values", () => {
    const provider = createDeterministicRandomProvider()
      .asFixed()
      .withGeneratedValue(4)
      .withPickedIndex(1)
      .withHappensBeing(true)
      .withShuffleOrder([2, 0, 1])
      .create();
    expect(provider.generate(d6)).toBe(4);
    expect(provider.pick({ from: ["a", "b", "c"] })).toBe("b");
    expect(provider.happens({ probability: 0.5 })).toBe(true);
    expect(provider.toShuffled({ from: ["a", "b", "c"] })).toEqual(["c", "a", "b"]);
  });

  test("a sequential provider returns its values in order, then repeats the last", () => {
    const provider = createDeterministicRandomProvider()
      .asSequential()
      .withGeneratedValues([1, 6])
      .create();
    expect([1, 2, 3].map(() => provider.generate(d6))).toEqual([1, 6, 6]);
  });
});
