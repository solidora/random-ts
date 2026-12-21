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
 * A source `asNative()` draws from: `cryptoRandomSource`, `mathRandomSource` or
 * `bestEffortRandomSource`. Only `conformTo("secure")` types a provider as secure.
 */
export interface INativeRandomSource {
  /** Type-only mark: never set at runtime. */
  readonly [nativeSource]: true;
  /** The source's name, for logs and error messages. */
  readonly name: "crypto" | "mathRandom" | "bestEffort";
}

/** `cryptoRandomSource`: the one source `conformTo("secure")` accepts after `withSource()`. */
export interface ICryptoRandomSource extends INativeRandomSource {
  /** The source's name, for logs and error messages. */
  readonly name: "crypto";
}

/** `mathRandomSource`: never secure. */
export interface IMathRandomSource extends INativeRandomSource {
  /** The source's name, for logs and error messages. */
  readonly name: "mathRandom";
}

/** `bestEffortRandomSource`: may fall back to `Math.random`, so never secure. */
export interface IBestEffortRandomSource extends INativeRandomSource {
  /** The source's name, for logs and error messages. */
  readonly name: "bestEffort";
}

const source = <TSource extends INativeRandomSource>(name: TSource["name"]): TSource =>
  Object.freeze({ name }) as unknown as TSource;

/**
 * `crypto.getRandomValues` only, with no fallback: a provider throws when created where the
 * runtime lacks it. `asNative().conformTo("secure")` uses it too.
 */
export const cryptoRandomSource: ICryptoRandomSource = source<ICryptoRandomSource>("crypto");

/** `Math.random` only: every runtime has it. Fast, but guessable. */
export const mathRandomSource: IMathRandomSource = source<IMathRandomSource>("mathRandom");

/**
 * `crypto.getRandomValues` where the runtime has it, else `Math.random`. It may fall back, so it
 * is never typed as secure. The default of `asNative()`.
 */
export const bestEffortRandomSource: IBestEffortRandomSource =
  source<IBestEffortRandomSource>("bestEffort");

/**
 * `crypto.getRandomValues` words.
 * @throws {TypeError} If the runtime lacks it.
 */
function cryptoWords(): () => number {
  const words = webCryptoUint32();
  if (words === undefined) {
    throw new TypeError(
      "cryptoRandomSource needs crypto.getRandomValues, which this runtime lacks",
    );
  }
  return words;
}

/** The words of a native source, chosen when a provider is created. */
function nativeWords(native: INativeRandomSource): () => number {
  if (native === cryptoRandomSource) return cryptoWords();
  return (native === bestEffortRandomSource && webCryptoUint32()) || mathRandomUint32;
}

declare const nativeState: unique symbol;

/** The `withSource()` overloads every `asNative()` options state offers: the last call wins. */
export interface INativeRandomSourceSetter {
  /**
   * Draws every value from `crypto.getRandomValues` only. The provider may still
   * `conformTo("secure")`.
   * @throws {TypeError} If `source` is not one of the native sources.
   */
  withSource(source: ICryptoRandomSource): ICryptoSourcedNativeRandomOptions;
  /**
   * Draws every value from `Math.random` only.
   * @throws {TypeError} If `source` is not one of the native sources.
   */
  withSource(source: IMathRandomSource): IMathRandomSourcedNativeRandomOptions;
  /**
   * Draws every value from `crypto.getRandomValues` where the runtime has it, else from
   * `Math.random`.
   * @throws {TypeError} If `source` is not one of the native sources.
   */
  withSource(source: IBestEffortRandomSource): IBestEffortSourcedNativeRandomOptions;
  /**
   * Draws every value from `source`, typed as any of the native sources: the provider can't
   * `conformTo("secure")`, as `source` may not be `cryptoRandomSource`.
   * @throws {TypeError} If `source` is not one of the native sources.
   */
  withSource(
    source: INativeRandomSource,
  ): IMathRandomSourcedNativeRandomOptions | IBestEffortSourcedNativeRandomOptions;
}

/** `asNative()`'s options, before `withSource()` is called. */
export interface INativeRandomOptions extends INativeRandomSourceSetter {
  /** Type-only mark: never set at runtime. */
  readonly [nativeState]?: "none";
}

