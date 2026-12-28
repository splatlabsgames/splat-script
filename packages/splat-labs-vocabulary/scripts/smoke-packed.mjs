/**
 * Uses the Splat Labs vocabulary as npm would give it, beside Splat Script
 * as npm would give that: the README's own program.
 *
 *   pnpm --filter @splatlabsgames/splat-labs-vocabulary smoke
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  readmeProgram,
  smokePacked,
} from "../../splat-script/scripts/packed.mjs";

const packageDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const readme = readmeProgram(packageDir);

/** What the README says its program makes. */
const readmeChecks = `
  import assert from "node:assert/strict";
  assert.deepEqual(
    read.problems.map((problem) => [problem.line, problem.code, problem.message]),
    [[5, "amount.a-lot", "30 blocks is a lot. I'll use 12 blocks."]],
  );
  assert.equal(read.rules[0].event.word, "see_hero");
  assert.equal(read.rules[0].body[3].args.blocks, 12);
  assert.equal(tidy.split("\\n")[3], "");
  assert.deepEqual(forVillager, []);
  assert.equal(forEnemy, '"when the {Hero} talks to me" is for villagers, not enemies.');
  assert.deepEqual(boxerNotes, []);
  assert.ok(words.includes("when the {Hero} talks to me"));
`;

const required = `
  const { createSplatScript } = require("@splatlabsgames/splat-script");
  const labs = require("@splatlabsgames/splat-labs-vocabulary");
  const splat = createSplatScript(labs.SPLAT_LABS);
  const read = splat.parse('when I start\\n  patrol\\nend', {
    owner: labs.splatLabsOwner(labs.ADVENTURE_ENEMY),
  });
  if (read.problems.length || read.rules.length !== 1)
    throw new Error("a Splat Labs script didn't read");
`;

smokePacked({
  packageDir,
  withPackages: [path.resolve(packageDir, "../splat-script")],
  esm: `${readme}\n${readmeChecks}`,
  cjs: required,
  types: [
    readme,
    `import type { SplatLabsOwner } from "@splatlabsgames/splat-labs-vocabulary";`,
    `const door: SplatLabsOwner = { game: "adventure", character: "object", objectKind: "door" };`,
    `// @ts-expect-error a Splat Labs owner isn't Splat Script's until splatLabsOwner makes it one`,
    `splat.parse("", { owner: door });`,
    `splat.parse("", { owner: splatLabsOwner(door) });`,
    "",
  ].join("\n"),
});
