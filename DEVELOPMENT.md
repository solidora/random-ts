# Developing @solidora/random

How to work on this repository: setup, commands, and what a change here has to keep true.
The rules shared by every solidora repository (reporting issues, branch and commit
conventions, pull requests, releases) are in the organization's
[CONTRIBUTING.md](https://github.com/solidora/.github/blob/main/CONTRIBUTING.md), and
vulnerabilities are reported as its
[SECURITY.md](https://github.com/solidora/.github/blob/main/SECURITY.md) describes.

## Setup

Requires [Vite+](https://viteplus.dev/) (`vp`) and [Deno](https://deno.com/) in the PATH. Vite+
downloads the pinned package manager ([Bun](https://bun.com/)) and a compatible
[Node.js](https://nodejs.org/) on its own.

```bash
git clone https://github.com/solidora/random-ts.git
cd random-ts
vp install
```

## Development Commands

| Command                  | What it does                                                                      |
| ------------------------ | --------------------------------------------------------------------------------- |
| `vp test`                | Run all tests                                                                     |
| `vp run build`           | Build every package                                                               |
| `vp check`               | Format, lint, and type-check                                                      |
| `vp run verify-packages` | Pack every publishable package and check the tarball (needs a build first)        |
| `vp run fetch-specs`     | Fetch the cross-language golden values the tests compare against                  |
| `vp run fallow`          | Analyze code quality from the coverage report                                     |
| `vp run bench`           | Build, then run the benchmarks in `packages/core/bench`                           |
| `vp run ready`           | The full local gate: build, check, verify, e2e, TypeScript floor, tests, mutation |

## Benchmarks

The benchmarks in `packages/core/bench` import the built package, so `vp run bench` builds first.
[CodSpeed](https://app.codspeed.io/solidora/random-ts) runs them on every pull request and on
`main` (`.github/workflows/codspeed.yml`) and reports performance changes on the pull request.
The `overrides` in `package.json` pin `vite` and `vitest` to the copies bundled with `vite-plus`,
so the CodSpeed plugin and `vp test` share one Vitest: bump them together with `vite-plus`.

## Local gate

Before pushing, run `vp run ready`. Commit scopes are the package folder names, e.g.
`feat(core): ...`.
