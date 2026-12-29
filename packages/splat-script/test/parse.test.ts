import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  defineVocabulary,
  parseScript,
  SCRIPT_CORE_WORD_LIST,
  scriptOwnVariables,
  scriptRuleKey,
  scriptTriggerIndex,
  scriptVariableSets,
  type ScriptIdEntry,
  type ScriptOwner,
  type ScriptReadContext,
} from "../src/index";

import {
  DEPOT_LIFTER,
  DEPOT_ROLLER,
  ROBOT_VOCABULARY,
  YARD_ROLLER,
} from "./fixtures/robot-vocabulary";

// A whole script read for a game that isn't Splat Labs: its rules and
// steps, and the notes on it, each with a code that never changes.

const robots = createSplatScript(ROBOT_VOCABULARY);

test("canonical symbolic assignments and comparisons execute through the reader", () => {
  const parsed = robots.parse(
    `my @count = 0
when I power on
  @count = @count + 1
  if @count >= 1
    beep
  end
end`,
    { owner: DEPOT_ROLLER },
  );
  assert.equal(
    parsed.problems.filter((problem) => problem.severity === "error").length,
    0,
  );
  assert.equal(parsed.rules.length, 1);
});

const IDS = new Map<string, ScriptIdEntry>(
  (
    [
      {
        id: "Shelf 3",
        where: ["a shelf in aisle 2"],
        type: { pointer: "shelf" },
      },
      { id: "Twin", where: ["a shelf in aisle 1", "a shelf in aisle 4"] },
      {
        id: "Rusty",
        where: ["a roller in the depot"],
        owner: DEPOT_ROLLER,
        words: [{ name: "patrol", params: ["laps"] }],
        variables: [
          { name: "load", type: "number" },
          { name: "pin", secret: true },
        ],
        type: { pointer: "robot" },
      },
      {
        id: "Lifters",
        where: ["a crew"],
        family: true,
        owner: DEPOT_LIFTER,
        words: [],
        type: { list: "robot" },
      },
      {
        id: "North aisle",
        where: ["an aisle"],
        everywhere: true,
        type: { pointer: "aisle" },
      },
      {
        id: "Crane",
        where: ["a crane in the yard"],
        parts: ["left arm", "right arm"],
      },
    ] satisfies ScriptIdEntry[]
  ).map((entry) => [entry.id.toLowerCase(), entry]),
);

/** A script's notes, as "line severity code". */
function notes(
  source: string,
  owner: ScriptOwner = DEPOT_ROLLER,
  context: ScriptReadContext = {},
) {
  return parseScript(robots, source, owner, context).problems.map(
    (problem) => `${problem.line} ${problem.severity} ${problem.code}`,
  );
}

test("a script reads into its setup, rules and functions", () => {
  const parsed = parseScript(
    robots,
    [
      "my @load = 0",
      "when I power on",
      "  beep 2 times",
      "  repeat 3 times",
      "    lift 1 metre",
      "  end",
      "  if my battery < 20",
      "    wait 2 seconds",
      "  else",
      "    beep",
      "  end",
      "end",
      "learn to patrol with @laps",
      "  repeat @laps times",
      "    beep",
      "  end",
      "  give back @laps * 2",
      "end",
      'when "go"',
      "  patrol with 2",
      "  @n = (patrol with 3) + 1",
      '  trigger "done" with @count = @n',
      "end",
    ].join("\n"),
    DEPOT_LIFTER,
  );
  assert.deepEqual(parsed.problems, []);
  assert.deepEqual(parsed.setup, [
    {
      type: "command",
      word: "own_note",
      args: { variable: "load", value: 0 },
      line: 1,
    },
  ]);
  assert.deepEqual(
    parsed.rules.map((rule) => [rule.event.word, rule.written]),
    [
      ["powered_on", "when I power on"],
      ["heard", 'when "go"'],
    ],
  );
  assert.deepEqual(
    parsed.rules[0].body.map((statement) => statement.type),
    ["command", "repeat", "if"],
  );
  // A function run for its answer comes just before the line that uses it.
  assert.deepEqual(parsed.rules[1].body, [
    { type: "call", name: "patrol", values: [2], line: 20 },
    { type: "call", name: "patrol", values: [3], line: 21, result: 0 },
    {
      type: "command",
      word: "set_variable",
      args: {
        variable: "n",
        value: { math: "+", left: { result: 0 }, right: 1 },
      },
      line: 21,
    },
    {
      type: "trigger",
      name: "done",
      values: [{ variable: "n" }],
      names: ["count"],
      line: 22,
    },
  ]);
  assert.deepEqual(
    parsed.words.map((word) => [word.name, word.params, word.gives]),
    [["patrol", ["laps"], true]],
  );
});

