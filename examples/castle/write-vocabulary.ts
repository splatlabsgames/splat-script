/**
 * Writes the castle's words to vocabulary.json, for the VS Code extension to
 * check its scripts by (.vscode/settings.json). After changing a word:
 *
 *   node --import tsx examples/castle/write-vocabulary.ts && pnpm format
 */
import fs from "node:fs";

import { vocabularyData } from "@splatlabsgames/splat-script";

import { castleScript } from "./castle";

fs.writeFileSync(
  new URL("vocabulary.json", import.meta.url),
  `${JSON.stringify(vocabularyData(castleScript.vocabulary), null, 2)}\n`,
);
