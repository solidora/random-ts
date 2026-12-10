# @solidora/random

[![CodSpeed](https://img.shields.io/endpoint?url=https://codspeed.io/badge.json)](https://app.codspeed.io/solidora/random-ts?utm_source=badge)

Injectable randomness for TypeScript and JavaScript: draw numbers, pick, shuffle and roll for events through an `IRandomProvider`.  
Swap in fixed, sequential or seeded providers when you need the same deterministic values.

**`@solidora/random` is still in a PRE-MAJOR version and subject to BREAKING CHANGES; use it with caution!**

See [packages/core](./packages/core) for the API and details.

## Development

Needs [Vite+](https://viteplus.dev/) (`vp`) and [Deno](https://deno.com/) on the PATH, then:

```bash
vp install
vp run ready   # build, check, verify-packages, test with 100% coverage
vp run bench   # build, then run the benchmarks in packages/core/bench
```

[CodSpeed](https://app.codspeed.io/solidora/random-ts) runs the benchmarks on every pull request and on `main`, and reports performance changes on the pull request.

## License

[MIT](https://github.com/solidora/random-ts/blob/main/LICENSE)
