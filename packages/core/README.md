# @solidora/random

[![Open in StackBlitz](https://developer.stackblitz.com/img/open_in_stackblitz_small.svg)](https://stackblitz.com/github/solidora/random-ts/tree/main/playground)
[![npm](https://img.shields.io/npm/v/@solidora%2Frandom.svg?cacheSeconds=43200)](https://npmx.dev/package/@solidora/random)
[![jsr](https://img.shields.io/jsr/v/@solidora/random?cacheSeconds=43200)](https://jsr.io/@solidora/random)
[![license](https://img.shields.io/npm/l/@solidora/random?cacheSeconds=43200)](https://github.com/solidora/random-ts/blob/main/LICENSE)

<p align="center">
  <a href="https://solidora.github.io"><img alt="Solidora" src="https://solidora.github.io/solidora-mark.svg" height="128"></a>
</p>

`@solidora/random` makes randomness an injectable dependency. Code that draws a number, picks an item, shuffles a list or rolls for an event receives a provider instead of calling `Math.random()`. Random, secure or pseudo-random in production. Deterministic in tests.

ESM and CommonJS, tree-shakable, for Node, browsers, Deno and Bun.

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

const loot = new LootTable(createRandomProvider().asNative().create());
```

```ts
import { createRandomProvider } from "@solidora/random/deterministic";

const loot = new LootTable(
  createRandomProvider()
    .asArranged((arrange) => arrange.withFixedPickedIndex(2))
    .create(),
);
expect(loot.drop()).toBe("epic");
```

## API

Every method takes one options object, so each call reads on its own. Each method also has its own interface, so code can ask for only what it uses: `IRandomNumberGenerator` (`generate`), `IRandomManyNumberGenerator` (`generateMany`), `IRandomPicker` (`pick`), `IRandomManyPicker` (`pickMany`), `IRandomShuffler` (`shuffle`, `toShuffled`) and `IRandomEventDecider` (`happens`). `IRandomProvider` extends all six.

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

### `generateMany({ count, lower, upper, as, distinct })`

Draws `count` numbers from the same range as `generate`. With `distinct: true`, all of them are different, and every set of values is equally likely. `distinct` is `false` by default.

```ts
random.generateMany({ count: 5, atLeast: 1, atMost: 6, as: "whole" }); // five dice, e.g. [2, 2, 1, 3, 5]
random.generateMany({ count: 6, atLeast: 1, atMost: 49, as: "whole", distinct: true }); // a lottery draw
```

`count` is a non-negative safe integer: `count: 0` returns `[]`. A distinct draw throws a `RangeError` when the range holds fewer than `count` values, fractional ranges included: `{ atLeast: 1, atMost: 1, as: "fractional" }` holds one value.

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

### `pickMany({ from, count, distinct })`

Picks `count` items from `from`, plain or weighted like `pick`. `distinct` is required: with `true`, each position of `from` is picked at most once, so equal items at different positions can both come out. Weighted distinct picks are successive weighted picks, each leaving out the positions already picked.

```ts
random.pickMany({ from: players, count: 2, distinct: true }); // two different players
random.pickMany({ from: ["red", "green", "blue"], count: 10, distinct: false }); // repeats allowed
```

`count: 0` returns `[]`, even from an empty `from`. A distinct pick throws a `RangeError` when `from` has fewer than `count` items with chances above 0.

### `shuffle({ from })` and `toShuffled({ from })`

`shuffle` directly mutates `from` itself by reordering it, while `toShuffled` returns a shuffled copy without mutating `from`.  
Every order is equally likely (Fisher-Yates). `shuffle` is denied at compile-time on a readonly array.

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

const random = createRandomProvider().asNative().create();
const board = new Board(() => random.generate({ atLeast: 1, atMost: 6, as: "whole" }));

// In a test:
expect(new Board(() => 4).move(10)).toBe(14);
```

If the component should keep the range itself, it can depend on `IRandomNumberGenerator` instead. The test then injects a fixed provider, which also checks that the declared value fits the range:

```ts
import type { IRandomNumberGenerator } from "@solidora/random";

class Board {
  constructor(private readonly random: IRandomNumberGenerator) {}

  move(position: number): number {
    return position + this.random.generate({ atLeast: 1, atMost: 6, as: "whole" });
  }
}

// In a test, with createRandomProvider from "@solidora/random/deterministic":
const board = new Board(
  createRandomProvider()
    .asArranged((arrange) => arrange.withFixedGeneratedValue(4))
    .create(),
);
expect(board.move(10)).toBe(14);
```

## Native sources

`asNative()` draws from one source, and only that one:

| Builder                                                                                          | Draws from                                                           | Builds                  |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- | ----------------------- |
| `asNative()`, or `withSource(bestEffortRandomSource)`                                            | `crypto.getRandomValues` when the runtime has it, else `Math.random` | `IRandomProvider`       |
| `asNative((native) => native.withSource(mathRandomSource))`                                      | `Math.random` only                                                   | `IRandomProvider`       |
| `asNative((native) => native.withSource(cryptoRandomSource))`                                    | `crypto.getRandomValues` only                                        | `IRandomProvider`       |
| `asNative().conformTo("secure")`, or `withSource(cryptoRandomSource)` then `conformTo("secure")` | `crypto.getRandomValues` only                                        | `ISecureRandomProvider` |

```ts
import { createRandomProvider, mathRandomSource } from "@solidora/random";

const random = createRandomProvider()
  .asNative((native) => native.withSource(mathRandomSource))
  .create();
```

The best effort source picks when `create()` runs, and reads 1024 bytes at a time from `crypto.getRandomValues`. It is fast and fine for games, jitter or sampling, but it promises nothing: it may fall back to `Math.random`, which is guessable.

### Secure randomness

Where values must not be guessed, such as tokens, identifiers or keys, conform the provider to `"secure"`:

```ts
import { createRandomProvider, type ISecureRandomProvider } from "@solidora/random";

const random = createRandomProvider().asNative().conformTo("secure").create();

class InviteCodes {
  constructor(private readonly random: ISecureRandomProvider) {}
}
```

Every value then comes from `crypto.getRandomValues`, 1024 bytes at a time, with no fallback: `create()` throws a `TypeError` where the runtime lacks it. `asNative((native) => native.withSource(cryptoRandomSource)).conformTo("secure")` writes the same thing out explicitly; after `mathRandomSource` or `bestEffortRandomSource`, `conformTo("secure")` fails to compile and throws a `TypeError`. Only `conformTo("secure")` builds an `ISecureRandomProvider`: code that asks for one rejects a best effort, `Math.random` or seeded provider at compile time. A service that needs only some roles can ask for them with the mark, such as `IRandomPicker & ISecureRandom`.

## Deterministic providers

`@solidora/random/deterministic` builds providers that always give the same values. That includes pseudo-random seeded provider.  
It can suit production code that must be reproducible, such as games, simulations or procedural content.

### Arranged

`asArranged()` builds test doubles that return the values you declare in its function. Each role has a fixed method and a sequence method:

| declares                    | fixed                                  | sequence                                         |
| --------------------------- | -------------------------------------- | ------------------------------------------------ |
| `generate()`                | `withFixedGeneratedValue(42)`          | `withGeneratedValueSequence([1, 6, 6])`          |
| `generateMany()`            | `withFixedManyGeneratedValues([1, 6])` | `withManyGeneratedValuesSequence([[1, 6], [3]])` |
| `pick()`                    | `withFixedPickedIndex(1)`              | `withPickedIndexSequence([2, 0])`                |
| `pickMany()`                | `withFixedManyPickedIndexes([2, 0])`   | `withManyPickedIndexesSequence([[2, 0], [1]])`   |
| `happens()`                 | `withFixedHappensOutcome(true)`        | `withHappensOutcomeSequence([true, false])`      |
| `shuffle()`, `toShuffled()` | `withFixedShuffleOrder([2, 0, 1])`     | `withShuffleOrderSequence([[2, 0, 1], [0, 1]])`  |

A fixed role returns its value on every call. A sequence returns its values in order, one per call, and the `Many` sequences take one list per call. The `whenExhausted` option says what comes after the last value:

- `"throw"` (default): the next call throws a `RangeError`, so a test notices a call it did not plan for.
- `"cycle"`: starts again from the first value.
- `"repeatLast"`: returns the last value forever. A fixed role is a one-value sequence that repeats.

An empty sequence throws on its first call. It has nothing to cycle or repeat, so declaring it with `"cycle"` or `"repeatLast"` throws a `RangeError` right away.

Fixed and sequence roles mix on one provider. Declaring a role twice keeps the last declaration.

`create()` returns exactly the roles you declared: `withFixedGeneratedValue()` alone gives an `IRandomNumberGenerator`, all six give an `IRandomProvider`. An undeclared method does not exist on the result, so calling it fails to compile.

```ts
import { createRandomProvider } from "@solidora/random/deterministic";

const random = createRandomProvider()
  .asArranged((arrange) =>
    arrange
      .withGeneratedValueSequence([1, 6], { whenExhausted: "repeatLast" })
      .withFixedShuffleOrder([2, 0, 1]),
  )
  .create();

random.generate({ atLeast: 1, atMost: 6, as: "whole" }); // 1
random.generate({ atLeast: 1, atMost: 6, as: "whole" }); // 6
random.generate({ atLeast: 1, atMost: 6, as: "whole" }); // 6, the last value repeats
random.toShuffled({ from: ["a", "b", "c"] }); // ["c", "a", "b"]: the items at indexes 2, 0, 1
```

A declared value must be one the system provider could return for the same call, otherwise the call throws a `RangeError`. A fixed value of 42 passes `generate({ atLeast: 1, atMost: 42, as: "whole" })` but throws on `atMost: 41`, on `below: 42`, or as a whole draw when the value is 2.5. A picked index must exist in `from` and have chances above 0. A `happens()` outcome of `true` throws when the chances are 0, and `false` when the event is certain. A shuffle order must hold as many indexes as `from` has items. A `Many` list must hold `count` values, all different when `distinct` is `true`.

### Seeded

`asDrivenBy((drive) => drive.withSeed(seed))` derives every value from a seeded pseudorandom generator. The same seed gives the same values on every runtime. A release that changes seeded values is a breaking change and says so in the changelog.

```ts
import {
  createRandomProvider,
  mulberry32PseudoRandomAlgorithm,
} from "@solidora/random/deterministic";

const random = createRandomProvider()
  .asDrivenBy((drive) => drive.withSeed(42))
  .create();
const level = createRandomProvider()
  .asDrivenBy((drive) => drive.withSeed("level-1").withAlgorithm(mulberry32PseudoRandomAlgorithm))
  .create();

random.seed; // 42
random.algorithm.name; // "sfc32"
```

- `withSeed()` is required: a safe integer or a string. To vary runs, pass a changing seed and log it, for example `withSeed(Date.now())`, so a failing run can be replayed.
- Each value produced uses the generator once or more, even when the result is forced (a range of one value, a single item, a certain event). So adding or removing a call shifts the values after it, whatever that call returns.
- `withAlgorithm()` is optional: `sfc32` by default, and that default will not change. `mulberry32` is smaller and faster, with a shorter period. Algorithms are passed as values, so a bundle only holds the ones it imports.

### Driven by bytes

`asDrivenBy((drive) => drive.withSource(source))` derives every value from a deterministic byte source instead of a seed, 4 bytes per 32-bit word, little-endian, read only when a value is asked for. The `secureRandomness` of a deterministic [`@solidora/cryptography`](https://jsr.io/@solidora/cryptography) provider is one, so one bytes double can drive both packages in a test. Give it a deterministic source: a native one makes the values non-deterministic. A seed and a source don't mix, and `withAlgorithm()` goes with a seed only: both fail to compile, and throw a `TypeError` at runtime.

### Test doubles for secure code

Nothing deterministic fits an `ISecureRandomProvider` by accident. To test code that asks for one, conform an arranged or driven provider to `"secure"`: its values stay the declared or derived ones, only its type changes.

```ts
import { createRandomProvider } from "@solidora/random/deterministic";

const codes = new InviteCodes(
  createRandomProvider()
    .asDrivenBy((drive) => drive.withSeed(42))
    .conformTo("secure")
    .create(),
);
```

An arranged provider keeps exactly its declared roles: `asArranged((arrange) => arrange.withFixedPickedIndex(0)).conformTo("secure")` builds an `IRandomPicker & ISecureRandom`.

### Call order

Every builder starts with its mode, then `create()`. A mode that needs configuring takes a function, and the `with…()` calls inside it configure that mode only, in any order: `asNative((native) => native.withSource(source))`, `asArranged((arrange) => arrange.withFixed…(…).with…Sequence(…))`, `asDrivenBy((drive) => drive.withSeed(seed))`. It must set what the mode needs (a source, a role, a seed), and return what it was given, or it fails to compile. The function runs once, when the mode is chosen. `conformTo(contract)` may come once between the mode and `create()`: it sets the contract the provider is typed with.

## Example: retry with exponential backoff and jitter

Randomness and time are both injected, so the test controls the delays exactly. This uses [@solidora/time](https://github.com/solidora/time-ts) for the waiting.

```ts
import type { IRandomNumberGenerator } from "@solidora/random";
import type { ITimeProvider } from "@solidora/time";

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

In a test, `createRandomProvider().asArranged((arrange) => arrange.withGeneratedValueSequence([50, 100, 200])).create()` from `@solidora/random/deterministic` declares the three delays, and throws if one of them falls outside its cap or a fourth delay is needed.

## Compatibility

[See compatibility](https://solidora.github.io/typescript/#compatibility)

## License

[MIT](https://github.com/solidora/random-ts/blob/main/LICENSE)
