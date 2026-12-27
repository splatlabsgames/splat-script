import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  groupLines,
  phraseTokens,
  readScriptCondition,
  scriptChecksFor,
  scriptVariableId,
  vocabularyData,
  vocabularyProblems,
  type ScriptOwner,
  type ScriptProblem,
  type SplatScript,
} from "../src/index";

import {
  DEPOT_LIFTER,
  DEPOT_ROLLER,
  FIXED_LIFTER,
  ROBOT_VOCABULARY,
  YARD_ROLLER,
} from "./fixtures/robot-vocabulary";

const robots = createSplatScript(ROBOT_VOCABULARY);

/** What the check after "if" reads as, and what was said about it. */
function check(
  text: string,
  owner: ScriptOwner = DEPOT_ROLLER,
  splat: SplatScript = robots,
) {
  const lexed = splat.lex(`if ${text}`);
  const [line] = groupLines(splat, lexed.tokens, lexed.lines);
  const problems: ScriptProblem[] = [];
  const condition = readScriptCondition(
    splat,
    phraseTokens(splat, line.tokens.slice(1)),
    { ...line.text, number: 1 },
    owner,
    problems,
  );
  return { condition, problems };
}

/** The one check a line asks, when nothing is wrong with it. */
function atom(text: string, owner: ScriptOwner = DEPOT_ROLLER) {
  const { condition, problems } = check(text, owner);
  assert.deepEqual(problems, [], text);
  assert.equal(condition?.atoms.length, 1, text);
  return condition?.atoms[0];
}

/** The code of the one thing wrong with a check. */
function code(text: string, owner: ScriptOwner = DEPOT_ROLLER) {
  const { condition, problems } = check(text, owner);
  assert.equal(condition, null, text);
  assert.equal(problems.length, 1, text);
  assert.equal(problems[0].severity, "error");
  return problems[0].code;
}

test("a @variable is checked against a value", () => {
  assert.deepEqual(atom("@count is at least 3"), {
    kind: "variable",
    name: "count",
    op: "ge",
    value: 3,
  });
  assert.deepEqual(atom('@name is "Rusty"'), {
    kind: "variable",
    name: "name",
    op: "eq",
    value: "Rusty",
  });
  assert.deepEqual(atom("@a is not @b"), {
    kind: "variable",
    name: "a",
    op: "eq",
    value: { variable: "b" },
    not: true,
  });
  // A @variable alone asks whether it holds yes.
  assert.deepEqual(atom("@ready"), {
    kind: "variable",
    name: "ready",
    op: "eq",
    value: true,
  });
  assert.deepEqual(atom("not @ready"), {
    kind: "variable",
    name: "ready",
    op: "eq",
    value: true,
    not: true,
  });
  assert.deepEqual(atom("@key is nothing"), {
    kind: "nothing",
    left: { variable: "key" },
  });
});

test("every way of comparing reads", () => {
  const ops = {
    under: "lt",
    below: "lt",
    "less than": "lt",
    over: "gt",
    above: "gt",
    "more than": "gt",
    "at least": "ge",
    "at most": "le",
  };
  for (const [words, op] of Object.entries(ops))
    assert.equal(
      (atom(`@count is ${words} 3`) as { op: string }).op,
      op,
      words,
    );
});

test("math and things are checked as values", () => {
  const sum = atom("@a + 1 equals @b * 2");
  assert.equal(sum?.kind, "value");
  assert.deepEqual(atom("@helper is {Rusty}"), {
    kind: "value",
    left: { variable: "helper" },
    op: "eq",
    value: { id: "Rusty" },
  });
});

