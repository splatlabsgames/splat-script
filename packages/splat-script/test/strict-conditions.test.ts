import assert from "node:assert/strict";
import test from "node:test";

import { lexStrictScript, parseStrictCondition } from "../src/index";

function condition(source: string) {
  const lexed = lexStrictScript(source);
  assert.deepEqual(lexed.problems, []);
  return parseStrictCondition(lexed.tokens).condition;
}

test("strict conditions use symbol comparisons and Boolean precedence", () => {
  assert.deepEqual(condition("@score >= 3 and @lives != 0 or @debug == yes"), {
    kind: "or",
    left: {
      kind: "and",
      left: {
        kind: "comparison",
        left: { kind: "variable", name: "score" },
        operator: ">=",
        right: { kind: "number", value: 3, percent: false },
      },
      right: {
        kind: "comparison",
        left: { kind: "variable", name: "lives" },
        operator: "!=",
        right: { kind: "number", value: 0, percent: false },
      },
    },
    right: {
      kind: "comparison",
      left: { kind: "variable", name: "debug" },
      operator: "==",
      right: { kind: "word", value: "yes" },
    },
  });
});

test("strict conditions honor parentheses and arithmetic operands", () => {
  assert.deepEqual(condition("@a + 1 * 2 >= @b - 3"), {
    kind: "comparison",
    left: {
      kind: "math",
      operator: "+",
      left: { kind: "variable", name: "a" },
      right: {
        kind: "math",
        operator: "*",
        left: { kind: "number", value: 1, percent: false },
        right: { kind: "number", value: 2, percent: false },
      },
    },
    operator: ">=",
    right: {
      kind: "math",
      operator: "-",
      left: { kind: "variable", name: "b" },
      right: { kind: "number", value: 3, percent: false },
    },
  });
});

test("strict conditions reject English comparison aliases and assignment", () => {
  const result = parseStrictCondition(
    lexStrictScript("@score is more than 3").tokens,
  );
  assert.equal(result.condition, undefined);
  assert.equal(
    result.problems[0]?.code,
    "strict.condition.expected-comparison",
  );

  const assignment = parseStrictCondition(lexStrictScript("@score = 3").tokens);
  assert.equal(assignment.condition, undefined);
  assert.equal(
    assignment.problems[0]?.code,
    "strict.condition.expected-comparison",
  );
});
