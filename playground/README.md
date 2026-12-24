# Try @solidora/random

- `native.ts`: the production provider. The values change on every run.
- `deterministic.ts`: the test providers. The values are the same on every run.
- `loot.ts`: the application code both of them use.

Edit a file, then run it again in the terminal:

```bash
npm run native
npm run deterministic
```