test("a line with a red note is left out, and the rest still runs", () => {
  const parsed = parseScript(
    robots,
    [
      "when I power on",
      "  fly away",
      "  beep",
      "  sound the horn",
      "end",
      "when I bump a shelf",
      "  beep",
      "end",
    ].join("\n"),
    DEPOT_LIFTER,
  );
  assert.deepEqual(
    parsed.problems.map((problem) => [problem.line, problem.code]),
    [
      [2, "robots/no-flying"],
      [4, "robots/wrong-site"],
      [6, "word.wrong-owner"],
    ],
  );
  // The rule a lifter can't have is gone; the other keeps its good step.
  assert.equal(parsed.rules.length, 1);
  assert.deepEqual(
    parsed.rules[0].body.map((statement) => statement.line),
    [3],
  );
  // A message says what its code says, in the game's own words.
  assert.equal(parsed.problems[0].message, "Robots can't fly.");
});

test("a script calls the functions of the scripts it shares with", () => {
  const depot = parseScript(
    robots,
    "learn to ring\n  beep\nend\nsecret learn to hide\n  wait 1 second\nend",
    DEPOT_ROLLER,
  ).words;
  const source =
    "when I power on\n  ring\n  hide\nend\nlearn to ring\n  beep\nend";
  // A shared script's secret functions stay its own; a name it uses can
  // be made again, and the script's own wins.
  assert.deepEqual(notes(source, DEPOT_ROLLER, { scopes: { shared: depot } }), [
    "3 error call.shared-secret",
  ]);
  // A script it runs after, as one script: its secrets are this one's
  // too, and its names are taken.
  const after = parseScript(robots, source, DEPOT_ROLLER, {
    scopes: { own: depot },
  });
  assert.deepEqual(
    after.problems.map((problem) => [problem.line, problem.code]),
    [[5, "learn.taken"]],
  );
  assert.deepEqual(
    after.sharedWords.map((word) => [word.name, word.secret]),
    [
      ["ring", undefined],
      ["hide", undefined],
    ],
  );
});

test("a function in brackets in quotes gets a tip, as it shows as written", () => {
  const read = (line: string) =>
    parseScript(
      robots,
      [
        "learn double with @n",
        "  give back @n * 2",
        "end",
        "learn to party",
        "  beep",
        "end",
        'when "go"',
        "  @a = 4",
        `  ${line}`,
        "end",
      ].join("\n"),
      DEPOT_ROLLER,
    ).problems;
  const plain = (line: string) =>
    read(line).map((problem) => {
      assert.equal(problem.severity, "tip");
      assert.equal(problem.code, "words.function-plain");
      assert.equal(problem.line, 9);
      return `  ${line}`.slice(problem.start, problem.end);
    });
  // One of its own, one of the language's, and one with a filter.
  assert.deepEqual(plain('log "It is (double with 2)!"'), ["(double with 2)"]);
  assert.deepEqual(plain('log "Today is (the date)"'), ["(the date)"]);
  assert.deepEqual(plain('@b = "(double 2 then rounded)"'), [
    "(double 2 then rounded)",
  ]);
  // Each is underlined where it stands, also with code inside it.
  assert.deepEqual(
    read('log "(double 2) (double 2)"').map(({ start }) => start),
    [7, 18],
  );
  assert.deepEqual(plain('log "(double with (@a))"'), ["(double with (@a))"]);
  // Real code, a plain bracket on purpose, and plain words.
  assert.deepEqual(plain('log "(@a + (double with 2))"'), []);
  assert.deepEqual(plain('log "\\(double with 2)"'), []);
  assert.deepEqual(
    plain('log "Hello (you), (double) and (double trouble)"'),
    [],
  );
  // It gives nothing back, so these are most likely just words.
  assert.deepEqual(plain('log "See you later (party)"'), []);
});

