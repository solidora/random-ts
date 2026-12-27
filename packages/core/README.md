# @solidora/random

[![Open in StackBlitz](https://developer.stackblitz.com/img/open_in_stackblitz_small.svg)](https://stackblitz.com/github/solidora/random-ts/tree/main/playground)
[![npm](https://img.shields.io/npm/v/@solidora%2Frandom.svg?cacheSeconds=43200)](https://npmx.dev/package/@solidora/random)
[![jsr](https://img.shields.io/jsr/v/@solidora/random?cacheSeconds=43200)](https://jsr.io/@solidora/random)
[![license](https://img.shields.io/npm/l/@solidora/random?cacheSeconds=43200)](https://github.com/solidora/random-ts/blob/main/LICENSE)

<p align="center">
  <a href="https://solidora.github.io"><img alt="Solidora" src="https://solidora.github.io/solidora-mark.svg" height="128"></a>
</p>

## Solid randomness. Own values. Better tests.

`@solidora/random` is a plain and DI-friendly object that replaces direct calls to `Math.random()` or `crypto.getRandomValues()`: draw numbers, pick items, shuffle lists and roll for events.

Random or secure in production, fully deterministic in tests.  
ESM and CommonJS, for Node, browsers, Deno and Bun.

**`@solidora/random` is still in a PRE-MAJOR version and subject to BREAKING CHANGES; use it with caution!**

## Philosophy

`@solidora/random` makes randomness an explicit, injectable dependency: a single object that generates, picks, shuffles and decides, swappable per call site.

Randomness is scoped per call site and never leaks into unrelated code, making tests deterministic by design. In a test, a draw returns the value your test declared, and only for the code that received the provider. No global patch, no restore or cleanup step.

Your code says what it needs ("a whole number from 1 to 6") instead of how to compute it, and a test declares the result (a 4) instead of the fraction that leads to it.

## Features

- **Several modes**: native, arranged (values you declare), and driven by a seed or by bytes - same API for production and tests.
- **Explicit ranges**: `atLeast`, `above`, `atMost` and `below` say which bounds are included.
- **Unbiased draws**: whole numbers have no modulo bias, and every shuffle order is equally likely.
- **Weighted picks**: give items relative `chances`.
- **Guaranteed secure randomness**: the secure mode builds an `ISecureRandomProvider` that draws only from the runtime's native cryptography. There is no fallback: it throws where `crypto.getRandomValues()` is missing, and TypeScript rejects a provider that isn't secure in its place.
- **Reproducible seeds**: the same seed gives the same values on every runtime.
- **Checked test values**: a declared value that the native provider could never return throws.
- **Narrow interfaces**: code can ask for only what it uses, such as `IRandomPicker`.
- **Tree-shakable**: no deterministic random providers bundled when not imported.

## Install

```bash
npm install @solidora/random
```

```bash
deno add jsr:@solidora/random
```

## Usage

```typescript
// PROD: import the default production random provider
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

// create a production random provider
const loot = new LootTable(createRandomProvider().asNative().create());
```

```typescript
// TEST: import the deterministic random provider
import { createRandomProvider } from "@solidora/random/deterministic";

it("drops an epic item", () => {
  // create a deterministic random provider
  const random = createRandomProvider()
    .asArranged((arrange) => arrange.withFixedPickedIndex(2))
    .create();

  expect(new LootTable(random).drop()).toBe("epic");
});
```

Similar idea for several draws in a row - a game that knows nothing about which mode backs it:

```typescript
// PROD: a dice game, injected with the native random provider
import { createRandomProvider, type IRandomNumberGenerator } from "@solidora/random";

class DiceGame {
  constructor(private readonly random: IRandomNumberGenerator) {}

  // counts the rolls needed to get a 6
  play(): number {
    let rolls = 1;
    while (this.random.generate({ atLeast: 1, atMost: 6, as: "whole" }) !== 6) rolls++;
    return rolls;
  }
}

new DiceGame(createRandomProvider().asNative().create()).play();
```

```typescript
// TEST: same game, injected with an arranged provider instead
it("rolls until it gets a 6", () => {
  const random = createRandomProvider()
    .asArranged((arrange) => arrange.withGeneratedValueSequence([2, 5, 6]))
    .create();

  expect(new DiceGame(random).play()).toBe(3);
});
```

## Random modes

| Mode               | Behavior                                              | Typical use                                      | Note                                       |
| ------------------ | ----------------------------------------------------- | ------------------------------------------------ | ------------------------------------------ |
| Native             | `crypto.getRandomValues`, or `Math.random` without it | Production                                       | May be guessable, see secure               |
| Native, secure     | `crypto.getRandomValues` only, guaranteed             | Tokens, invite codes                             | Throws where the runtime lacks it          |
| Arranged, fixed    | Always the value you declared                         | Tests of a single outcome                        |                                            |
| Arranged, sequence | Returns the values you declared, in order             | Tests of several draws                           | Throws once every value was returned       |
| Driven by a seed   | Pseudo-random values, the same for the same seed      | Games, simulations, tests over many values       | Guessable: never for secrets               |
| Driven by bytes    | Values derived from a byte source you give            | Sharing one source with `@solidora/cryptography` | As deterministic as the source you give it |

```typescript
createRandomProvider().asNative().create(); // from "@solidora/random"
createRandomProvider().asNative().conformTo("secure").create(); // from "@solidora/random"

// from "@solidora/random/deterministic"
createRandomProvider()
  .asArranged((arrange) => arrange.withFixedGeneratedValue(4))
  .create();
createRandomProvider()
  .asArranged((arrange) =>
    arrange.withGeneratedValueSequence([1, 6], { whenExhausted: "repeatLast" }),
  )
  .create();
createRandomProvider()
  .asDrivenBy((drive) => drive.withSeed(42))
  .create();
createRandomProvider()
  .asDrivenBy((drive) => drive.withSource(source))
  .create();
```

`whenExhausted` says what a sequence does once every value was returned: `"throw"` (the default) throws a `RangeError`, `"cycle"` starts over from the first value, `"repeatLast"` keeps returning the last one.

An arranged provider has only the methods you declared values for: calling another one doesn't compile.

## Baseline API

A native or driven provider exposes the whole surface, one interface per role:

```typescript
interface IRandomProvider
  extends
    IRandomNumberGenerator, // generate
    IRandomManyNumberGenerator, // generateMany
    IRandomPicker, // pick
    IRandomManyPicker, // pickMany
    IRandomShuffler, // shuffle, toShuffled
    IRandomEventDecider {} // happens
```

Every method takes one options object:

```typescript
random.generate({ atLeast: 1, atMost: 6, as: "whole" }); // 1 ≤ x ≤ 6, an integer
random.generate({ atLeast: 0, below: 1, as: "fractional" }); // 0 ≤ x < 1
random.generateMany({ count: 6, atLeast: 1, atMost: 49, as: "whole", distinct: true });

random.pick({ from: ["red", "green", "blue"] });
random.pickMany({ from: players, count: 2, distinct: true });

random.shuffle({ from: cards }); // reorders `cards` itself
random.toShuffled({ from: cards }); // returns a shuffled copy

random.happens({ chances: 1, outOf: 20 });
random.happens({ probability: 0.05 });
```

`generate` draws a number from a range, and `generateMany` several, all different with `distinct: true`.

`pick` returns one item, with equal or relative chances, and `pickMany` several.

`shuffle` and `toShuffled` put a list in a random order.

`happens` tells whether an event happens this time.

## Errors

- `RangeError`: a range that holds no value, nothing to pick from, a declared value that doesn't fit the call, or a used-up sequence.
- `TypeError`: a wrong or missing option, or no `crypto.getRandomValues` for a secure provider.

## Learn more

- [Guide](https://solidora.github.io/typescript/random/) - Read the guide
- [API](https://solidora.github.io/typescript/random/api/) - Browse the library API
- [CONTRIBUTING.md](https://github.com/solidora/.github/blob/main/CONTRIBUTING.md) - reporting bugs/features, workflow, releases (shared by every solidora repository).
- [DEVELOPMENT.md](https://github.com/solidora/random-ts/blob/main/DEVELOPMENT.md) - development setup and commands for this repository.
- [CHANGELOG.md](https://github.com/solidora/random-ts/blob/main/packages/core/CHANGELOG.md) - changes log.

## Compatibility

[See compatibility](https://solidora.github.io/typescript/#compatibility)

## License

[MIT](https://github.com/solidora/random-ts/blob/main/LICENSE)
