#!/usr/bin/env node
// Downloads the golden values from solidora/_shared-spec for local test runs.
// CI gets them from the `random/export` action instead. Both use the commit
// pinned in .github/workflows/check.yml, so there is a single version to bump.
//
// Run it from the repository root: vp run fetch-specs

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const workflow = readFileSync(".github/workflows/check.yml", "utf8");
const sha = /solidora\/_shared-spec\/random\/export@([0-9a-f]{40})\b/.exec(workflow)?.[1];
if (sha === undefined) {
  throw new Error("No solidora/_shared-spec/random/export@<sha> step in check.yml");
}

const target = "packages/core/test/spec";
mkdirSync(target, { recursive: true });
for (const file of ["streams.json"]) {
  const url = `https://raw.githubusercontent.com/solidora/_shared-spec/${sha}/random/${file}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  writeFileSync(`${target}/${file}`, await response.text());
}
console.log(`Fetched the random golden values at solidora/_shared-spec@${sha.slice(0, 7)}.`);