test("a family lends its functions, its rules and its @variables", () => {
  const family = parseScript(
    robots,
    "my @load = 0\nlearn to regroup\n  beep\nend\nwhen I power on\n  beep\nend",
    DEPOT_ROLLER,
    { scopes: { isFamily: true } },
  );
  const scopes = {
    family: {
      name: "Rollers",
      words: family.words,
      rules: new Set(family.rules.map((rule) => scriptRuleKey(rule.event))),
      variables: scriptOwnVariables(robots, "my @load = 0"),
    },
  };
  const parsed = parseScript(
    robots,
    [
      'my @load = "full"',
      "when I power on",
      "  regroup",
      "  trigger my family",
      "  @load = @load + 1",
      "end",
    ].join("\n"),
    DEPOT_ROLLER,
    { scopes, variableTypes: [] },
  );
  assert.deepEqual(
    parsed.rules[0].body.map((statement) => statement.type),
    ["call", "familyRule", "command"],
  );
  // Its own @load takes the place of the family's, so it holds the same kind.
  assert.deepEqual(
    parsed.problems.map((problem) => [
      problem.line,
      problem.code,
      problem.data,
    ]),
    [
      [
        1,
        "type.family-differs-named",
        { name: "load", type: "a number", family: "Rollers" },
      ],
    ],
  );
});

test("IDs are checked against the game's, and tellings against who is told", () => {
  const parsed = parseScript(
    robots,
    [
      "when I power on",
      "  restock the {Shelf 4}",
      "  restock the {Twin}",
      "  restock the {Crane}'s {middle arm}",
      "  the {Rusty} patrol with 2",
      "  the {Rusty} sneak",
      "  all {Lifters} beep",
      "  the {Rusty} lift 1 metre",
      "end",
    ].join("\n"),
    DEPOT_ROLLER,
    { ids: IDS },
  );
  assert.deepEqual(
    parsed.problems.map((problem) => [problem.line, problem.code]),
    [
      [2, "id.unknown-meant"],
      [3, "id.shared"],
      [4, "id.no-part"],
      [6, "tell.unknown"],
      [8, "word.wrong-owner"],
    ],
  );
  assert.equal(parsed.problems[0].suggestion, "restock the {Shelf 3}");
  assert.deepEqual(
    parsed.rules[0].body.map((statement) =>
      statement.type === "tell" ? [statement.id, statement.all] : statement,
    ),
    [
      ["Rusty", undefined],
      ["Lifters", true],
    ],
  );
  // Without the game's IDs, nothing about them is checked.
  assert.deepEqual(notes("when I power on\n  restock the {Shelf 4}\nend"), []);
});

test("a property is read only where it can be", () => {
  assert.deepEqual(
    notes(
      [
        "when I power on",
        "  @a = my gap to me",
        "  @b = the {Rusty}'s aisle",
        "  @c = the {Lifters}'s aisle",
        "  @d = the {North aisle}'s shelf",
        "  @e = my reach",
        "  @f = the {Fleet}'s aisle",
        "  @g = the {Warehouse} stock list",
        "end",
      ].join("\n"),
      YARD_ROLLER,
      { ids: IDS, self: "Rusty" },
    ),
    [
      "2 error property.always-zero",
      "3 tip property.own-script",
      "4 error property.family",
      "5 error property.everywhere",
      // The property's own owners, an entity that is many, and the game's hook.
      "6 error robots/reach-lifters",
      "7 error robots/fleet-many",
      "8 error robots/no-stock-here",
    ],
  );
  assert.deepEqual(
    notes("when I power on\n  @e = my reach\nend", DEPOT_LIFTER),
    [],
  );
});

