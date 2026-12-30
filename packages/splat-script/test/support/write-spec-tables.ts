/** Writes the specification's tables from the code: `pnpm spec:tables`. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { specPages } from "../../spec-tools/pages";
import { writeSpecTables } from "./spec-tables";

const SPEC = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../spec",
);

const pages = specPages(SPEC);
for (const [file, page] of writeSpecTables(pages)) {
  if (page === pages.get(file)) continue;
  fs.writeFileSync(path.join(SPEC, file), page);
  console.log(`Wrote ${file}`);
}
