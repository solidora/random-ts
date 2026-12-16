# Changelog

## [0.2.0](https://github.com/solidora/random-ts/compare/random-v0.1.0...random-v0.2.0) (2026-12-16)


### ⚠ BREAKING CHANGES

* **core:** Node 18 and Deno before 1.43 are no longer supported.
* **core:** every value produced now draws from the source, even when forced. shuffle and toShuffled draw once more, at the last step, so their result is unchanged but seeded values drawn after a shuffle differ from 0.1.

### Features

* **core:** add generateMany and pickMany ([#4](https://github.com/solidora/random-ts/issues/4)) ([7fcd26b](https://github.com/solidora/random-ts/commit/7fcd26b2933f116c219fb3ad81691c908e88151b))
* **core:** require Node 20.4, Deno 1.43 or Bun 1.0.23 ([#20](https://github.com/solidora/random-ts/issues/20)) ([6a15187](https://github.com/solidora/random-ts/commit/6a151879fb7aa663fcea9747ec250a4cd6ecdbdb))

## 0.1.0 (2026-12-06)


### Features

* **core:** implement random-provider ([0364905](https://github.com/solidora/random-ts/commit/0364905897c1e5b4a0cccd813ef277c9469dd249))
