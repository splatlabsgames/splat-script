/**
 * Writes src/splat-labs.ts, the rules with the words of the Splat Labs
 * games, so the ready-made languages need no parser: `pnpm grammar`. A test
 * fails when what is committed isn't what this writes.
 */
import fs from "node:fs";

import { SPLAT_LABS } from "@splatlabsgames/splat-labs-vocabulary";

import { highlightRules } from "../src/rules";

fs.writeFileSync(
  new URL("../src/splat-labs.ts", import.meta.url),
  `// Written by \`pnpm grammar\` from src/rules.ts and the vocabulary.
import type { HighlightRules } from "./rules";

export const SPLAT_LABS_RULES: HighlightRules = ${JSON.stringify(highlightRules(SPLAT_LABS), null, 2)};
`,
);
