import { describe, test } from "vite-plus/test";
import { createRandomProvider } from "../dist/index.mjs";

// Each benchmark repeats its call DRAWS times, so the measured work is the library's and not
// the harness overhead of a single sub-microsecond call. Benchmarks return their results so the
// engine cannot drop the calls as dead code.
const DRAWS = 1_000;

const random = createRandomProvider().asNative().create();
const deck = Array.from({ length: 1_000 }, (_, index) => index);
const lootTable = [
  { value: "common", chances: 70 },
  { value: "rare", chances: 25 },
  { value: "epic", chances: 5 },
];

describe("native provider", () => {
  test("create", async ({ bench }) => {
    // A local reference skips the getter that Vitest's module runner puts on every import.
    const create = createRandomProvider;
    await bench("create a provider", () => create().asNative().create()).run();
  });

  test("generate", async ({ bench }) => {
    await bench("whole d6", () => {
      let total = 0;
      for (let i = 0; i < DRAWS; i++) {
        total += random.generate({ atLeast: 1, atMost: 6, as: "whole" });
      }
      return total;
    }).run();
    await bench("fractional", () => {
      let total = 0;
      for (let i = 0; i < DRAWS; i++) {
        total += random.generate({ atLeast: 0, below: 1, as: "fractional" });
      }
      return total;
    }).run();
  });

  test("pick", async ({ bench }) => {
    await bench("weighted loot table", () => {
      let picked;
      for (let i = 0; i < DRAWS; i++) picked = random.pick({ from: lootTable });
      return picked;
    }).run();
  });

  test("shuffle", async ({ bench }) => {
    await bench("shuffle 1000 items", () => {
      random.shuffle({ from: deck });
      return deck;
    }).run();
  });

  test("happens", async ({ bench }) => {
    await bench("chances out of", () => {
      let count = 0;
      for (let i = 0; i < DRAWS; i++) if (random.happens({ chances: 1, outOf: 20 })) count++;
      return count;
    }).run();
  });
});
