// Deterministic modes, for tests: the values are the same on every run.
import { createRandomProvider } from "@solidora/random/deterministic";
import { dropLoot } from "./loot.ts";

// Arranged: you declare the values. A pick is declared by its index: 2 is "epic", 0 is "common".
const arranged = createRandomProvider()
  .asArranged((arrange) => arrange.withPickedIndexSequence([2, 0], { whenExhausted: "cycle" }))
  .create();

console.log("arranged", dropLoot(arranged));
console.log("arranged", dropLoot(arranged));
console.log("arranged", dropLoot(arranged));

// Driven: the native algorithms, on a seed you choose. Another seed gives other values.
const driven = createRandomProvider()
  .asDrivenBy((drive) => drive.withSeed(42))
  .create();

console.log("driven  ", dropLoot(driven));
console.log("driven  ", driven.generateMany({ count: 5, atLeast: 1, atMost: 6, as: "whole" }));
console.log("driven  ", driven.toShuffled({ from: ["a", "b", "c", "d"] }));
