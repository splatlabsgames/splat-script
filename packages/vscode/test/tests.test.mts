import assert from "node:assert/strict";
import test from "node:test";

import { SPLAT_LABS } from "@splatlabsgames/splat-labs-vocabulary";
import {
  createSplatScript,
  SCRIPT_FEATURES,
} from "@splatlabsgames/splat-script";

import {
  isOldSplat,
  lineReader,
  reportFrom,
  saysOf,
  testsIn,
} from "../src/tests";

const splat = createSplatScript(SPLAT_LABS, { features: SCRIPT_FEATURES });

test("a script's tests are found, each name once", () => {
  assert.deepEqual(
    testsIn(
      splat,
      [
        "when I start",
        '  say "when testing"',
        "end",
        "",
        'when testing "it\'s good"',
        "  test if 1 == 1",
        "end",
        "",
        "when testing",
        "  terminal clear", // Another game's word, which isn't known here.
        "end",
        "",
        'when testing "it\'s good"',
        "  test if 2 == 2",
        "end",
      ].join("\r\n"),
    ),
    [{ name: "it's good", line: 5 }, { line: 9 }],
  );
});

test("a script with no test has none", () => {
  for (const text of [
    "",
    "when I start\nend",
    "# when testing\n",
    "before testing\nend",
  ])
    assert.deepEqual(testsIn(splat, text), [], text);
});

test("a report is read, and what isn't one is left alone", () => {
  assert.deepEqual(reportFrom('{"is":"line","kind":"out","text":"Hi"}'), {
    is: "line",
    kind: "out",
    text: "Hi",
  });
  for (const line of ["", "splat: no", "null", "5", '{"is":"news"}'])
    assert.equal(reportFrom(line), undefined, line);
});

test("only what went wrong is said", () => {
  assert.equal(saysOf({ text: "a", went: "passed" }), undefined);
  assert.equal(saysOf({ text: "a", went: "skipped" }), undefined);
  assert.match(saysOf({ text: "@x == 1", went: "failed" })!, /@x == 1/);
  assert.match(saysOf({ text: "@x == 1", went: "unchecked" })!, /@x == 1/);
});

test("an old splat is known by what it says", () => {
  assert.ok(isOldSplat("splat: There is no option called --json. Write"));
  assert.ok(!isOldSplat("splat: There is no file called a.splatscript."));
});

test("lines are put together from pieces", () => {
  const lines: string[] = [];
  const reader = lineReader((line) => lines.push(line));
  ["a", "b\nc", "\n", "d"].forEach(reader.add);
  assert.deepEqual(lines, ["ab", "c"]);
  reader.end();
  assert.deepEqual(lines, ["ab", "c", "d"]);
});
