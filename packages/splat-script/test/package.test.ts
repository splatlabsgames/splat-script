import path from "node:path";
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  assertEntryNamesExports,
  assertHasSource,
  assertImportsStayInside,
  assertNoPrivatePlans,
} from "./support/package-rules";

/** The rules that keep Splat Script a language any game can host (see README.md). */
const SRC = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../src",
);

test("the package has source files to check", () => {
  assertHasSource(SRC);
});

test("nothing in src imports from outside src", () => {
  assertImportsStayInside(SRC, [
    "@splatlabsgames/splat-script-legacy",
    "@splatlabsgames/splat-script-2",
  ]);
});

test("no comment in src points at a plan that isn't published", () => {
  assertNoPrivatePlans(SRC);
});

test("the public entries name every export, one by one", () => {
  assertEntryNamesExports(SRC);
  assertEntryNamesExports(SRC, "migration/index.ts");
  assertEntryNamesExports(SRC, "player/index.ts");
});

test("normal language and player imports never reach the migration reader or CLI", () => {
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    assert.ok(!file.startsWith(path.join(SRC, "migration") + path.sep), file);
    const source = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(
      source,
      /from\s+["'](?:node:|@splatlabsgames\/splat-script-(?:legacy|2))/,
      file,
    );
    for (const [, imported] of source.matchAll(
      /(?:from|import)\s*["'](\.[^"']+)["']/g,
    )) {
      const target = path.resolve(path.dirname(file), imported!);
      visit(
        fs.existsSync(target + ".ts")
          ? target + ".ts"
          : path.join(target, "index.ts"),
      );
    }
  };
  visit(path.join(SRC, "index.ts"));
  visit(path.join(SRC, "player/index.ts"));
});
