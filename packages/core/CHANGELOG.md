# Changelog

## [0.3.1](https://github.com/solidora/random-ts/compare/random-v0.3.0...random-v0.3.1) (2026-12-28)


### Bug Fixes

* **playground:** link the playground from the published README ([#73](https://github.com/solidora/random-ts/issues/73)) ([1a97fa5](https://github.com/solidora/random-ts/commit/1a97fa5d2310b59b0c635a2cce6b7b7018646390)), refs [#72](https://github.com/solidora/random-ts/issues/72)

## [0.3.0](https://github.com/solidora/random-ts/compare/random-v0.2.0...random-v0.3.0) (2026-12-21)


### ⚠ BREAKING CHANGES

* **core:** asArranged() declarations go in its function: asArranged((arrange) => arrange.withFixedPickedIndex(1)). asSeeded().withSeed(seed).withAlgorithm(algorithm) becomes asDrivenBy((drive) => drive.withSeed(seed).withAlgorithm(algorithm)), and the seed is required: there is no default seed of 0 anymore. ISeededRandomProviderBuilder is removed; the mode options are typed IArrangedRandomOptions, IDrivenRandomOptions and INativeRandomOptions.
* **core:** createRandomProvider().create() becomes createRandomProvider().asNative().create().
* **core:** asFixed() and asSequential() are gone; use asArranged(), declaring each role with withFixed…(value) or with…Sequence(values): withGeneratedValue becomes withFixedGeneratedValue, withGeneratedValues becomes withGeneratedValueSequence, withHappensBeing becomes withFixedHappensOutcome and withHappensOutcomeSequence, and so on. IFixedRandomProviderBuilder, IConfiguredFixedRandomProviderBuilder, ISequentialRandomProviderBuilder and IConfiguredSequentialRandomProviderBuilder are gone. Sequences now throw past their last value instead of repeating it; pass { whenExhausted: "repeatLast" } for the old behaviour.
* **core:** require Bun 1.1.27 and link the requirements to the website ([#39](https://github.com/solidora/random-ts/issues/39))

### Features

* **core:** allow empty sequences that throw and name the role in option errors ([#42](https://github.com/solidora/random-ts/issues/42)) ([478f74f](https://github.com/solidora/random-ts/commit/478f74fc1d9f4a1139c8048c5fb8bf8e09cbf07f))
* **core:** configure modes with a function: asArranged, asDrivenBy, asNative ([#56](https://github.com/solidora/random-ts/issues/56)) ([f11403e](https://github.com/solidora/random-ts/commit/f11403e6a22d728d5ddf4f8ac45bcc16d7208f37))
* **core:** draw from Math.random by default and add asSecure(bytes) ([#50](https://github.com/solidora/random-ts/issues/50)) ([e369f23](https://github.com/solidora/random-ts/commit/e369f23e5e4fe12901f85a5a2657e7b5dfdf651f))
* **core:** name each native source state and drive by any IRandomByteGenerator ([#58](https://github.com/solidora/random-ts/issues/58)) ([25b0ccb](https://github.com/solidora/random-ts/commit/25b0ccb3536488027b79525b8f68343814fe77de))
* **core:** pick a native mode and accept only marked secure sources ([#52](https://github.com/solidora/random-ts/issues/52)) ([629e32a](https://github.com/solidora/random-ts/commit/629e32a70466fabb096d996295f21daa4a05fe3b))
* **core:** pick native sources and conform providers to "secure" ([#57](https://github.com/solidora/random-ts/issues/57)) ([db5ff74](https://github.com/solidora/random-ts/commit/db5ff74a0c5aca476dc5d606af6eafe04a7d8b58))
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
