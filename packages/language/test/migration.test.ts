import assert from "node:assert/strict";
import test from "node:test";

import { SPEC_GAME, SPEC_OWNERS } from "./fixtures/spec-game";

import { defineVocabulary } from "../src/index";
import {
  convertScript,
  type MigrationContext,
  prepareMigrationContext,
} from "../src/migration/index";

/** Converts a script of generation 1, through both steps. */
const convertFirst = (source: string, context: MigrationContext = {}) =>
  convertScript(source, { ...context, from: 1 });

test("migration changes comparisons and end labels without touching strings, comments or IDs", () => {
  const result = convertFirst(
    'if @score is at least 3 and @lives is not 0\n  say "is under 3" # @score is under 3\nend if',
  );
  assert.equal(result.status, "converted");
  assert.equal(
    result.converted,
    'if @score >= 3 and @lives != 0\n  say "is under 3" # @score is under 3\nend',
  );
  assert.deepEqual(result.strictProblems, []);
  assert.equal(
    convertFirst('when {This is over 3} is open\n  log "ok"\nend').converted,
    'when {This is over 3} is open\n  log "ok"\nend',
  );
});

test("migration inserts ends using legacy nesting, including unindented bodies", () => {
  const result = convertFirst(
    'when I start\n@count is 0\nif @count is 0\n@count goes up by 1\nwhen "next"\nlog "next"',
  );
  assert.equal(result.status, "converted");
  assert.equal(
    result.converted,
    'when I start\n@count = 0\nif @count == 0\n@count = @count + (1)\nend\nend\nwhen "next"\nlog "next"\nend',
  );
  assert.equal(convertFirst(result.converted).converted, result.converted);
});

test("migration preserves game predicates, directions and timed actions", () => {
  assert.equal(
    convertFirst('when the game is over\n  log "done"').converted,
    'when the game is over\n  log "done"\nend',
  );
  const source =
    "when I get hit from below\n  repeat until I am below the map\n    move down 1 block\n  end\nend";
  assert.equal(convertFirst(source).converted, source);
  assert.equal(
    convertFirst("when I start\n  my opacity is 0 over 2 seconds").converted,
    "when I start\n  my opacity = 0 over 2 seconds\nend",
  );
  assert.equal(
    convertFirst('if {Door} is open\n  say "ready"\nend').status,
    "current",
  );
});

test("migration converts quoted comparisons and logged checks", () => {
  assert.equal(
    convertFirst('log if @name is "is over 3" # keep is nothing\nend')
      .converted,
    'log if @name == "is over 3" # keep is nothing\nend',
  );
});

test("migration preserves every list value and uses commas for named bindings", () => {
  const source =
    'my @hellos is "Hello", "Howdy" and "Good day"\nwhen I start\n  trigger "alarm" with @jumps is 3, @words is "is not"';
  const result = convertFirst(source);
  assert.equal(
    result.converted,
    'my @hellos = "Hello", "Howdy", "Good day"\nwhen I start\n  broadcast "alarm" with @jumps = 3, @words = "is not"\nend',
  );
  assert.equal(result.status, "converted");
});

test("migration flags originally broken repeat bodies rather than making them run", () => {
  const result = convertFirst("when I start\n  repeat 2 times\n    jump");
  assert.notEqual(result.status, "converted");
  assert.ok(
    result.notes.some((note) =>
      note.message.includes("missing its required end"),
    ),
  );
});

test("migration removes header then while preserving trailing comments", () => {
  const result = convertFirst(
    "if @score is greater than 5 then # keep this note\nend if",
  );
  assert.equal(result.converted, "if @score > 5 # keep this note\nend");
  assert.equal(result.status, "converted");
});

