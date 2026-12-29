import assert from "node:assert/strict";
import test from "node:test";

import { SPEC_GAME, SPEC_OWNERS } from "./fixtures/spec-game";

import { convertScript } from "../src/migration/index";

test("migration changes comparisons and end labels without touching strings, comments or IDs", () => {
  const result = convertScript(
    'if @score is at least 3 and @lives is not 0\n  say "is under 3" # @score is under 3\nend if',
  );
  assert.equal(result.status, "converted");
  assert.equal(
    result.converted,
    'if @score >= 3 and @lives != 0\n  say "is under 3" # @score is under 3\nend',
  );
  assert.deepEqual(result.strictProblems, []);
  assert.equal(
    convertScript('when {This is over 3} is open\n  log "ok"\nend').converted,
    'when {This is over 3} is open\n  log "ok"\nend',
  );
});

test("migration inserts ends using legacy nesting, including unindented bodies", () => {
  const result = convertScript(
    'when I start\n@count is 0\nif @count is 0\n@count goes up by 1\nwhen "next"\nlog "next"',
  );
  assert.equal(result.status, "converted");
  assert.equal(
    result.converted,
    'when I start\n@count = 0\nif @count == 0\n@count = @count + (1)\nend\nend\nwhen "next"\nlog "next"\nend',
  );
  assert.equal(convertScript(result.converted).converted, result.converted);
});

test("migration preserves game predicates, directions and timed actions", () => {
  assert.equal(
    convertScript('when the game is over\n  log "done"').converted,
    'when the game is over\n  log "done"\nend',
  );
  const source =
    "when I get hit from below\n  repeat until I am below the map\n    move down 1 block\n  end\nend";
  assert.equal(convertScript(source).converted, source);
  assert.equal(
    convertScript("when I start\n  my opacity is 0 over 2 seconds").converted,
    "when I start\n  my opacity = 0 over 2 seconds\nend",
  );
  assert.equal(
    convertScript('if {Door} is open\n  say "ready"\nend').status,
    "current",
  );
});

test("migration converts quoted comparisons and logged checks", () => {
  assert.equal(
    convertScript('log if @name is "is over 3" # keep is nothing\nend')
      .converted,
    'log if @name == "is over 3" # keep is nothing\nend',
  );
});

test("migration preserves every list value and uses commas for named bindings", () => {
  const source =
    'my @hellos is "Hello", "Howdy" and "Good day"\nwhen I start\n  trigger "alarm" with @jumps is 3, @words is "is not"';
  const result = convertScript(source);
  assert.equal(
    result.converted,
    'my @hellos = "Hello", "Howdy", "Good day"\nwhen I start\n  trigger "alarm" with @jumps = 3, @words = "is not"\nend',
  );
  assert.equal(result.status, "converted");
});

test("migration flags originally broken repeat bodies rather than making them run", () => {
  const result = convertScript("when I start\n  repeat 2 times\n    jump");
  assert.notEqual(result.status, "converted");
  assert.ok(
    result.notes.some((note) =>
      note.message.includes("missing its required end"),
    ),
  );
});

test("migration removes header then while preserving trailing comments", () => {
  const result = convertScript(
    "if @score is greater than 5 then # keep this note\nend if",
  );
  assert.equal(result.converted, "if @score > 5 # keep this note\nend");
  assert.equal(result.status, "converted");
});

test("migration preserves signed comparisons and comments after labeled ends", () => {
  const result = convertScript(
    "if @height is -2\n  @height is 0\nend if # keep this comment",
  );
  assert.equal(
    result.converted,
    "if @height == -2\n  @height = 0\nend # keep this comment",
  );
});

test("contextual migration verifies calls and function-result comparisons", () => {
  const source =
    'learn to twice with @n\n  give back @n * 2\nend\nwhen I start\n  @x is twice 3\n  if @x is twice 4\n    say "same"\n  end';
  const result = convertScript(source, {
    vocabulary: SPEC_GAME,
    reading: { owner: SPEC_OWNERS.person },
  });
  assert.equal(result.status, "converted", JSON.stringify(result.notes));
  assert.equal(result.verified, true);
  assert.match(result.converted, /@x = twice with 3/);
  assert.match(result.converted, /if @x == twice with 4/);
  assert.equal(
    convertScript(result.converted, {
      vocabulary: SPEC_GAME,
      reading: { owner: SPEC_OWNERS.person },
    }).status,
    "current",
  );
});

test("conversion never reports unvalidated source as verified", () => {
  assert.equal(convertScript("when I start\n  @count is 1").verified, false);
  const result = convertScript("when I start\n  mystery 3", {
    vocabulary: SPEC_GAME,
    reading: { owner: SPEC_OWNERS.person },
  });
  assert.equal(result.verified, false);
  assert.notEqual(result.status, "converted");
});

test("migration preserves ID-scoped assignments and distance comparisons", () => {
  const source =
    "when I start\n  {Baker}'s @loaves is 3\n  {Baker}'s @loaves goes up by 2\n  if my distance to {Hero} is within 5\n    wave";
  const result = convertScript(source, {
    vocabulary: SPEC_GAME,
    reading: { owner: SPEC_OWNERS.person },
  });
  assert.equal(result.status, "converted", JSON.stringify(result.notes));
  assert.equal(result.verified, true);
  assert.match(
    result.converted,
    /\{Baker\}'s @loaves = \{Baker\}'s @loaves \+ \(2\)/,
  );
  assert.match(result.converted, /my distance to \{Hero\} <= 5/);
});

test("migration adds with to unresolved tells using the pinned call interpretation", () => {
  const result = convertScript("when I start\n  {Baker} greet 3", {
    vocabulary: SPEC_GAME,
    reading: { owner: SPEC_OWNERS.person },
  });
  assert.equal(result.verified, true, JSON.stringify(result.notes));
  assert.match(result.converted, /\{Baker\} greet with 3/);
});

test("migration preserves symbolic comparisons without a complete context", () => {
  for (const operator of ["==", "!=", "<", "<=", ">", ">="]) {
    const source = `when I start\n  @count is 1\n  if @count ${operator} 3\n    mystery with 7\n  end\nend`;
    for (const context of [
      undefined,
      {
        vocabulary: SPEC_GAME,
        reading: { owner: SPEC_OWNERS.person },
      },
    ]) {
      const result = convertScript(source, context);
      assert.ok(
        result.converted.includes(`if @count ${operator} 3`),
        result.converted,
      );
      assert.equal(result.verified, false);
    }
  }
});

test("grouped calls and unnamed test labels retain their meaning", () => {
  const source =
    "learn to double with @n\n  give back @n * 2\nend\nwhen I start\n  repeat until (double with @n) is over 4\n    @n goes up by 1\n  end\n  test if @n is 3";
  const result = convertScript(source, {
    vocabulary: SPEC_GAME,
    reading: { owner: SPEC_OWNERS.person },
  });
  assert.equal(result.verified, true, JSON.stringify(result));
  assert.match(result.converted, /\(double with @n\) > 4/);
  assert.match(result.converted, /test "@n is 3" if @n == 3/);
});

test("migration keeps give back nothing, which used to be read as empty words", () => {
  const source =
    "learn to find\n  give back nothing\nend\nwhen I start\n  @x is find\nend";
  const result = convertScript(source, {
    vocabulary: SPEC_GAME,
    reading: { owner: SPEC_OWNERS.person },
  });
  assert.equal(result.converted, source.replace("@x is", "@x ="));
  assert.equal(result.status, "converted");
});
