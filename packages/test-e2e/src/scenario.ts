/*
 * Shared smoke checks: plain code, no test framework, so the same scenarios run on every runtime
 * and module format the packages support. A failed check throws, and the scenario exits non-zero.
 */
import type { IRandomProvider } from "@solidora/random";

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`smoke check failed: ${message}`);
}

/** Runs `run`, naming the step in any error it throws. */
export function step(name: string, run: () => void): void {
  try {
    run();
  } catch (error) {
    throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
  }
}

/** Checks `actual` holds the same values as `expected`, in the same order. */
export function checkSame(
  actual: readonly unknown[],
  expected: readonly unknown[],
  what: string,
): void {
  check(
    actual.length === expected.length && actual.every((value, i) => Object.is(value, expected[i])),
    `${what}: got [${actual.join(", ")}], expected [${expected.join(", ")}]`,
  );
}

const isPermutationOf = (actual: readonly unknown[], expected: readonly unknown[]) =>
  actual.length === expected.length && [...actual].sort().join() === [...expected].sort().join();

/** What every provider must honour, whatever its values: ranges, membership, distinctness. */
export function exerciseProvider(name: string, provider: IRandomProvider): void {
  step(`${name} generate`, () => {
    for (let i = 0; i < 200; i++) {
      const die = provider.generate({ atLeast: 1, atMost: 6, as: "whole" });
      check(Number.isInteger(die) && die >= 1 && die <= 6, `whole value ${die} outside 1..6`);
      const ratio = provider.generate({ atLeast: 0, below: 1, as: "fractional" });
      check(ratio >= 0 && ratio < 1, `fractional value ${ratio} outside [0, 1)`);
    }
  });

  step(`${name} generateMany`, () => {
    const values = provider.generateMany({
      atLeast: 1,
      atMost: 100,
      as: "whole",
      count: 50,
      distinct: true,
    });
    check(values.length === 50, `${values.length} values, expected 50`);
    check(new Set(values).size === 50, "distinct values repeat");
    check(
      values.every((v) => Number.isInteger(v) && v >= 1 && v <= 100),
      "a value is outside 1..100",
    );
    checkSame(
      provider.generateMany({ atLeast: 1, atMost: 6, as: "whole", count: 0 }),
      [],
      "count 0",
    );
  });

  step(`${name} pick`, () => {
    const from = ["a", "b", "c"];
    for (let i = 0; i < 50; i++)
      check(from.includes(provider.pick({ from })), "picked a value outside from");
    const weighted = [
      { value: "never", chances: 0 },
      { value: "always", chances: 1 },
    ];
    for (let i = 0; i < 50; i++)
      check(provider.pick({ from: weighted }) === "always", "picked a 0-chance value");
  });

  step(`${name} pickMany`, () => {
    const from = ["a", "b", "c", "d", "e"];
    const picked = provider.pickMany({ from, count: 3, distinct: true });
    check(
      picked.length === 3 && new Set(picked).size === 3,
      `distinct picks [${picked.join(", ")}]`,
    );
    check(
      picked.every((value) => from.includes(value)),
      "picked a value outside from",
    );
  });

  step(`${name} shuffle`, () => {
    const from = [1, 2, 3, 4, 5, 6];
    const shuffled = provider.toShuffled({ from });
    check(isPermutationOf(shuffled, from), `toShuffled gave [${shuffled.join(", ")}]`);
    checkSame(from, [1, 2, 3, 4, 5, 6], "toShuffled left its input");
    provider.shuffle({ from });
    check(isPermutationOf(from, [1, 2, 3, 4, 5, 6]), `shuffle gave [${from.join(", ")}]`);
  });

  step(`${name} happens`, () => {
    check(!provider.happens({ probability: 0 }), "probability 0 happened");
    check(provider.happens({ probability: 1 }), "probability 1 did not happen");
    check(provider.happens({ chances: 1, outOf: 1 }), "1 chance out of 1 did not happen");
  });
}
