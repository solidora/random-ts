# Changelog

## [0.3.0](https://github.com/solidora/random-ts/compare/random-v0.2.0...random-v0.3.0) (2026-12-19)


### ⚠ BREAKING CHANGES

* **core:** @solidora/random/deterministic exports SequenceExhaustionBehavior, from @solidora/core, in place of SequenceEnd. @solidora/random now depends on @solidora/core (npm and JSR).
* **core:** asFixed() and asSequential() are gone; use asArranged(). Sequences now throw past their last value instead of repeating it; pass { whenExhausted: "repeatLast" } for the old behaviour.
* **core:** require Bun 1.1.27 and link the requirements to the website ([#39](https://github.com/solidora/random-ts/issues/39))

### Features

* **core:** allow empty sequences that throw and name the role in option errors ([#42](https://github.com/solidora/random-ts/issues/42)) ([478f74f](https://github.com/solidora/random-ts/commit/478f74fc1d9f4a1139c8048c5fb8bf8e09cbf07f))
* **core:** read declared sequences with @solidora/core ([#48](https://github.com/solidora/random-ts/issues/48)) ([e95c756](https://github.com/solidora/random-ts/commit/e95c7563c5070e4640f76442a32d834e52c8c12e))
* **core:** replace asFixed and asSequential with asArranged ([#41](https://github.com/solidora/random-ts/issues/41)) ([9ec9fb5](https://github.com/solidora/random-ts/commit/9ec9fb50d7ab190c5739acad830eb060cbacdc8d))
* **core:** require Bun 1.1.27 and link the requirements to the website ([#39](https://github.com/solidora/random-ts/issues/39)) ([516fc9a](https://github.com/solidora/random-ts/commit/516fc9ae3b13943bd6052da153e35c2c3a4f7252))


### Performance Improvements

* **core:** pool system words and speed up generateMany and pickMany ([#43](https://github.com/solidora/random-ts/issues/43)) ([b1cc449](https://github.com/solidora/random-ts/commit/b1cc44964c683062b44c60482ad873e6f57d3d22))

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