/** `asNative()` once `withSource(cryptoRandomSource)` was called: may `conformTo("secure")`. */
export interface ICryptoSourcedNativeRandomOptions extends INativeRandomSourceSetter {
  /** Type-only mark: never set at runtime. */
  readonly [nativeState]?: "crypto";
}

/** `asNative()` once `withSource(mathRandomSource)` was called: never secure. */
export interface IMathRandomSourcedNativeRandomOptions extends INativeRandomSourceSetter {
  /** Type-only mark: never set at runtime. */
  readonly [nativeState]?: "mathRandom";
}

/** `asNative()` once `withSource(bestEffortRandomSource)` was called: never secure. */
export interface IBestEffortSourcedNativeRandomOptions extends INativeRandomSourceSetter {
  /** Type-only mark: never set at runtime. */
  readonly [nativeState]?: "bestEffort";
}

/** Starts building a native random provider: pick the mode first. */
export interface IRandomProviderBuilder {
  /**
   * Draws every value from `bestEffortRandomSource`, or, after `conformTo("secure")`, from
   * `crypto.getRandomValues` only.
   */
  asNative(): INativeRandomProviderBuilder;
  /**
   * Draws every value from `crypto.getRandomValues` only:
   * `(native) => native.withSource(cryptoRandomSource)`. May then `conformTo("secure")`.
   * @throws {TypeError} If `configure` is not a function, sets no source, or returns something
   * other than the options it was given.
   */
  asNative(
    configure: (native: INativeRandomOptions) => ICryptoSourcedNativeRandomOptions,
  ): INativeRandomProviderBuilder;
  /**
   * Draws every value from the source `configure` sets, and only from it, e.g.
   * `(native) => native.withSource(mathRandomSource)`.
   * @throws {TypeError} If `configure` is not a function, sets no source, or returns something
   * other than the options it was given.
   */
  asNative(
    configure: (
      native: INativeRandomOptions,
    ) => IMathRandomSourcedNativeRandomOptions | IBestEffortSourcedNativeRandomOptions,
  ): ISourcedRandomProviderBuilder;
}

/** Builds a random provider drawing from the source `withSource()` set. */
export interface ISourcedRandomProviderBuilder {
  /** Builds the random provider. */
  create(): IRandomProvider;
}

/** Builds a native random provider that may conform to a contract. */
export interface INativeRandomProviderBuilder extends ISourcedRandomProviderBuilder {
  /**
   * Conforms the provider to `contract`. `"secure"` draws from `cryptoRandomSource`:
   * `crypto.getRandomValues` only, with no fallback, so `create()` throws where the runtime
   * lacks it.
   * @throws {TypeError} If `contract` is not `"secure"`.
   */
  conformTo(contract: RandomContract): IConformedRandomProviderBuilder<ISecureRandomProvider>;
}

class SecureRandomProviderBuilder implements IConformedRandomProviderBuilder<ISecureRandomProvider> {
  /** @throws {TypeError} If the runtime has no `crypto.getRandomValues`. */
  create(): ISecureRandomProvider {
    return new RandomProvider(uint32Source(cryptoWords())) as unknown as ISecureRandomProvider;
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
    if (this.#sourceSet && this.#source !== cryptoRandomSource) {
      throw new TypeError(
        `conformTo("secure") draws from cryptoRandomSource only, not ${this.#source.name}; use withSource(cryptoRandomSource), or no withSource()`,
      );
    }
    return new SecureRandomProviderBuilder();
  }
}

const isNativeRandomSource = (value: unknown): value is INativeRandomSource =>
  [cryptoRandomSource, mathRandomSource, bestEffortRandomSource].includes(
    value as INativeRandomSource,
  );

class NativeRandomOptions {
  source: INativeRandomSource | undefined;

  withSource(native: INativeRandomSource): this {
    if (!isNativeRandomSource(native)) {
      throw new TypeError(
        "withSource() takes cryptoRandomSource, mathRandomSource or bestEffortRandomSource",
      );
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
 * `asNative().conformTo("secure")` only from `cryptoRandomSource`.
 */
export function createRandomProvider(): IRandomProviderBuilder {
  return new RandomProviderBuilder() as IRandomProviderBuilder;
}
