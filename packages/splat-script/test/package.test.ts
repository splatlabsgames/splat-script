import path from "node:path";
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
  assertImportsStayInside(SRC);
});

test("no comment in src points at a plan that isn't published", () => {
  assertNoPrivatePlans(SRC);
});

test("the public entries name every export, one by one", () => {
  assertEntryNamesExports(SRC);
  assertEntryNamesExports(SRC, "migration/index.ts");
  assertEntryNamesExports(SRC, "player/index.ts");
});