test("migration preserves signed comparisons and comments after labeled ends", () => {
  const result = convertFirst(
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
  const result = convertFirst(source, {
    vocabulary: SPEC_GAME,
    reading: { owner: SPEC_OWNERS.person },
  });
  assert.equal(result.status, "converted", JSON.stringify(result.notes));
  assert.equal(result.verified, true);
  assert.match(result.converted, /@x = twice with 3/);
  assert.match(result.converted, /if @x == twice with 4/);
  assert.equal(
    convertFirst(result.converted, {
      vocabulary: SPEC_GAME,
      reading: { owner: SPEC_OWNERS.person },
    }).status,
    "current",
  );
});

test("conversion never reports unvalidated source as verified", () => {
  assert.equal(convertFirst("when I start\n  @count is 1").verified, false);
  const result = convertFirst("when I start\n  mystery 3", {
    vocabulary: SPEC_GAME,
    reading: { owner: SPEC_OWNERS.person },
  });
  assert.equal(result.verified, false);
  assert.notEqual(result.status, "converted");
});

test("migration preserves ID-scoped assignments and distance comparisons", () => {
  const source =
    "when I start\n  {Baker}'s @loaves is 3\n  {Baker}'s @loaves goes up by 2\n  if my distance to {Hero} is within 5\n    wave";
  const result = convertFirst(source, {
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
  const result = convertFirst("when I start\n  {Baker} greet 3", {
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
      const result = convertFirst(source, context);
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
  const result = convertFirst(source, {
    vocabulary: SPEC_GAME,
    reading: { owner: SPEC_OWNERS.person },
  });
  assert.equal(result.verified, true, JSON.stringify(result));
  assert.match(result.converted, /\(double with @n\) > 4/);
  assert.match(result.converted, /test "@n is 3" if @n == 3/);
});

test("migration keeps give back nothing, which used to be read as empty words", () => {
  const source =
    "learn to look\n  give back nothing\nend\nwhen I start\n  @x is look\nend";
  const result = convertFirst(source, {
    vocabulary: SPEC_GAME,
    reading: { owner: SPEC_OWNERS.person },
  });
  assert.equal(result.converted, source.replace("@x is", "@x ="));
  assert.equal(result.status, "converted");
});

// From generation 2 to 3: "trigger" and what it brought are now messages.

const lines = (...text: string[]) => text.join("\n");
const village: MigrationContext = {
  vocabulary: SPEC_GAME,
  reading: { owner: SPEC_OWNERS.person },
};

test("the old words are changed where the old reader read them", () => {
  const result = convertScript(
    lines(
      'when "alarm"',
      '  log trigger "echo" with @a = trigger @floor and go   # trigger @x',
      "  @who = {trigger id}",
      '  if trigger id == "Baker" and {trigger id} == {Baker}',
      "    stop triggering",
      "  end",
      "  @b = trigger 1st value + 2",
      "  trigger my family",
      "end",
      "",
      "when I start",
      '  trigger "alarm" with 1, 2',
      "end",
      "",
      "when testing",
      "  @m = spy on when I start",
      "  log trigger @m",
      "  trigger @m with 3",
      "end",
    ),
    village,
  );
  assert.equal(
    result.converted,
    lines(
      'when "alarm"',
      '  log broadcast "echo" with @a = message @floor and go   # trigger @x',
      "  @who = {sender}",
      '  if sender id == "Baker" and {sender} == {Baker}',
      "    stop the message",
      "  end",
      "  @b = message 1st value + 2",
      "  parent",
      "end",
      "",
      "when I start",
      '  broadcast "alarm" with 1, 2',
      "end",
      "",
      "when testing",
      "  @m = spy on when I start",
      "  log do @m",
      "  do @m with 3",
      "end",
    ),
  );
  assert.deepEqual(
    [result.status, result.verified, result.strictProblems],
    ["converted", true, []],
  );
  assert.deepEqual(
    result.edits.map(({ line, old, replacement, reason }) =>
      [line, old, replacement, reason].join("|"),
    ),
    [
      "2|trigger|broadcast|message-words",
      "2|trigger|message|message-words",
      "3|{trigger id}|{sender}|message-words",
      "4|trigger|sender|message-words",
      "4|{trigger id}|{sender}|message-words",
      "5|triggering|the message|message-words",
      "7|trigger|message|message-words",
      "8|trigger my family|parent|message-words",
      "12|trigger|broadcast|message-words",
      "17|trigger|do|message-words",
      "18|trigger|do|message-words",
    ],
  );
  // What it wrote is of this generation, and is left alone.
  const again = convertScript(result.converted, village);
  assert.deepEqual(
    [again.status, again.verified, again.converted, again.edits],
    ["current", true, result.converted, []],
  );
});

test("the old words in quotes are changed, and the new ones kept as words", () => {
  const result = convertScript(
    lines(
      'when "alarm"',
      '  say "trigger name: trigger @floor, trigger 2nd value"',
      // The ID is read in code and before a @variable, and nowhere else.
      '  say "({trigger id} @hp) {trigger id}\'s @hp {trigger id}"',
      '  say "Secret message @code"',
      '  say """',
      "    From trigger name,",
      "    a sender name",
      '    """',
      "end",
    ),
    village,
  );
  assert.equal(
    result.converted,
    lines(
      'when "alarm"',
      '  say "sender name: message @floor, message 2nd value"',
      '  say "({sender} @hp) {sender}\'s @hp {trigger id}"',
      '  say "Secret \\message @code"',
      '  say """',
      "    From sender name,",
      "    a \\sender name",
      '    """',
      "end",
    ),
  );
  assert.deepEqual([result.status, result.verified], ["converted", true]);
  // Each change in quotes is said, for a person to read.
  assert.deepEqual(
    result.notes.map(({ line, severity, message }) =>
      [line, severity, message].join("|"),
    ),
    [
      '2|info|"trigger name" in quotes is now "sender name".',
      '2|info|"trigger @floor" in quotes is now "message @floor".',
      '2|info|"trigger 2nd value" in quotes is now "message 2nd value".',
      '3|info|"{trigger id}" in quotes is now "{sender}".',
      '3|info|"{trigger id}" in quotes is now "{sender}".',
      '4|info|"message @code" in quotes now reads a message, so a backslash keeps it as words.',
      '6|info|"trigger name" in quotes is now "sender name".',
      '7|info|"sender name" in quotes now reads a message, so a backslash keeps it as words.',
    ],
  );
});

/** A village whose doors share a script: the game says which one was knocked on. */
const DOORS = defineVocabulary({
  ...SPEC_GAME,
  words: [
    ...SPEC_GAME.words,
    {
      id: "when_knocked",
      kind: "event",
      patterns: ["when the {Hero} knocks on me"],
      example: "when the {Hero} knocks on me",
      help: "When the hero knocks on one of us.",
      target: true,
    },
  ],
});

test("the old ID is the thing a rule happened at, in a rule the game starts at one", () => {
  const result = convertScript(
    lines(
      "when the {Hero} knocks on me",
      "  open the {trigger id}",
      '  say "({trigger id} @knocks) knocks"',
      "end",
      "",
      'when "alarm"',
      "  open the {trigger id}",
      "end",
    ),
    { vocabulary: DOORS, reading: { owner: SPEC_OWNERS.person } },
  );
  assert.equal(
    result.converted,
    lines(
      "when the {Hero} knocks on me",
      "  open the {message target}",
      '  say "({message target} @knocks) knocks"',
      "end",
      "",
      'when "alarm"',
      "  open the {sender}",
      "end",
    ),
  );
  assert.deepEqual([result.status, result.verified], ["converted", true]);
});

test("a script and its family's are converted together", () => {
  const prepared = prepareMigrationContext(village, {
    family: {
      name: "Guards",
      source: lines(
        'when "alarm"',
        '  say "trigger name"',
        "end",
        "learn to cheer",
        "  wave",
        "end",
      ),
    },
  });
  assert.equal(prepared.ready, true);
  assert.deepEqual(
    prepared.results.map(({ kind, result }) => [kind, result.status]),
    [["family", "converted"]],
  );
  const result = convertScript(
    lines('when "alarm"', "  trigger my family", "  cheer", "end"),
    prepared.context,
  );
  assert.equal(
    result.converted,
    lines('when "alarm"', "  parent", "  cheer", "end"),
  );
  assert.deepEqual([result.status, result.verified], ["converted", true]);
});

test("a function with a name the new words took needs a person", () => {
  const result = convertScript(
    lines(
      "learn to parent the goblins",
      "  wave",
      "end",
      "when I start",
      '  trigger "alarm"',
      "  parent the goblins",
      "end",
    ),
    village,
  );
  assert.deepEqual([result.status, result.verified], ["needs-review", false]);
  assert.deepEqual(
    result.notes.map(({ line, severity, message }) => [
      line,
      severity,
      message,
    ]),
    [
      [
        1,
        "warning",
        "A function's name can't start with \"parent\" now. Give it another name, here and where it is called.",
      ],
    ],
  );
});

test("a script that isn't one of either generation is invalid", () => {
  const result = convertScript(
    lines("when I start", "  frobnicate", "end"),
    village,
  );
  assert.deepEqual(
    [result.status, result.verified, result.converted],
    ["invalid", false, lines("when I start", "  frobnicate", "end")],
  );
});

test("a script of generation 1 goes through both steps", () => {
  const result = convertFirst(
    lines(
      "my @n is 0",
      'when "alarm"',
      "  @n goes up by 2",
      "  if @n is at least 3",
      '    trigger "full" with @n',
      '    say "trigger name sent trigger @count"',
    ),
    village,
  );
  assert.equal(
    result.converted,
    lines(
      "my @n = 0",
      'when "alarm"',
      "  @n = @n + (2)",
      "  if @n >= 3",
      '    broadcast "full" with @n',
      '    say "sender name sent message @count"',
      "  end",
      "end",
    ),
  );
  assert.deepEqual([result.status, result.verified], ["converted", true]);
  assert.deepEqual(
    result.edits.map(({ step, reason }) => `${step} ${reason}`),
    [
      "1 equality-operator",
      "1 assignment-expression",
      "1 comparison-operator",
      "1 explicit-end",
      "1 explicit-end",
      "2 message-words",
      "2 message-words",
      "2 message-words",
    ],
  );
});

test("a game says what its own words were, and gives its old vocabulary", () => {
  const loud = (id: string, word: string) => ({
    id,
    example: `if ${word} is loud`,
    help: "Whether it was shouted.",
    patterns: [`${word} is loud`],
  });
  const was = defineVocabulary({
    ...SPEC_GAME,
    checks: [...(SPEC_GAME.checks ?? []), loud("trigger_loud", "trigger")],
  });
  const now = defineVocabulary({
    ...SPEC_GAME,
    checks: [...(SPEC_GAME.checks ?? []), loud("message_loud", "message")],
    was: {
      phrases: [{ was: "trigger is loud", now: "message is loud" }],
      ids: { trigger_loud: "message_loud" },
    },
  });
  const source = lines(
    'when "alarm"',
    "  if trigger  is loud",
    '    say "trigger is loud"',
    "  end",
    "end",
  );
  const result = convertScript(source, {
    vocabulary: now,
    previous: was,
    reading: { owner: SPEC_OWNERS.person },
  });
  assert.equal(
    result.converted,
    lines(
      'when "alarm"',
      "  if message is loud",
      '    say "trigger is loud"',
      "  end",
      "end",
    ),
  );
  assert.deepEqual([result.status, result.verified], ["converted", true]);
});
