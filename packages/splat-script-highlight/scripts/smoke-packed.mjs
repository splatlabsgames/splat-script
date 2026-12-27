/**
 * Uses the highlighter as npm would give it: the README's own program, with
 * highlight.js and Shiki as this workspace has them.
 *
 *   pnpm --filter @splatlabsgames/splat-script-highlight smoke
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
// The empty project it runs in can't fetch these two.
const readme = readmeProgram(packageDir).replace(
  /from "((?:highlight\.js|shiki)[^"]*)"/g,
  (_, name) => `from ${JSON.stringify(import.meta.resolve(name))}`,
);

/** What the README says its program makes. */
const readmeChecks = `
  import assert from "node:assert/strict";
  import fs from "node:fs";
  assert.ok(value.startsWith('<span class="hljs-keyword event_">when '));
  assert.match(html, /<span style="color:#B392F0"> *patrol<\\/span>/);
  assert.match(
    hljs.highlight("recharge", { language: "robots" }).value,
    /function_ step__/,
  );
  assert.equal(robotsGrammar.scopeName, "source.splatscript");

  /** Every file a page loads for one of the ready-made languages. */
  function loads(url, seen = new Set()) {
    if (seen.has(url)) return seen;
    seen.add(url);
    const code = fs.readFileSync(new URL(url), "utf8");
    for (const [, from] of code.matchAll(/^(?:import|export)[^;]*?"([^"]+)";/gm)) {
      assert.match(from, /^\\.\\//, url + " loads another package: " + from);
      loads(new URL(from, url).href, seen);
    }
    return seen;
  }
  for (const entry of ["highlightjs", "shiki"]) {
    const files = loads(
      import.meta.resolve("@splatlabsgames/splat-script-highlight/" + entry),
    );
    assert.ok(files.size > 1, "it found the files " + entry + " loads");
    const size = [...files].reduce(
      (sum, url) => sum + fs.statSync(new URL(url)).size,
      0,
    );
    assert.ok(size < 40_000, entry + " is " + size + " bytes");
  }
`;

const required = `
  const splatscript = require("@splatlabsgames/splat-script-highlight/highlightjs").default;
  const grammar = require("@splatlabsgames/splat-script-highlight/shiki").default;
  const { ROLE_LOOKS } = require("@splatlabsgames/splat-script-highlight");
  if (splatscript().name !== "Splat Script" || grammar.name !== "splatscript")
    throw new Error("the languages aren't there");
  if (ROLE_LOOKS.step.highlightjs !== "title.function.step")
    throw new Error("the looks aren't there");
`;

smokePacked({
  packageDir,
  withPackages: [path.resolve(packageDir, "../splat-script")],
  esm: `${readme}\n${readmeChecks}`,
  cjs: required,
  types: `
import {
  ROLE_LOOKS,
  highlightjsLanguage,
  shikiLanguage,
  type ColoredRole,
  type HighlightjsLanguageFn,
  type ShikiLanguage,
} from "@splatlabsgames/splat-script-highlight";
import splatscript from "@splatlabsgames/splat-script-highlight/highlightjs";
import grammar from "@splatlabsgames/splat-script-highlight/shiki";
const role: ColoredRole = "step";
const name: string = ROLE_LOOKS[role].highlightjs;
const own: HighlightjsLanguageFn = highlightjsLanguage({ name });
const languages: ShikiLanguage[] = [grammar, shikiLanguage({ name })];
// @ts-expect-error plain text has no look
ROLE_LOOKS.plain;
export { splatscript, own, languages };
`,
});
