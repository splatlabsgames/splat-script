import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  assertEntryNamesExports,
  assertHasSource,
  assertImportsStayInside,
  assertNoPrivatePlans,
} from "../../splat-script/test/support/package-rules";

/** The rules that keep the vocabulary public (see README.md). */
const SRC = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../src",
);

test("the package has source files to check", () => {
  assertHasSource(SRC);
});

test("src imports only its own files and Splat Script", () => {
  assertImportsStayInside(SRC, ["@splatlabsgames/splat-script"]);
});

test("no comment in src points at a plan that isn't published", () => {
  assertNoPrivatePlans(SRC);
});

test("the public entry names every export, one by one", () => {
  assertEntryNamesExports(SRC);
});
