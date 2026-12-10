# @solidora/random

[![npm](https://img.shields.io/npm/v/@solidora%2Frandom.svg?cacheSeconds=43200)](https://www.npmjs.com/package/@solidora/random)
[![jsr](https://img.shields.io/jsr/v/@solidora/random?cacheSeconds=43200)](https://jsr.io/@solidora/random)
[![check](https://github.com/solidora/random-ts/actions/workflows/check.yml/badge.svg)](https://github.com/solidora/random-ts/actions/workflows/check.yml)
[![codecov](https://codecov.io/gh/solidora/random-ts/graph/badge.svg)](https://codecov.io/gh/solidora/random-ts)
[![CodSpeed](https://img.shields.io/endpoint?url=https://codspeed.io/badge.json)](https://app.codspeed.io/solidora/random-ts?utm_source=badge)
[![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen?cacheSeconds=43200)](https://www.npmjs.com/package/@solidora/random?activeTab=dependencies)
[![license](https://img.shields.io/npm/l/@solidora/random?cacheSeconds=43200)](https://github.com/solidora/random-ts/blob/main/LICENSE)

`@solidora/random` makes randomness an injectable dependency. Code that draws a number, picks an item, shuffles a list or rolls for an event receives a provider instead of calling `Math.random()`. Random or Pseudo-random in production. Deterministic in tests.

Zero runtime dependencies, ESM and CommonJS, tree-shakable, for Node, browsers, Deno and Bun.

**`@solidora/random` is still in a PRE-MAJOR version and subject to BREAKING CHANGES; use it with caution!**

## Install

```bash
npm install @solidora/random
```

```bash
deno add jsr:@solidora/random
```

## Quick start

```ts
import { createRandomProvider, type IRandomPicker } from "@solidora/random";

class LootTable {
  constructor(private readonly random: IRandomPicker) {}

  drop(): string {
    return this.random.pick({
      from: [
        { value: "common", chances: 70 },
        { value: "rare", chances: 25 },
        { value: "epic", chances: 5 },
      ],
    });
  }
}

const loot = new LootTable(createRandomProvider().create());
```

```ts
import { createRandomProvider } from "@solidora/random/deterministic";

const loot = new LootTable(createRandomProvider().asFixed().withPickedIndex(2).create());
expect(loot.drop()).toBe("epic");
```

## API

Every method takes one options object, so each call reads on its own. Each method also has its own interface, so code can ask for only what it uses: `IRandomNumberGenerator` (`generate`), `IRandomPicker` (`pick`), `IRandomShuffler` (`shuffle`, `toShuffled`) and `IRandomEventDecider` (`happens`). `IRandomProvider` extends all four.

### `generate({ lower, upper, as })`

Draws a number uniformly from a range. It takes exactly one lower bound, one upper bound and `as`:

| bound | included  | excluded |
| ----- | --------- | -------- |
| lower | `atLeast` | `above`  |
| upper | `atMost`  | `below`  |

`as: "whole"` draws among the integers inside the range, so bounds don't have to be integers: `{ atLeast: 0.5, atMost: 3.2, as: "whole" }` draws 1, 2 or 3. Whole draws use rejection sampling, with no modulo bias.
`as: "fractional"` works the same and draws among the decimal numbers inside the range: `{ atLeast: 0.5, atMost: 3.2, as: "fractional" }` can draw 0.5, 1.2, ... up to 3.2 included.

```ts
random.generate({ atLeast: 1, atMost: 6, as: "whole" }); // 1 ≤ x ≤ 6, an integer
random.generate({ atLeast: 0, below: 1, as: "fractional" }); // 0 ≤ x < 1
random.generate({ above: 0, below: 1, as: "fractional" }); // 0 < x < 1
```

`generate` throws a `RangeError` when the range holds no value (`{ atLeast: 0.2, atMost: 0.8, as: "whole" }`, `{ above: 5, below: 5, ... }`), when the lower bound is above the upper one (bounds are never swapped), when a bound is `NaN` or infinite, or when a whole range goes beyond safe integers. A missing or doubled bound, or a missing `as`, is a type error, and a `TypeError` at runtime for JavaScript callers.

### `pick({ from })`

Picks one item, each with the same chances:

```ts
random.pick({ from: ["red", "green", "blue"] });
```

Give items relative `chances` to weight them.  
Chances are non-negative integers and need not add up to 100: `{ chances: 3 }` against `{ chances: 1 }` is 3 out of 4.

```ts
random.pick({
  from: [
    { value: "heads", chances: 3 },
    { value: "tails", chances: 1 },
  ],
});
```

An empty `from`, or chances adding up to 0, throws a `RangeError`.

### `shuffle({ from })` and `toShuffled({ from })`

`shuffle` directly mutates `from` itself by reordering it, while `toShuffled` returns a shuffled copy without mutating `from`.  
Every order is equally likely (Fisher-Yates). `shuffle` is denyied at compile-time on a readonly array.

```ts
random.shuffle({ from: cards });
const deck = random.toShuffled({ from: cards });
```

### `happens({ chances, outOf })` or `happens({ probability })`

Tells whether an event happens this time.

```ts
if (random.happens({ chances: 1, outOf: 20 })) criticalHit(); // exact, no floating point
if (random.happens({ probability: errorRate })) simulateFailure(); // a computed value from 0 to 1
```

`chances` and `outOf` are integers, with `0 ≤ chances ≤ outOf` and `outOf > 0`.

## A component that needs kind of "a dice"

When a component only needs one kind of draw, it can depend on a plain function instead of a provider. Production wraps a provider call, and a test passes the value it wants:

```ts
import { createRandomProvider } from "@solidora/random";

class Board {
  constructor(private readonly rollDice: () => number) {}

  move(position: number): number {
    return position + this.rollDice();
  }
}

const random = createRandomProvider().create();
const board = new Board(() => random.generate({ atLeast: 1, atMost: 6, as: "whole" }));

// In a test:
expect(new Board(() => 4).move(10)).toBe(14);
```

If the component should keep the range itself, it can depend on `IRandomNumberGenerator` instead. The test then injects a fixed provider, which also checks that the scripted value fits the range:

```ts
import type { IRandomNumberGenerator } from "@solidora/random";

class Board {
  constructor(private readonly random: IRandomNumberGenerator) {}

  move(position: number): number {
    return position + this.random.generate({ atLeast: 1, atMost: 6, as: "whole" });
  }
}

// In a test, with createRandomProvider from "@solidora/random/deterministic":
const board = new Board(createRandomProvider().asFixed().withGeneratedValue(4).create());
expect(board.move(10)).toBe(14);
```

## Deterministic providers

`@solidora/random/deterministic` builds providers that always give the same values. That includes pseudo-random seeded provider.  
It can suit production code that must be reproducible, such as games, simulations or procedural content.

### Fixed and sequential

`asFixed()` and `asSequential()` build test doubles that return the values you script, one builder method per role:

| scripts                     | fixed builder                 | sequential builder                          |
| --------------------------- | ----------------------------- | ------------------------------------------- |
| `generate()`                | `withGeneratedValue(42)`      | `withGeneratedValues([1, 6, 6])`            |
| `pick()`                    | `withPickedIndex(1)`          | `withPickedIndexes([2, 0])`                 |
| `happens()`                 | `withHappensBeing(true)`      | `withHappensBeing([true, false])`           |
| `shuffle()`, `toShuffled()` | `withShuffleOrder([2, 0, 1])` | `withShuffleOrders([[2, 0, 1], [0, 1, 2]])` |

A fixed provider returns its value on every call. A sequential one returns its values in order, then repeats the last one.

`create()` returns exactly the roles you scripted: `withGeneratedValue()` alone gives an `IRandomNumberGenerator`, all four give an `IRandomProvider`. An unscripted method does not exist on the result, so calling it fails to compile.

```ts
import { createRandomProvider } from "@solidora/random/deterministic";

const random = createRandomProvider()
  .asSequential()
  .withGeneratedValues([1, 6])
  .withShuffleOrders([[2, 0, 1]])
  .create();

random.generate({ atLeast: 1, atMost: 6, as: "whole" }); // 1
random.generate({ atLeast: 1, atMost: 6, as: "whole" }); // 6
random.generate({ atLeast: 1, atMost: 6, as: "whole" }); // 6, the last value repeats
random.toShuffled({ from: ["a", "b", "c"] }); // ["c", "a", "b"]: the items at indexes 2, 0, 1
```

A scripted value must be one the system provider could return for the same call, otherwise the call throws a `RangeError`. A fixed value of 42 passes `generate({ atLeast: 1, atMost: 42, as: "whole" })` but throws on `atMost: 41`, on `below: 42`, or as a whole draw when the value is 2.5. A picked index must exist in `from` and have chances above 0. `withHappensBeing(true)` throws when the chances are 0, and `false` when the event is certain. A shuffle order must hold as many indexes as `from` has items.

### Seeded

`asSeeded()` draws from a pseudorandom generator. The same seed gives the same values, in every release and on every runtime.

```ts
import {
  createRandomProvider,
  mulberry32PseudoRandomAlgorithm,
} from "@solidora/random/deterministic";

const random = createRandomProvider().asSeeded().withSeed(42).create();
const level = createRandomProvider()
  .asSeeded()
  .withSeed("level-1")
  .withAlgorithm(mulberry32PseudoRandomAlgorithm)
  .create();

random.seed; // 42
random.algorithm.name; // "sfc32"
```

- The seed is a safe integer or a string, `0` by default. Without `withSeed()`, the provider is still deterministic. To vary runs, pass a seed explicitly and log it, for example `withSeed(Date.now())`, so a failing run can be replayed.
- The algorithm is `sfc32` by default, and that default will not change. `mulberry32` is smaller and faster, with a shorter period. Algorithms are passed as values, so a bundle only holds the ones it imports.

### Call order

Builder methods come after `asFixed()`, `asSequential()` or `asSeeded()`, in any order. `withSeed()` and `withAlgorithm()` only exist after `asSeeded()`.

## Example: retry with exponential backoff and jitter

Randomness and time are both injected, so the test controls the delays exactly. This uses [Time-Provider](https://github.com/jaenyf/time-provider) for the waiting.

```ts
import type { IRandomNumberGenerator } from "@solidora/random";
import type { ITimeProvider } from "@time-provider/core";

export async function retry<T>(
  operation: () => Promise<T>,
  random: IRandomNumberGenerator,
  time: ITimeProvider<Date>,
  attempts = 5,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt + 1 >= attempts) throw error;
      // "Full jitter": wait anywhere between 0 and the exponential cap.
      const cap = 100 * 2 ** attempt;
      const milliseconds = random.generate({ atLeast: 0, atMost: cap, as: "whole" });
      await time.scheduler.timers.wait({ milliseconds });
    }
  }
}
```

In a test, `createRandomProvider().asSequential().withGeneratedValues([50, 100, 200]).create()` from `@solidora/random/deterministic` scripts the three delays, and throws if one of them falls outside its cap.

## License

[MIT](https://github.com/solidora/random-ts/blob/main/LICENSE)
