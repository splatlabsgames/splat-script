import assert from "node:assert/strict";
import test from "node:test";

import {
  isTimingKeyword,
  readTimingFunction,
  SCRIPT_TIMING_FUNCTIONS,
  SCRIPT_TIMING_KEYWORDS,
  scriptTimingValue,
  timingText,
  type FunctionArg,
  type ScriptFunctionToken,
  type ScriptTiming,
} from "../src/index";

/** A function as a lexer hands it over: "steps(4, jump-start)". */
function fn(written: string): ScriptFunctionToken {
  const open = written.indexOf("(");
  const args = written
    .slice(open + 1, -1)
    .split(",")
    .map((part) =>
      part
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((piece): FunctionArg =>
          /^-?[\d.]/.test(piece)
            ? {
                type: "number",
                value: Number.parseFloat(piece),
                percent: piece.endsWith("%"),
              }
            : { type: "word", value: piece },
        ),
    );
  return {
    type: "function",
    name: written.slice(0, open),
    args,
    line: 1,
    start: 0,
    end: written.length,
  };
}

function timingOf(written: string): ScriptTiming {
  const read = readTimingFunction(fn(written));
  assert.ok("timing" in read, JSON.stringify(read));
  return read.timing;
}

function errorOf(written: string): string {
  const read = readTimingFunction(fn(written));
  assert.ok("error" in read, JSON.stringify(read));
  return read.error;
}

function close(actual: number, expected: number) {
  assert.ok(
    Math.abs(actual - expected) < 0.001,
    `${actual} is not close to ${expected}`,
  );
}

test("the CSS keywords are timings", () => {
  for (const word of ["linear", "ease", "ease-in", "ease-out", "ease-in-out"])
    assert.equal(isTimingKeyword(word), true, word);
  assert.equal(isTimingKeyword("fast"), false);
  assert.equal(isTimingKeyword("constructor"), false);
  assert.deepEqual(SCRIPT_TIMING_FUNCTIONS, [
    "cubic-bezier",
    "linear",
    "steps",
  ]);
});

test("no timing is a steady, straight line", () => {
  for (const progress of [0, 0.25, 0.5, 1])
    assert.equal(scriptTimingValue(undefined, progress), progress);
  assert.equal(scriptTimingValue(undefined, -1), 0);
  assert.equal(scriptTimingValue(undefined, 2), 1);
});

test("the keywords curve as CSS curves them", () => {
  const { ease } = SCRIPT_TIMING_KEYWORDS;
  close(scriptTimingValue(SCRIPT_TIMING_KEYWORDS["ease-in"], 0.5), 0.3154);
  close(scriptTimingValue(SCRIPT_TIMING_KEYWORDS["ease-out"], 0.5), 0.6846);
  close(scriptTimingValue(SCRIPT_TIMING_KEYWORDS["ease-in-out"], 0.5), 0.5);
  close(scriptTimingValue(ease, 0.5), 0.8024);
  close(scriptTimingValue(SCRIPT_TIMING_KEYWORDS.linear, 0.3), 0.3);
  for (const timing of Object.values(SCRIPT_TIMING_KEYWORDS)) {
    assert.equal(scriptTimingValue(timing, 0), 0);
    assert.equal(scriptTimingValue(timing, 1), 1);
  }
});

test("cubic-bezier takes four numbers, and can overshoot", () => {
  assert.deepEqual(timingOf("cubic-bezier(0.55, 0, 1, 0.45)"), {
    kind: "bezier",
    x1: 0.55,
    y1: 0,
    x2: 1,
    y2: 0.45,
  });
  const overshoot = timingOf("cubic-bezier(0.3, 1.6, 0.6, 1)");
  assert.ok(scriptTimingValue(overshoot, 0.5) > 1);
  assert.match(errorOf("cubic-bezier(0.5, 0, 1)"), /needs 4 numbers/);
  assert.match(errorOf("cubic-bezier(2, 0, 1, 1)"), /from 0 to 1/);
});

test("steps moves in jerks", () => {
  const four = timingOf("steps(4)");
  assert.deepEqual(four, { kind: "steps", count: 4, position: "jump-end" });
  assert.equal(scriptTimingValue(four, 0.1), 0);
  assert.equal(scriptTimingValue(four, 0.3), 0.25);
  assert.equal(scriptTimingValue(four, 0.99), 0.75);
  assert.equal(scriptTimingValue(four, 1), 1);
  assert.equal(scriptTimingValue(timingOf("steps(4, jump-start)"), 0.1), 0.25);
  assert.equal(scriptTimingValue(timingOf("steps(4, start)"), 0.1), 0.25);
  close(scriptTimingValue(timingOf("steps(4, jump-none)"), 0.3), 1 / 3);
  assert.equal(scriptTimingValue(timingOf("steps(4, jump-both)"), 0.3), 0.4);
  assert.match(errorOf("steps(0)"), /whole number of steps/);
  assert.match(errorOf("steps(2.5)"), /whole number of steps/);
  assert.match(errorOf("steps(4, sideways)"), /jump-start, jump-end/);
  assert.match(errorOf("steps(1, jump-none)"), /would never move/);
});

test("linear passes through its points, with the gaps spread evenly", () => {
  assert.deepEqual(timingOf("linear(0, 0.5 20%, 1)"), {
    kind: "linear",
    stops: [
      [0, 0],
      [0.2, 0.5],
      [1, 1],
    ],
  });
  assert.deepEqual(timingOf("linear(0, 0.25, 0.75, 1)"), {
    kind: "linear",
    stops: [
      [0, 0],
      [1 / 3, 0.25],
      [2 / 3, 0.75],
      [1, 1],
    ],
  });
  const bounce = timingOf("linear(0, 1.2 50%, 1)");
  close(scriptTimingValue(bounce, 0.25), 0.6);
  close(scriptTimingValue(bounce, 0.5), 1.2);
  close(scriptTimingValue(bounce, 0.75), 1.1);
  assert.match(errorOf("linear(1)"), /at least 2 numbers/);
  assert.match(errorOf("linear(0, 1 half)"), /only percents/);
});

test("a timing nobody knows says what to try", () => {
  assert.match(errorOf("wobble(3)"), /I don't know a timing called "wobble"/);
});

test("a timing is written back as a script would write it", () => {
  assert.equal(timingText(SCRIPT_TIMING_KEYWORDS["ease-in"]), "ease-in");
  for (const written of [
    "cubic-bezier(0.55, 0, 1, 0.45)",
    "steps(4)",
    "steps(4, jump-start)",
  ])
    assert.equal(timingText(timingOf(written)), written);
  assert.equal(
    timingText(timingOf("linear(0, 0.5 20%, 1)")),
    "linear(0 0%, 0.5 20%, 1 100%)",
  );
});