test("a list is checked for what it holds", () => {
  assert.deepEqual(atom('"Feb" is in @months'), {
    kind: "value_in",
    left: "Feb",
    list: { variable: "months" },
  });
  assert.deepEqual(atom("3 is not in @numbers"), {
    kind: "value_in",
    left: 3,
    list: { variable: "numbers" },
    not: true,
  });
  assert.deepEqual(atom("@months is empty"), {
    kind: "empty",
    left: { variable: "months" },
  });
  assert.deepEqual(atom("{Rusty} is in {Rollers}"), {
    kind: "in_family",
    id: "Rusty",
    family: "Rollers",
  });
  assert.deepEqual(atom("{Rusty} is not in @found"), {
    kind: "in_list",
    id: "Rusty",
    list: "found",
    not: true,
  });
});

test("a chance is a part of 1", () => {
  assert.deepEqual(atom("a 1 in 4 chance"), { kind: "chance", chance: 0.25 });
  assert.deepEqual(atom("a 30% chance"), { kind: "chance", chance: 0.3 });
  assert.deepEqual(atom("a 30 percent chance"), {
    kind: "chance",
    chance: 0.3,
  });
  assert.equal(code("a big chance"), "check.chance");
});

test("checks join with and or or, not both", () => {
  const both = check("@count is 3 and a 1 in 2 chance");
  assert.deepEqual(both.problems, []);
  assert.equal(both.condition?.join, "and");
  assert.equal(both.condition?.atoms.length, 2);
  assert.equal(check("@a is 1 or @b is 2").condition?.join, "or");
  assert.equal(code("@a is 1 and @b is 2 or @c is 3"), "check.and-or");
  assert.equal(code("@a is 1 and"), "check.missing-part");
  assert.equal(code(""), "check.empty");
});

test("a property is a value a check reads", () => {
  assert.deepEqual(
    (atom("my battery is under 20") as { op: string; value: unknown }).op,
    "lt",
  );
  // A unit the game names can follow the number; a percent only where
  // the property takes one.
  assert.equal(
    (atom("my battery is over 50%") as { value: unknown }).value,
    50,
  );
  assert.equal(
    (atom("my gap to the {Dock} is under 5 metres") as { value: unknown })
      .value,
    5,
  );
  assert.equal(code("my shelf is over 50%"), "check.against-number");
  // "within" is "at most", for a property measured to a second thing.
  assert.equal(
    (atom("my gap to the {Dock} is within 5 metres") as { op: string }).op,
    "le",
  );
  assert.equal(code("my battery is within 5"), "check.within-not-distance");
});

