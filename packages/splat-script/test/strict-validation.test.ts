import assert from "node:assert/strict";
import test from "node:test";

import { createSplatScript, strictSyntaxProblems } from "../src/index";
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
