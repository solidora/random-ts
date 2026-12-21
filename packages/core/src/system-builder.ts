import { RandomProvider } from "./random-provider.ts";
import { mathRandomUint32, uint32Source, webCryptoUint32 } from "./sources.ts";
import type {
  IConformedRandomProviderBuilder,
  IRandomProvider,
  ISecureRandomProvider,
  RandomContract,
} from "./types.ts";
import { assertContract, assertReturnsOptions } from "./validation.ts";

declare const nativeSource: unique symbol;

/**
 * A source `asNative()` draws from: `mathRandomSource` or `bestEffortRandomSource`. Neither is
 * guaranteed to be secure; `conformTo("secure")` is.
 */
export interface INativeRandomSource {
  /** Type-only mark: never set at runtime. */
  readonly [nativeSource]: true;
  /** The source's name, for logs and error messages. */
  readonly name: "mathRandom" | "bestEffort";
}

const source = (name: INativeRandomSource["name"]) =>
  Object.freeze({ name }) as unknown as INativeRandomSource;

/** `Math.random` only: every runtime has it. Fast, but guessable. */
export const mathRandomSource: INativeRandomSource = source("mathRandom");

/**
 * `crypto.getRandomValues` where the runtime has it, else `Math.random`. It may fall back, so it
 * is never typed as secure. The default of `asNative()`.
 */
export const bestEffortRandomSource: INativeRandomSource = source("bestEffort");

/** The words of a native source, chosen when a provider is created. */
function nativeWords(native: INativeRandomSource): () => number {
  return (native === bestEffortRandomSource && webCryptoUint32()) || mathRandomUint32;
}

declare const sourceSet: unique symbol;

/** Configures `asNative()`. `TSourceSet` turns `true` once `withSource()` set a source. */
export interface INativeRandomOptions<TSourceSet extends boolean = false> {
  /** Type-only mark: never set at runtime. */
  readonly [sourceSet]?: TSourceSet;
  /**
   * Draws every value from this source only: `mathRandomSource` or `bestEffortRandomSource`.
   * @throws {TypeError} If `source` is not one of them.
   */
  withSource(source: INativeRandomSource): INativeRandomOptions<true>;
}

/** Starts building a native random provider: pick the mode first. */
export interface IRandomProviderBuilder {
  /**
   * Draws every value from `bestEffortRandomSource`, or, after `conformTo("secure")`, from
   * `crypto.getRandomValues` only.
   */
  asNative(): INativeRandomProviderBuilder;
  /**
   * Draws every value from the source `configure` sets, and only from it, e.g.
   * `(native) => native.withSource(mathRandomSource)`.
   * @throws {TypeError} If `configure` is not a function, sets no source, or returns something
   * other than the options it was given.
   */
  asNative(
    configure: (native: INativeRandomOptions) => INativeRandomOptions<true>,
  ): ISourcedRandomProviderBuilder;
}

/** Builds a random provider drawing from the source `withSource()` set. */
export interface ISourcedRandomProviderBuilder {
  /** Builds the random provider. */
  create(): IRandomProvider;
}

/** Builds a native random provider, best effort unless it conforms to a contract. */
export interface INativeRandomProviderBuilder extends ISourcedRandomProviderBuilder {
  /**
   * Conforms the provider to `contract`. `"secure"` draws from `crypto.getRandomValues` only,
   * with no fallback: `create()` throws where the runtime lacks it.
   * @throws {TypeError} If `contract` is not `"secure"`.
   */
  conformTo(contract: RandomContract): IConformedRandomProviderBuilder<ISecureRandomProvider>;
}

class SecureRandomProviderBuilder implements IConformedRandomProviderBuilder<ISecureRandomProvider> {
  /** @throws {TypeError} If the runtime has no `crypto.getRandomValues`. */
  create(): ISecureRandomProvider {
    const words = webCryptoUint32();
    if (words === undefined) {
      throw new TypeError(
        'conformTo("secure") needs crypto.getRandomValues, which this runtime lacks',
      );
    }
    return new RandomProvider(uint32Source(words)) as unknown as ISecureRandomProvider;
  }
}

class NativeRandomProviderBuilder implements INativeRandomProviderBuilder {
  readonly #source: INativeRandomSource;
  readonly #sourceSet: boolean;

  constructor(native: INativeRandomSource, sourceSet: boolean) {
    this.#source = native;
    this.#sourceSet = sourceSet;
  }

  create(): IRandomProvider {
    return new RandomProvider(uint32Source(nativeWords(this.#source)));
  }

  conformTo(contract: RandomContract): IConformedRandomProviderBuilder<ISecureRandomProvider> {
    assertContract(contract);
    if (this.#sourceSet) {
      throw new TypeError(
        'conformTo("secure") picks its own source; drop withSource(), e.g. createRandomProvider().asNative().conformTo("secure")',
      );
    }
    return new SecureRandomProviderBuilder();
  }
}

const isNativeRandomSource = (value: unknown): value is INativeRandomSource =>
  value === mathRandomSource || value === bestEffortRandomSource;

class NativeRandomOptions {
  source: INativeRandomSource | undefined;

  withSource(native: INativeRandomSource): this {
    if (!isNativeRandomSource(native)) {
      throw new TypeError("withSource() takes mathRandomSource or bestEffortRandomSource");
    }
    this.source = native;
    return this;
  }
}

class RandomProviderBuilder {
  asNative(
    configure?: (native: NativeRandomOptions) => unknown,
  ): INativeRandomProviderBuilder | ISourcedRandomProviderBuilder {
    if (configure === undefined)
      return new NativeRandomProviderBuilder(bestEffortRandomSource, false);
    const example = "(native) => native.withSource(mathRandomSource)";
    if (typeof configure !== "function") {
      throw new TypeError(`asNative() takes nothing, or a function, e.g. ${example}`);
    }
    const options = new NativeRandomOptions();
    assertReturnsOptions("asNative", configure(options), options, example);
    if (options.source === undefined) {
      throw new TypeError(`asNative() needs a source, e.g. ${example}`);
    }
    return new NativeRandomProviderBuilder(options.source, true);
  }
}

/**
 * Starts building a native random provider: `asNative()` draws from `bestEffortRandomSource`,
 * `asNative((native) => native.withSource(source))` only from the source it sets, and
 * `asNative().conformTo("secure")` only from `crypto.getRandomValues`.
 */
export function createRandomProvider(): IRandomProviderBuilder {
  return new RandomProviderBuilder() as IRandomProviderBuilder;
}
