// The system provider, from the package's main entry.
import { createRandomProvider } from "@solidora/random";
import { exerciseProvider } from "./scenario.ts";

exerciseProvider("system", createRandomProvider().create());
