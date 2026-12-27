import assert from "node:assert/strict";
import test from "node:test";

import { convertScript } from "../src/index";

test("migration converts comparisons and labeled block endings without touching comments or strings", () => {
  const result = convertScript(
    'if @score is at least 3 and @lives is not 0\n  say "is under 3" # @score is under 3\nend if',
  );
  assert.equal(result.status, "converted");
  assert.equal(
    result.converted,
    'if @score >= 3 and @lives != 0\n  say "is under 3" # @score is under 3\nend',
  );
  assert.equal(result.edits.length, 3);
  assert.deepEqual(result.strictProblems, []);
});

test("migration converts simple variable assignments to =", () => {
  const result = convertScript(
    "@count is 0\nif @count is 0\n  @count is @count + 1",
  );
  assert.equal(result.status, "converted");
  assert.equal(
    result.converted,
    "@count = 0\nif @count == 0\n  @count = @count + 1",
  );
});

test("migration marks ambiguous predicates for review instead of guessing", () => {
  const result = convertScript('if {Door} is open\n  say "ready"');
  assert.equal(result.status, "needs-review");
  assert.equal(result.converted, result.source);
  assert.equal(result.notes[0]?.severity, "warning");
});

test("migration converts property bindings and expanded comparison aliases", () => {
  const result = convertScript(
    "my speed is normal\nif @distance is greater than 3\n  my effect is fire",
  );
  assert.equal(result.status, "converted");
  assert.equal(
    result.converted,
    "my speed = normal\nif @distance > 3\n  my effect = fire",
  );
});
