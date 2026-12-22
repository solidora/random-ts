import { describe, test } from "vite-plus/test";
import {
  createRandomProvider,
  mulberry32PseudoRandomAlgorithm,
  sfc32PseudoRandomAlgorithm,
} from "../dist/deterministic.mjs";

// Each benchmark repeats its call DRAWS times, so the measured work is the library's and not
// the harness overhead of a single sub-microsecond call. Benchmarks return their results so the
// engine cannot drop the calls as dead code.
const DRAWS = 1_000;

const sfc32 = createRandomProvider()
  .asDrivenBy((drive) => drive.withSeed(42))
  .create();
const mulberry32 = createRandomProvider()
  .asDrivenBy((drive) => drive.withSeed(42).withAlgorithm(mulberry32PseudoRandomAlgorithm))
  .create();

const deck = Array.from({ length: 1_000 }, (_, index) => index);
const colors = Array.from({ length: 100 }, (_, index) => `color-${index}`);
const lootTable = [
  { value: "common", chances: 70 },
  { value: "rare", chances: 25 },
  { value: "epic", chances: 5 },
];
const weightedColors = colors.map((value, index) => ({ value, chances: index + 1 }));

describe("algorithms", () => {
  test("raw 32-bit words", async ({ bench }) => {
    const sfc32Next = sfc32PseudoRandomAlgorithm.create(42);
    const mulberry32Next = mulberry32PseudoRandomAlgorithm.create(42);
    await bench("sfc32", () => {
      let total = 0;
      for (let i = 0; i < DRAWS; i++) total += sfc32Next();
      return total;
    }).run();
    await bench("mulberry32", () => {
      let total = 0;
      for (let i = 0; i < DRAWS; i++) total += mulberry32Next();
      return total;
    }).run();
  });
});

describe("create", () => {
  test("seeded provider", async ({ bench }) => {
    // A local reference skips the getter that Vitest's module runner puts on every import.
    const create = createRandomProvider;
    await bench("number seed", () => {
      return create()
        .asDrivenBy((drive) => drive.withSeed(42))
        .create();
    }).run();
    await bench("string seed", () => {
      return create()
        .asDrivenBy((drive) => drive.withSeed("procedural-level-1"))
        .create();
    }).run();
  });
});

describe("generate", () => {
  test("sfc32", async ({ bench }) => {
    await bench("whole d6", () => {
      let total = 0;
      for (let i = 0; i < DRAWS; i++) {
        total += sfc32.generate({ atLeast: 1, atMost: 6, as: "whole" });
      }
      return total;
    }).run();
    await bench("whole beyond 32 bits", () => {
      let total = 0;
      for (let i = 0; i < DRAWS; i++) {
        total += sfc32.generate({ atLeast: 0, below: Number.MAX_SAFE_INTEGER, as: "whole" });
      }
      return total;
    }).run();
    await bench("fractional", () => {
      let total = 0;
      for (let i = 0; i < DRAWS; i++) {
        total += sfc32.generate({ above: 0, below: 1, as: "fractional" });
      }
      return total;
    }).run();
  });

  test("mulberry32", async ({ bench }) => {
    await bench("whole d6", () => {
      let total = 0;
      for (let i = 0; i < DRAWS; i++) {
        total += mulberry32.generate({ atLeast: 1, atMost: 6, as: "whole" });
      }
      return total;
    }).run();
  });
});

describe("pick", () => {
  test("sfc32", async ({ bench }) => {
    await bench("uniform from 100", () => {
      let picked;
      for (let i = 0; i < DRAWS; i++) picked = sfc32.pick({ from: colors });
      return picked;
    }).run();
    await bench("weighted loot table", () => {
      let picked;
      for (let i = 0; i < DRAWS; i++) picked = sfc32.pick({ from: lootTable });
      return picked;
    }).run();
    await bench("weighted from 100", () => {
      let picked;
      for (let i = 0; i < DRAWS; i++) picked = sfc32.pick({ from: weightedColors });
      return picked;
    }).run();
  });
});

describe("shuffle", () => {
  test("sfc32", async ({ bench }) => {
    await bench("shuffle 1000 items", () => {
      sfc32.shuffle({ from: deck });
      return deck;
    }).run();
    await bench("toShuffled 1000 items", () => {
      return sfc32.toShuffled({ from: deck });
    }).run();
  });
});

describe("happens", () => {
  test("sfc32", async ({ bench }) => {
    await bench("chances out of", () => {
      let count = 0;
      for (let i = 0; i < DRAWS; i++) if (sfc32.happens({ chances: 1, outOf: 20 })) count++;
      return count;
    }).run();
    await bench("probability", () => {
      let count = 0;
      for (let i = 0; i < DRAWS; i++) if (sfc32.happens({ probability: 0.05 })) count++;
      return count;
    }).run();
  });
});
