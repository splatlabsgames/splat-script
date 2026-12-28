import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  parseScript,
  strictSyntaxProblems,
} from "../src/index";
import { ROBOT_VOCABULARY, DEPOT_ROLLER } from "./fixtures/robot-vocabulary";

test("strict validation rejects retired assignments, comparisons and labeled ends", () => {
  const problems = strictSyntaxProblems(
    "my @count is 0\nif @count is at least 1 then\nend if",
  );
  assert.deepEqual(
    problems.map((problem) => problem.code),
    [
      "strict.assignment.is",
      "strict.header.then",
      "strict.condition.operator",
      "strict.end.label",
    ],
  );
});

test("parseStrict accepts canonical source and refuses legacy source before reading it", () => {
  const robots = createSplatScript(ROBOT_VOCABULARY);
  const current = robots.parseStrict(
    "when I power on\n  @count = 1\n  if @count == 1\n    beep\n  end\nend",
    { owner: DEPOT_ROLLER },
  );
  assert.equal(
    current.problems.filter((problem) => problem.severity === "error").length,
    0,
  );
  const legacy = robots.parseStrict("@count is 1", { owner: DEPOT_ROLLER });
  assert.equal(legacy.problems[0]?.code, "strict.assignment.is");
});

test("all normal parser entry points reject retired syntax and incomplete blocks", () => {
  const robots = createSplatScript(ROBOT_VOCABULARY);
  const read = { owner: DEPOT_ROLLER };
  for (const source of [
    "when I power on\n  @count is 1\nend",
    "when I power on\n  if @count is at least 1\n    beep\n  end\nend",
    "when I power on\n  beep",
  ]) {
    const normal = robots.parse(source, read);
    assert.ok(normal.problems.some((problem) => problem.severity === "error"));
    assert.deepEqual(normal.rules, []);
    assert.deepEqual(normal, robots.parseStrict(source, read));
    assert.deepEqual(normal, parseScript(robots, source, DEPOT_ROLLER));
  }
  const canonical = "when I power on\n  @count = 1\nend";
  assert.deepEqual(robots.parse(canonical, read).problems, []);
});

test("literal event words are distinct from comparison operators", () => {
  const robots = createSplatScript({
    ...ROBOT_VOCABULARY,
    words: [
      ...ROBOT_VOCABULARY.words,
      {
        id: "shift_over",
        kind: "event",
        patterns: ["when the shift is over"],
        example: "when the shift is over",
        help: "At the end of a shift.",
      },
    ],
  });
  const current = robots.parse("when the shift is over\n  beep\nend", {
    owner: DEPOT_ROLLER,
  });
  assert.deepEqual(current.problems, []);
  assert.equal(current.rules[0]?.event.word, "shift_over");
  const symbol = robots.parse("when the shift >\n  beep\nend", {
    owner: DEPOT_ROLLER,
  });
  assert.ok(symbol.problems.some((problem) => problem.severity === "error"));
  assert.ok(!symbol.rules.some((rule) => rule.event.word === "shift_over"));
  assert.ok(
    strictSyntaxProblems("when @count is over 2\nend").some(
      (problem) => problem.code === "strict.condition.operator",
    ),
  );
});