test("a property is not a @variable, so a line can't change it as one", () => {
  const read = (line: string) =>
    notes(`when I power on\n  ${line}\nend`, DEPOT_ROLLER, { ids: IDS });
  assert.deepEqual(read("add 2 to my battery"), [
    "2 warning property.set-with",
  ]);
  assert.deepEqual(read("my gear = 2"), ["2 warning property.not-set"]);
  assert.deepEqual(read("add 2 to the {Rusty}'s battery"), [
    "2 warning property.not-set",
  ]);
  // One the game gives a value itself, and reading one.
  assert.deepEqual(read("my aisle = 3"), []);
  assert.deepEqual(read("@a = my battery"), []);
  // Another's own setting, said to it.
  assert.deepEqual(read("the {Rusty}'s battery = 3"), [
    "2 error tell.their-property",
  ]);
  assert.deepEqual(read("the {Rusty}'s left arm = up"), [
    "2 error tell.their-property",
  ]);
  // In quotes it is only words, with brackets or without.
  assert.deepEqual(read('log "(my battery) left"'), [
    "2 tip words.function-plain",
  ]);
  assert.deepEqual(read('log "my battery (my friend)"'), []);
});

test("a line that begins as one of the game's words says how that goes", () => {
  const [wrong] = parseScript(
    robots,
    "when I power on\n  @a = the parcels on 3\nend",
    DEPOT_ROLLER,
  ).problems;
  assert.equal(wrong.code, "remember.like");
  assert.match(wrong.message, /^Write it like this: @\w+ = the parcels on /);
  assert.deepEqual(notes("when I power on\n  @a = the parcels\nend"), [
    "2 error remember.how",
  ]);
});

test("another script's @variables are checked against what it has", () => {
  assert.deepEqual(
    notes(
      [
        "when I power on",
        "  @a = the {Rusty} @load",
        "  @b = the {Rusty} @pin",
        "  @c = the {Rusty} @loat",
        "  @d = the {Shelf 3} @load",
        "end",
      ].join("\n"),
      DEPOT_LIFTER,
      { ids: IDS },
    ),
    [
      "3 error their.secret",
      "4 error their.unknown-meant",
      "5 error their.no-variables",
    ],
  );
});

test("triggers get tips against the whole game's", () => {
  const triggers = scriptTriggerIndex([
    'when I power on\n  trigger "go" with @count = 2\nend',
    undefined,
  ]);
  assert.deepEqual([...triggers.sent.get("go")!], ["count"]);
  assert.deepEqual(
    notes(
      [
        'when "go"',
        "  log trigger @count",
        "  log trigger @size",
        "end",
        "when I power on",
        '  trigger "stop"',
        "end",
      ].join("\n"),
      DEPOT_ROLLER,
      { triggers },
    ),
    ["3 tip trigger.value-not-sent", "6 tip trigger.no-when"],
  );
});

test("types come from the game's words, entities and IDs", () => {
  const depot = [
    "@orders begins as 0",
    "when I power on",
    "  @spot = {Shelf 3}",
    "  @crew = {Lifters}",
    "  @bay = {Dock}",
    "  @who = {me}",
    "end",
  ].join("\n");
  const sets = scriptVariableSets(
    robots,
    parseScript(robots, depot, DEPOT_LIFTER, { ids: IDS }),
    DEPOT_LIFTER,
    IDS,
  );
  assert.deepEqual(sets, [
    // A word that says what a @variable is for the whole game.
    { name: "orders", type: "number", line: 1, declared: true },
    { name: "spot", type: { pointer: "shelf" }, line: 3 },
    { name: "crew", type: { list: "robot" }, line: 4 },
    // An entity's type, and the owner's own as `{me}`.
    { name: "bay", type: { pointer: "bay" }, line: 5 },
    { name: "who", type: { pointer: "robot" }, line: 6 },
  ]);
  const variableTypes = [{ where: "the depot script", source: depot, sets }];
  const parsed = parseScript(
    robots,
    [
      "when I power on",
      '  @orders = "many"',
      "  restock @bay",
      "  restock @crew",
      "  restock all @crew",
      "  park at @crew",
      "  @crew beep",
      "  @x = @spot + 1",
      "  @stock = the parcels on the {Shelf 3}",
      '  @stock = "lots"',
      "  restock @spot",
      "end",
    ].join("\n"),
    DEPOT_ROLLER,
    { ids: IDS, variableTypes },
  );
  assert.deepEqual(
    parsed.problems.map(
      (problem) => `${problem.line} ${problem.severity} ${problem.code}`,
    ),
    [
      "2 warning type.starts-at",
      // Only some kinds of thing can do a step (WordDef.things).
      "3 error type.wrong-kind",
      "4 error type.list-of-things",
      "5 error type.wrong-kind",
      // A step for one thing says what to do with a list (WordDef.oneThing).
      "6 error type.list-of-things",
      "7 error type.list-of-things",
      "8 error type.math-on-thing",
      // What a word puts in its @variable (WordDef.variableType).
      "9 warning type.changes",
      "10 warning type.changes",
    ],
  );
  assert.equal(
    parsed.problems[0].message,
    "@orders starts at a number in the depot script, so it can't hold words. A @variable keeps one kind of value.",
  );
  assert.equal(
    parsed.problems[1].message,
    "@bay holds a loading bay, and only shelves can be restocked.",
  );
  assert.equal(
    parsed.problems[4].message,
    "@crew holds a list of things. A robot parks at one bay: pick one.",
  );
  // Without the game's types, only a list that mixes its values is noted.
  assert.deepEqual(notes('when I power on\n  @mix = "a", 3\nend'), [
    "2 error list.mixed",
  ]);
});

