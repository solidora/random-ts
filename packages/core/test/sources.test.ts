import { describe, expect, test } from "vite-plus/test";
import { sequence, uint32Source } from "../src/sources.ts";

const words = (values: number[]) => sequence(values, "repeatLast", "word");

describe("uit32Source", () => {
  test("rejects words past the last multiple of count, so modulo has no bias", () => {
    // 2^32 % 3 === 1: the last word, 2^32 - 1, would make 0 slightly more likely.
    const source = uint32Source(words([2 ** 32 - 1, 2 ** 32 - 2]));
    expect(source.generateWhole(3)).toBe((2 ** 32 - 2) % 3);
  });

  test("builds 53-bit draws from two words for counts beyond 32 bits", () => {
    const source = uint32Source(words([2 ** 32 - 1, 5]));
    expect(source.generateWhole(2 ** 52)).toBe((2 ** 21 - 1) * 2 ** 32 + 5 - 2 ** 52);
  });

  test("rejects 53-bit draws past the last multiple of count", () => {
    const source = uint32Source(words([2 ** 32 - 1, 2 ** 32 - 1, 0, 9]));
    expect(source.generateWhole(2 ** 53 - 1)).toBe(9);
  });

  test("builds fractions from 53 bits", () => {
    expect(uint32Source(words([0])).generateFractional()).toBe(0);
    expect(uint32Source(words([2 ** 32 - 1])).generateFractional()).toBe(1 - 2 ** -53);
  });
});