test("a message about a property's check suggests the property's example", () => {
  const { problems } = check("my battery is");
  assert.equal(problems[0].code, "check.against-number");
  assert.match(problems[0].message, /like "my battery is under 20"/);
  assert.match(check("my shelf is").problems[0].message, /is over 1"/);
  assert.match(
    check("my gap to the {Dock} is").problems[0].message,
    /is under 5"/,
  );
});

test("a property that holds a word's choices is checked with them", () => {
  assert.deepEqual(atom("my lamp is green"), {
    kind: "value",
    left: (atom("my lamp is red") as { left: unknown }).left,
    op: "eq",
    value: "green",
  });
  // The choices are the owner's: amber lamps are the yard's.
  assert.equal(
    (atom("my lamp is amber", YARD_ROLLER) as { value: unknown }).value,
    "amber",
  );
  const wrong = check("my lamp is amber");
  assert.equal(wrong.problems[0].code, "robots/check-lamp");
  assert.equal(
    wrong.problems[0].message,
    'My lamp can be red or green. "my lamp" is one of them.',
  );
  assert.equal(code("my gear is turbo"), "check.choices");
  assert.equal(code("my gear is over low"), "check.words-need-is");
  // For an owner whose gear is a number, it is checked as one.
  assert.deepEqual(
    (atom("my gear is over 2", DEPOT_LIFTER) as { op: string }).op,
    "gt",
  );
});

test("what a trigger brings is checked against its choices", () => {
  assert.equal(
    (atom("trigger parcel size is big") as { value: unknown }).value,
    "big",
  );
  assert.equal(code("trigger parcel size is huge"), "check.choices");
});

test("a game's check is read from its patterns", () => {
  assert.deepEqual(atom("I am docked"), { kind: "docked" });
  assert.deepEqual(atom("I am at the {Dock}"), { kind: "docked" });
  // "not" in front, "not" after "am", and the opposite's own words.
  assert.deepEqual(atom("not I am docked"), { kind: "docked", not: true });
  assert.deepEqual(atom("I am not docked"), { kind: "docked", not: true });
  assert.deepEqual(atom("I am undocked"), { kind: "docked", not: true });
  assert.deepEqual(atom("I am rolling free"), { kind: "docked", not: true });
  assert.deepEqual(atom("I am not undocked"), { kind: "docked" });
  assert.deepEqual(atom("not I am undocked"), { kind: "docked" });
});

test("a pattern's {id} is the thing asked about, with what the check gives", () => {
  assert.deepEqual(atom("the {Shelf 3} is full"), {
    kind: "shelf_is",
    level: "full",
    id: "Shelf 3",
  });
  assert.deepEqual(atom("{Shelf 3} is empty"), {
    kind: "shelf_is",
    level: "full",
    id: "Shelf 3",
    not: true,
  });
  assert.deepEqual(atom("the {Dock} is busy"), { kind: "dock_busy" });
});

test("a game's check is for its owners", () => {
  assert.equal(code("I am docked", DEPOT_LIFTER), "check.wrong-owner");
  const { problems } = check("I am docked", DEPOT_LIFTER);
  assert.equal(problems[0].message, '"if I am docked" is for rollers.');
  // The check's own message, by its code.
  const dock = check("the {Dock} is busy", YARD_ROLLER);
  assert.equal(dock.problems[0].code, "robots/check-dock-site");
  assert.equal(
    dock.problems[0].message,
    'Only the Depot has a dock: "if the {Dock} is busy".',
  );
});

test("the checks an owner is offered leave out others' and hidden ones", () => {
  const ids = (owner: ScriptOwner) =>
    scriptChecksFor(robots, owner).map((each) => each.id);
  assert.deepEqual(ids(DEPOT_ROLLER), [
    "battery",
    "docked",
    "shelf_is",
    "dock_busy",
  ]);
  assert.deepEqual(ids(YARD_ROLLER), ["battery", "docked", "shelf_is"]);
  assert.deepEqual(ids(FIXED_LIFTER), ["battery", "shelf_is", "dock_busy"]);
  const bolted: ScriptOwner = { ...DEPOT_ROLLER, tags: ["bolted"] };
  assert.deepEqual(ids(bolted), ["battery", "shelf_is", "dock_busy"]);
});

test("a @variable that points at a thing is checked as the thing", () => {
  assert.deepEqual(atom("@shelf is full"), {
    kind: "shelf_is",
    level: "full",
    id: scriptVariableId("shelf"),
  });
  assert.deepEqual(atom("all @shelves are full"), {
    kind: "shelf_is",
    level: "full",
    id: scriptVariableId("shelves"),
    each: "all",
  });
  // "not all" is about the list; "are not", about each one.
  assert.deepEqual(atom("not any @shelves is full"), {
    kind: "shelf_is",
    level: "full",
    id: scriptVariableId("shelves"),
    each: "any",
    not: true,
  });
  assert.deepEqual(atom("all @shelves are not full"), {
    kind: "shelf_is",
    level: "full",
    id: scriptVariableId("shelves"),
    each: "all",
    eachNot: true,
  });
  // A thing word that needs another word on the line is a value's check
  // without it: "@list is empty" asks about a list.
  assert.equal(atom("@shelf is empty")?.kind, "empty");
  assert.equal(atom("@count is 3")?.kind, "variable");
});

test("a game's code reads the checks its words can't say", () => {
  assert.deepEqual(atom('I carry "small box"'), {
    kind: "carrying",
    parcel: "small_box",
  });
  assert.deepEqual(atom('I drop "Long tube"'), {
    kind: "carrying",
    parcel: "long_tube",
    not: true,
  });
  assert.equal(code("I carry boxes"), "robots/check-carry-what");
  const none = check('I carry "anvil"');
  assert.equal(none.problems[0].code, "robots/check-no-parcel");
  assert.deepEqual(none.problems[0].data, { name: "anvil" });
  assert.equal(none.problems[0].message, 'There\'s no parcel called "anvil".');
  // Before the language's own checks: a slip only the game can name.
  assert.equal(code("robot is docked"), "robots/check-say-i");
});

test("an entity that can be they is, once a check has named it", () => {
  const { condition, problems } = check("I am at the {Dock} and they are busy");
  assert.deepEqual(problems, []);
  assert.deepEqual(condition?.atoms, [
    { kind: "docked" },
    { kind: "dock_busy" },
  ]);
  // Not before it is named.
  assert.equal(code("they are busy"), "check.not-understood");
});

test("a check that can't be read says why, by code", () => {
  assert.equal(code("@count 3"), "check.is-after");
  assert.equal(code("@count equals at least 3"), "check.equals-with-compare");
  assert.equal(code("@count is"), "check.against-value");
  assert.equal(code("@key is under nothing"), "check.nothing-needs-is");
  assert.equal(code("@helper is over {Rusty}"), "check.things-need-is");
  assert.equal(code("@ready is over yes"), "check.yes-no-needs-is");
  assert.equal(code('@name is over "Rusty"'), "check.words-only-is");
  assert.equal(code('"Feb" is in months'), "check.which-list");
  assert.equal(code("{Rusty} is in rollers"), "check.which-family");
  assert.equal(code("I equals docked"), "check.equals-elsewhere");
  assert.equal(code("I am lost"), "check.not-understood");
});

test("a game rewords the language's messages by code", () => {
  assert.equal(
    check("").problems[0].message,
    '"if" needs something to check, like "if I am docked".',
  );
});

test("a vocabulary's data alone reads its patterns, without its code", () => {
  const data = createSplatScript(
    JSON.parse(JSON.stringify(vocabularyData(ROBOT_VOCABULARY))),
  );
  const read = (text: string) => check(text, DEPOT_ROLLER, data);
  assert.deepEqual(read("I am docked").condition?.atoms, [{ kind: "docked" }]);
  assert.deepEqual(read("my battery is under 20").problems, []);
  // What only the game's code reads isn't understood.
  assert.equal(
    read('I carry "small box"').problems[0].code,
    "check.not-understood",
  );
});

test("a slip in a game's checks is named when the vocabulary is defined", () => {
  const problems = vocabularyProblems({
    ...ROBOT_VOCABULARY,
    entities: [{ id: "Dock", they: true }],
    properties: [
      {
        key: "lamp",
        words: ["lamp"],
        check: { choicesOf: "my_lantern", choicesMessage: "robots/nope" },
      },
    ],
    checks: [
      { id: "docked", example: "if I am docked", help: "", patterns: ["{id}"] },
      {
        id: "docked",
        example: "if I am docked",
        help: "",
        owners: { model: ["tank"] },
        opposite: ["I am undocked"],
        message: "robots/missing",
      },
    ],
    checkUnits: ["Metres"],
    checkThingWords: ["Full up"],
  });
  for (const part of [
    'The check "docked" is there twice.',
    'has the pattern "{id}", which has no words.',
    'names the model "tank", which isn\'t one.',
    'has an opposite, so it needs "patterns" too.',
    'names the message "robots/missing", which isn\'t one.',
    'has the choices of "my_lantern", which isn\'t a word.',
    'names the message "robots/nope", which isn\'t one.',
    'can be "they", so it needs "word".',
    'A check\'s unit "Metres"',
    'has the word "Full up"',
  ])
    assert.ok(
      problems.some((problem) => problem.includes(part)),
      `${part}\n${problems.join("\n")}`,
    );
});