test("a game's own checks run where they say, then the caller's", () => {
  const source = [
    "when I power on",
    "  beep",
    "  beep",
    "  beep",
    "  restock the {Nowhere}",
    "end",
  ].join("\n");
  const said = (message: string) => () => [
    { line: 5, start: 0, end: 1, severity: "tip" as const, message },
  ];
  const parsed = parseScript(robots, source, DEPOT_ROLLER, {
    ids: IDS,
    review: [{ check: said("last") }, { before: "math", check: said("first") }],
  });
  assert.deepEqual(
    parsed.problems.map((problem) => problem.code ?? problem.message),
    // The robots' own check runs before the IDs are checked.
    ["robots/racket", "first", "id.unknown", "last"],
  );
  assert.equal(parsed.problems[0].message, "3 beeps in one rule is a racket.");
});

test("a retired wording says what is written now, and nothing else", () => {
  const parsed = parseScript(
    robots,
    [
      "when I boot",
      "  honk",
      "  if @done isn't yes",
      "    beep",
      "  end",
      "end",
    ].join("\n"),
    DEPOT_ROLLER,
  );
  assert.deepEqual(
    parsed.problems.map((problem) => [
      problem.line,
      problem.code,
      problem.suggestion,
    ]),
    [
      [1, "retired.now-says", "when I power on"],
      [2, "retired.now-says", "sound the horn"],
      // The language's own: "not" goes in front of the check.
      [3, "retired.not-in-front", "if not @done == yes"],
    ],
  );
  // A wording retired for some owners only.
  assert.deepEqual(notes("when I boot\n  beep\nend", DEPOT_LIFTER), [
    "1 error phrase.unknown-word-meant",
  ]);
});

test("a script's own @variables are read from its lines", () => {
  assert.deepEqual(
    scriptOwnVariables(
      robots,
      [
        "my @load = 0",
        'secret my @pin = "x"',
        "my @home = {Dock}",
        'my @tags = "a", "b"',
        "my @crew = a list of robots",
      ].join("\n"),
    ),
    [
      { name: "load", type: "number" },
      { name: "pin", secret: true, type: "words" },
      { name: "home", type: { pointer: "thing" } },
      { name: "tags", type: { list: "words" } },
      { name: "crew", type: { list: "robot" } },
    ],
  );
});

test("two games' scripts are read side by side", () => {
  const plain = createSplatScript(
    defineVocabulary({ name: "plain", words: SCRIPT_CORE_WORD_LIST }),
  );
  const source = 'when "go"\n  beep\n  wait 1 second\nend';
  const anyone: ScriptOwner = { traits: {} };
  assert.deepEqual(
    parseScript(plain, source, anyone).problems.map((problem) => problem.line),
    [2],
  );
  assert.deepEqual(parseScript(robots, source, DEPOT_ROLLER).problems, []);
  assert.equal(parseScript(plain, source, anyone).rules[0].body.length, 1);
});
