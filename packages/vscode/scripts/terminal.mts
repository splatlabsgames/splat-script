/**
 * Copies the words of the splat command into src/terminal, which is never
 * edited here: `pnpm words`. They are code as well as data, so the file that
 * `splat words --json` writes isn't enough.
 *
 *   pnpm words                       # from ../splatscript-cli, beside this repository
 *   pnpm words ~/code/splatscript-cli
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FILES = ["colors.ts", "messages.ts", "vocabulary.ts"];

const here = path.dirname(fileURLToPath(import.meta.url));
const command = path.resolve(
  process.argv[2] ?? path.join(here, "../../../../splatscript-cli"),
);
const to = path.join(here, "../src/terminal");

fs.mkdirSync(to, { recursive: true });
for (const file of FILES)
  fs.writeFileSync(
    path.join(to, file),
    `// Copied from the splat command by \`pnpm words\`. Don't change it here.\n${fs.readFileSync(path.join(command, "host/src", file), "utf8")}`,
  );
console.log(`Copied ${FILES.join(", ")} from ${command}`);
