#!/usr/bin/env node
// Downloads the random golden values from solidora/_shared-spec, for local runs and CI.
// Bump SHARED_SPEC to take a new version: it is the only place the version is pinned.
//
// Run it from the repository root: vp run fetch-specs

import { mkdirSync, writeFileSync } from "node:fs";

/** solidora/_shared-spec commit holding the golden values these tests expect. */
const SHARED_SPEC = "d372a86a5b6e4dc9154b9f921d46cabad1d8d4c3";

const target = "packages/core/test/spec";
mkdirSync(target, { recursive: true });
for (const file of ["streams.json"]) {
  const url = `https://raw.githubusercontent.com/solidora/_shared-spec/${SHARED_SPEC}/random/${file}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  writeFileSync(`${target}/${file}`, await response.text());
}
console.log(
  `Fetched the random golden values at solidora/_shared-spec@${SHARED_SPEC.slice(0, 7)}.`,
);
