import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  propertyVariable,
  type ScriptOwner,
} from "../src/index";

import {
  ARENA_VOCABULARY,
  DEEP_GUARD,
  FLAT_GUARD,
} from "./fixtures/arena-vocabulary";

// One vocabulary for a flat game and a 3D one: what a game needs when it
// adds a kind whose scripts say where they are another way.

const arena = createSplatScript(ARENA_VOCABULARY);

/** The notes on a script, as "line severity code". */
function notes(source: string, owner: ScriptOwner): string[] {
  return arena
    .parse(source, { owner })
    .problems.map(
      (problem) => `${problem.line} ${problem.severity} ${problem.code}`,
    );
}

function messages(source: string, owner: ScriptOwner): string[] {
  return arena
    .parse(source, { owner })
    .problems.map((problem) => problem.message);
}

const wordIds = (owner: ScriptOwner) =>
  arena.wordsFor(owner).map((word) => word.id);

test("a place is x, y and z in 3D, and a row and a column when flat", () => {
  const deep = "when I start\n  my x = 4\n  my y = 2\n  my z = -6\nend";
  const flat = "when I start\n  my row = 3\n  my column = 2\nend";
  assert.deepEqual(notes(deep, DEEP_GUARD), []);
  assert.deepEqual(notes(flat, FLAT_GUARD), []);

  // The wrong one gets a message that names the right one.
  assert.deepEqual(messages(deep, FLAT_GUARD), [
    'Only a 3D game has "my x". Use "my row" and "my column".',
    'Only a 3D game has "my y". Use "my row" and "my column".',
    'Only a 3D game has "my z". Use "my row" and "my column".',
  ]);
  assert.deepEqual(notes(flat, DEEP_GUARD), [
    "2 error arena/row-in-3d",
    "3 error arena/row-in-3d",
  ]);
  assert.equal(
    messages(flat, DEEP_GUARD)[0],
    'A 3D game has no "my row". Use "my x", "my y" and "my z".',
  );
});

test("the wrong place is caught in a check and in math too", () => {
  const source = [
    "when I start",
    "  if my y > 5",
    "    @high = my y + 1",
    "  end",
    "end",
  ].join("\n");
  assert.deepEqual(notes(source, DEEP_GUARD), []);
  assert.deepEqual(notes(source, FLAT_GUARD), [
    "2 error arena/xyz-in-flat",
    "3 error arena/xyz-in-flat",
  ]);
});

test("a place reads as the same step whichever it is", () => {
  const step = (source: string, owner: ScriptOwner) =>
    arena.parse(`when I start\n  ${source}\nend`, { owner }).rules[0]?.body[0];
  assert.deepEqual(step("my x = 4", DEEP_GUARD), {
    type: "command",
    word: "set_variable",
    args: {
      variable: propertyVariable({ property: "x", who: "me" }),
      value: 4,
    },
    line: 2,
  });
  assert.deepEqual(step("my row = 4", FLAT_GUARD), {
    type: "command",
    word: "set_variable",
    args: {
      variable: propertyVariable({ property: "row", who: "me" }),
      value: 4,
    },
    line: 2,
  });
});

test("forward and back are ways to go in 3D only", () => {
  const source = [
    "when I start",
    "  pace left 2 paces",
    "  pace forward 3 paces",
    "  pace back 1 pace",
    "end",
  ].join("\n");
  assert.deepEqual(notes(source, DEEP_GUARD), []);
  assert.deepEqual(notes(source, FLAT_GUARD), [
    "3 error word.choice-wrong-owner",
    "4 error word.choice-wrong-owner",
  ]);
  assert.equal(
    messages(source, FLAT_GUARD)[0],
    '"forward" isn\'t for flat games. Here "pace" can be left or right.',
  );
});

test("a word is for the kinds of game it lists, and no others", () => {
  // Both kinds have "pace"; each has one word the other doesn't.
  assert.deepEqual(
    wordIds(FLAT_GUARD).filter((id) => !wordIds(DEEP_GUARD).includes(id)),
    ["climb"],
  );
  assert.deepEqual(
    wordIds(DEEP_GUARD).filter((id) => !wordIds(FLAT_GUARD).includes(id)),
    ["turn_around"],
  );
  assert.ok(wordIds(FLAT_GUARD).includes("pace"));
  assert.ok(wordIds(DEEP_GUARD).includes("pace"));

  assert.deepEqual(
    messages("when I start\n  climb the ladder\nend", DEEP_GUARD),
    ['"climb the ladder" is for flat games, not 3D games.'],
  );
  assert.deepEqual(messages("when I start\n  turn around\nend", FLAT_GUARD), [
    '"turn around" is for 3D games, not flat games.',
  ]);
});

test("Format and the colors know both kinds' places", () => {
  // Places set one after another are one move, so they stay together.
  assert.equal(
    arena.format(
      "when I start\nmy x = 4\nmy y = 2\npace forward 3 paces\nturn around\nend",
      DEEP_GUARD,
    ),
    [
      "when I start",
      "  my x = 4",
      "  my y = 2",
      "",
      "  pace forward 3 paces",
      "",
      "  turn around",
      "end",
    ].join("\n"),
  );
  const roles = arena.roles("@high is my y + 1")[0];
  assert.equal(roles?.["@high is my ".length], "property");
});

test("a script goes to blocks and back unchanged", () => {
  const source = [
    "when I start",
    "  my x = 4",
    "  if my y > 5",
    "    pace back 1 pace",
    "  end",
    "end",
  ].join("\n");
  const blocks = arena.blocks.read(source, DEEP_GUARD);
  assert.deepEqual(
    blocks.blocks.map((block) => block.kind),
    ["rule"],
  );
  assert.equal(arena.blocks.write(blocks), source);
});
