import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  defineVocabulary,
  parseScript,
  scriptLineRoles,
  scriptOwnVariables,
  scriptRuleKey,
  vocabularyProblems,
  type ScriptIds,
  type ScriptScopes,
} from "../src/index";
import { SPEC_GAME, SPEC_IDS, SPEC_OWNERS } from "./fixtures/spec-game";

// The lines that start a rule or reach a family: "parent", "do", {Family}
// and {Siblings}, {sender} and {message target}. What each reads as, and
// what is said when one is written where it can't go.

const village = createSplatScript(SPEC_GAME);
const owner = SPEC_OWNERS.person;

const lines = (...text: string[]) => text.join("\n");
const rule = (first: string, ...steps: string[]) =>
  [first, ...steps.map((step) => `  ${step}`), "end", ""].join("\n");

/** The Goblins: a family with two rules, a function and a secret one. */
const GOBLINS = lines(
  rule("when I start", "wave"),
  rule('when "alarm"', "wave"),
  rule("learn to cheer with @times", "wave"),
  rule("secret learn to hide key", "wave"),
);

function familyOf(source: string): NonNullable<ScriptScopes["family"]> {
  const read = parseScript(village, source, owner, {
    scopes: { isFamily: true },
  });
  assert.deepEqual(read.problems, []);
  return {
    name: "Goblins",
    words: read.words,
    rules: new Set(read.rules.map((each) => scriptRuleKey(each.event))),
    variables: scriptOwnVariables(village, source),
  };
}

type Where = {
  /** The family's script. Absent: the Goblins. Null: no family. */
  family?: string | null;
  isFamily?: boolean;
  who?: keyof typeof SPEC_OWNERS;
  ids?: ScriptIds;
};

function read(source: string, where: Where = {}) {
  const family = where.family === null ? undefined : (where.family ?? GOBLINS);
  return parseScript(village, source, SPEC_OWNERS[where.who ?? "person"], {
    ids: where.ids ?? SPEC_IDS,
    scopes: where.isFamily
      ? { isFamily: true }
      : family
        ? { family: familyOf(family) }
        : {},
  });
}

/** The problems of a script: "error do.no-rule on 4". */
const problems = (source: string, where?: Where) =>
  read(source, where).problems.map(
    ({ code, line, severity }) => `${severity} ${code} on ${line}`,
  );

/** The problems of one step, in a rule that starts when the hero talks. */
const step = (written: string, where?: Where) =>
  problems(rule("when the {Hero} talks to me", written), where);

test("a line that starts with parent runs the family's steps", () => {
  const { rules, problems: found } = read(
    lines(
      rule(
        "when I start",
        "parent",
        // The rule the line is in, named: the same as "parent" alone.
        "parent when I start",
        'parent when "alarm"',
        'parent when "alarm" with @floor = 2',
        'parent whenever  "alarm" with 2, 3',
        "parent cheer with 3",
        "log parent cheer with @times = 3",
      ),
      rule("learn to cheer with @times", "wave"),
    ),
  );
  assert.deepEqual(found, []);
  const alarm = { key: 'heard\n{"text":"alarm"}', written: 'when "alarm"' };
  assert.deepEqual(rules[0]!.body, [
    { type: "familyRule", line: 2 },
    { type: "familyRule", line: 3 },
    { type: "familyRule", line: 4, rule: alarm },
    {
      type: "familyRule",
      line: 5,
      rule: { ...alarm, values: [2], names: ["floor"] },
    },
    {
      type: "familyRule",
      line: 6,
      rule: {
        key: alarm.key,
        written: 'whenever  "alarm"',
        values: [2, 3],
      },
    },
    { type: "call", name: "cheer", values: [3], family: true, line: 7 },
    {
      type: "call",
      name: "cheer",
      values: [3],
      family: true,
      line: 8,
      log: "parent cheer with @times = 3",
    },
  ]);
});

test("parent says what is wrong with what comes after it", () => {
  assert.deepEqual(step("parent and go"), ["error family.and-go on 2"]);
  assert.deepEqual(step("parent cheer with 3 and go"), [
    "error family.and-go on 2",
  ]);
  assert.deepEqual(step("parent with 3"), ["error family.whole-line on 2"]);
  // The rule the line is in gets what that rule got: nothing can be given.
  assert.deepEqual(
    problems(rule("when I start", "parent when I start with 3")),
    ["error family.whole-line on 2"],
  );
  assert.deepEqual(step('parent say "hi"'), [
    "error parent.not-a-function on 2",
  ]);
  assert.deepEqual(step("parent dance"), ["error parent.not-a-function on 2"]);
  assert.deepEqual(step("parent hide key"), ["error call.family-secret on 2"]);
  assert.deepEqual(step("parent cheer"), ["error call.needs-values on 2"]);
  assert.deepEqual(step('parent when testing "a meal heals"'), [
    "error do.rule-test on 2",
  ]);
  // A rule the family doesn't have does nothing, and a tip says so.
  assert.deepEqual(step("parent when the {Hero} talks to me"), [
    "tip family.no-rule-named on 2",
  ]);
  assert.deepEqual(step('parent when "fire"'), [
    "tip family.no-rule-named on 2",
  ]);
  // On its own it stands for the rule it is in, and a function is in none.
  assert.deepEqual(problems(rule("learn to greet", "parent")), [
    "error family.only-in-when on 2",
  ]);
  assert.deepEqual(problems(rule("learn to greet", "parent when I start")), []);
});

test("parent needs a family above the script", () => {
  // The family's own script has none.
  for (const written of ["parent", "parent when I start", "parent cheer"])
    assert.deepEqual(step(written, { isFamily: true }), [
      "error family.is-family on 2",
    ]);
  // With no family yet, each form does nothing.
  for (const written of ["parent", "parent when I start", "parent cheer"])
    assert.deepEqual(step(written, { family: null }), [
      "tip family.none-yet on 2",
    ]);
  assert.equal(
    read(rule("when I start", "parent"), { family: null }).problems[0]!.message,
    'This isn\'t in a family yet, so "parent" does nothing here.',
  );
  // The village can't be in one.
  assert.deepEqual(
    problems(rule("when the game starts", "parent"), { who: "village" }),
    ["error family.not-for-owner on 2"],
  );
});

test("do and a rule's first line starts that rule", () => {
  const { rules, problems: found } = read(
    lines(
      "my @apples = 0",
      rule(
        "when the {Hero} talks to me",
        "do every 3 seconds",
        "do after 2 seconds",
        // The line is the rule's name: nothing in it is worked out.
        "do when @apples >= 3",
        "do when I start with @by = {Hero}",
        // The family's, when the script has none of its own.
        'do when "alarm" with 1, 2',
        "log do when I start",
      ),
      rule("every 3 seconds", "wave"),
      rule("after 2 seconds", "wave"),
      rule("when @apples >= 3", "wave"),
      rule("when I start", 'log "message @by"'),
    ),
  );
  assert.deepEqual(found, []);
  assert.deepEqual(
    rules[0]!.body.map((each) =>
      each.type === "ownRule"
        ? [each.written, each.values, each.names, each.log]
        : each.type,
    ),
    [
      ["every 3 seconds", undefined, undefined, undefined],
      ["after 2 seconds", undefined, undefined, undefined],
      ["when @apples >= 3", undefined, undefined, undefined],
      ["when I start", [{ id: "Hero" }], ["by"], undefined],
      ['when "alarm"', [1, 2], undefined, undefined],
      ["when I start", undefined, undefined, "do when I start"],
    ],
  );
  // The rule it names is the one an event would start: `whenever` finds a
  // `when`, and a rule one number apart is another rule.
  assert.deepEqual(
    problems(
      rule("when I start", "do whenever the {Hero} talks to me") +
        rule("when the {Hero} talks to me", "wave"),
    ),
    [],
  );
  assert.deepEqual(
    problems(
      rule("when I start", "do every 4 seconds") +
        rule("every 3 seconds", "wave"),
    ),
    ["error do.no-rule on 2"],
  );
});

test("do says what is wrong with what comes after it", () => {
  assert.deepEqual(step("do when I strat"), [
    "error phrase.unknown-word-meant on 2",
  ]);
  assert.deepEqual(step('do when "fire"'), ["error do.no-rule on 2"]);
  assert.deepEqual(step("do when I start and go"), ["error do.and-go on 2"]);
  assert.deepEqual(step("do before test"), ["error do.rule-test on 2"]);
  assert.deepEqual(step("do after testing"), ["error do.rule-test on 2"]);
  assert.deepEqual(step("do when I start with"), [
    "error call.values-kinds on 2",
  ]);
  assert.deepEqual(step("do when I start with @a = 1, 2"), [
    "error broadcast.values-named on 2",
  ]);
  assert.deepEqual(step("do when I start with @a = 1, @a = 2"), [
    "error call.value-twice on 2",
  ]);
  // A spy is started the same way, and only in a rule for testing.
  assert.deepEqual(step("do @spy"), ["error do.needs-rule on 2"]);
  // In a family's own script only its own rules count.
  assert.deepEqual(
    problems(rule("when I start", "do when the {Hero} talks to me"), {
      isFamily: true,
    }),
    ["error do.no-rule on 2"],
  );
});

test("a line that starts with do and anything else is the script's own", () => {
  const { rules, problems: found } = read(
    rule("when I start", "do a flip") + rule("learn to do a flip", "wave"),
  );
  assert.deepEqual(found, []);
  assert.deepEqual(rules[0]!.body, [
    { type: "call", name: "do flip", values: [], line: 2 },
  ]);
});

test("no function starts with broadcast or parent, or is a do line", () => {
  for (const name of [
    "parent the goblins",
    "broadcast news",
    "do",
    "do when ready",
    "do every day",
  ])
    assert.deepEqual(
      problems(rule(`learn to ${name}`, "wave")),
      ["error learn.name-shape-word on 1"],
      name,
    );
  const refused = (pattern: string) =>
    vocabularyProblems({
      ...SPEC_GAME,
      words: [
        ...SPEC_GAME.words,
        {
          id: "mine",
          kind: "step",
          patterns: [pattern],
          example: pattern,
          help: "",
        },
      ],
    });
  assert.deepEqual(refused("parent the goblins"), [
    'The word "mine" starts with "parent". Splat Script keeps that word for itself.',
  ]);
  assert.deepEqual(refused("the broadcast {text}"), [
    'The word "mine" starts with "broadcast". Splat Script keeps that word for itself.',
  ]);
  // The line itself can be listed, to give it help of the game's own.
  assert.deepEqual(refused("parent"), []);
  assert.deepEqual(
    vocabularyProblems({
      ...SPEC_GAME,
      messageValues: [{ key: "target", words: ["target"] }],
    }),
    [
      'The message value "target" is written "message target", which Splat Script keeps for {message target}.',
    ],
  );
});

test("{Siblings} goes where a family's ID goes", () => {
  assert.deepEqual(
    problems(
      rule(
        "when I start",
        "all {Siblings} cheer with 2",
        "all {Siblings} wave",
        "@others = {Siblings}",
        "@one = a random one of {Siblings}",
        "if {Baker} is in {Siblings}",
        "  wave",
        "end",
      ) +
        rule(
          "when the {Hero} talks to me",
          "repeat all {Siblings}",
          "  wave",
          "end",
        ) +
        rule(
          'when "go"',
          "repeat for @one in {Siblings}",
          "  @one wave",
          "end",
        ),
    ).filter((each) => !each.startsWith("tip when.")),
    [],
  );
  assert.deepEqual(step("{Siblings} cheer with 2"), [
    "error tell.family-needs-all on 2",
  ]);
  assert.deepEqual(step("say {Siblings}'s @speed"), [
    "error their.no-variables on 2",
  ]);
  // It works in the family's own script, for whoever runs the line.
  assert.deepEqual(step("all {Siblings} wave", { isFamily: true }), []);
  assert.deepEqual(step("all {Siblings} wave", { family: null }), [
    "tip family.none-yet on 2",
  ]);
});

test("{Family} only goes after is in", () => {
  assert.deepEqual(
    step(lines("if {Baker} is in {Family}", "    wave", "  end")),
    [],
  );
  assert.deepEqual(
    step(lines("if {Baker} is not in {Family}", "    wave", "  end"), {
      isFamily: true,
    }),
    [],
  );
  const fixed = (written: string) => {
    const [problem] = read(
      rule("when the {Hero} talks to me", written),
    ).problems;
    return [problem?.code, problem?.suggestion];
  };
  assert.deepEqual(fixed("{Family} cheer with 2"), [
    "family.use-parent",
    "parent cheer with 2",
  ]);
  assert.deepEqual(fixed("{Family} when I start"), [
    "family.use-parent",
    "parent when I start",
  ]);
  assert.deepEqual(fixed("all {Family} wave"), [
    "family.not-a-list",
    "all {Siblings} wave",
  ]);
  for (const written of [
    "@one = a random one of {Family}",
    "@count = the number of {Family}",
  ])
    assert.equal(fixed(written)[0], "family.not-a-list", written);
  assert.deepEqual(
    problems(rule("when I start", "repeat all {Family}", "  wave", "end")),
    ["error family.not-a-list on 2"],
  );
  assert.deepEqual(
    problems(
      rule("when I start", "repeat for @x in {Family}", "  wave", "end"),
    ),
    ["error family.not-a-list on 2"],
  );
  for (const written of [
    "@f = {Family}",
    "say {Family}'s @speed",
    "say {Family}'s health",
    "open the {Family}",
  ])
    assert.equal(fixed(written)[0], "family.not-a-value", written);
  assert.deepEqual(step(lines("if @x == {Family}", "    wave", "  end")), [
    "error family.not-a-value on 2",
  ]);
  assert.deepEqual(
    problems(rule("when the game starts", "@a = {Family}"), { who: "village" }),
    ["error family.not-for-owner on 2"],
  );
});

test("every rule has a sender and a message, and a function has neither", () => {
  assert.deepEqual(
    problems(
      rule(
        "when I start",
        "@who = {sender}",
        'log "sender name, sender id"',
        "@by = message @by",
        "@first = message 1st value",
        "do when the {Hero} talks to me with @by = 2",
      ) + rule("when the {Hero} talks to me", "@by = message @by"),
      { family: null },
    ),
    // Nothing gives "when I start" a @by.
    ["tip message.not-sent on 4"],
  );
  assert.deepEqual(problems(rule("learn to greet", "@who = {sender}")), [
    "error sender.in-function on 2",
  ]);
  assert.deepEqual(problems(rule("learn to greet", "@who = sender name")), [
    "error sender.in-function on 2",
  ]);
  assert.deepEqual(problems(rule("learn to greet", "@by = message @by")), [
    "error message.in-function on 2",
  ]);
  // In math, beside a @variable of the script's own.
  assert.deepEqual(step("@n = @n + message 1st value"), []);
  assert.deepEqual(problems(rule("learn to tally", "@n = @n + message @by")), [
    "error message.in-function on 2",
  ]);
  assert.deepEqual(step("message @by = 3"), ["error message.read-only on 2"]);
  assert.deepEqual(step('sender name = "Bo"'), [
    "error message.read-only on 2",
  ]);
  // "stop the message" is for a message that others get too.
  assert.deepEqual(step("stop the message"), [
    "error stop-message.outside-heard on 2",
  ]);
  assert.deepEqual(problems(rule('when "alarm"', "stop the message")), []);
});

test("words in quotes are read for what no message brings", () => {
  const said = (text: string) =>
    read(rule("when I start", `say "${text}"`), { family: null }).problems.map(
      ({ code, message }) => [code, message],
    );
  assert.deepEqual(said("Secret message @code"), [
    [
      "message.not-sent",
      'No message brings @code here, so message @code is nothing. To say the word "message" in front of @code, write \\message.',
    ],
  ]);
  assert.deepEqual(said("Secret \\message @code"), []);
  // Two backslashes are one that is said: the message is read after it.
  assert.equal(said("Secret \\\\message @code")[0]?.[0], "message.not-sent");
  assert.deepEqual(said("From sender name, message 1st value"), []);
});

/** A village whose doors share a script, with a rule for the one that opens. */
const doors = createSplatScript(
  defineVocabulary({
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
  }),
);

test("{message target} is the one thing a rule happened at", () => {
  const found = (source: string) =>
    parseScript(doors, source, owner, { ids: SPEC_IDS }).problems.map(
      ({ code, line, suggestion }) => [code, line, suggestion],
    );
  assert.deepEqual(
    found(
      rule(
        "when the {Hero} knocks on me",
        "open the {message target}",
        "@door = {message target}",
        "{message target} @knocks = 1",
        'log "sender name"',
      ),
    ),
    [],
  );
  assert.deepEqual(found(rule("when I start", "open the {message target}")), [
    ["message.target-outside-like", 2, undefined],
  ]);
  assert.deepEqual(found(rule("learn to knock", "open the {message target}")), [
    ["message.target-outside-like", 2, undefined],
  ]);
  assert.equal(
    parseScript(doors, rule("when I start", "@door = {message target}"), owner)
      .problems[0]!.message,
    '{message target} only works in a rule like "when someone visits me", where the game says which one it happened to.',
  );
  // A game with no such rule says so without one.
  assert.deepEqual(
    parseScript(
      createSplatScript(
        defineVocabulary({
          ...SPEC_GAME,
          words: SPEC_GAME.words.filter((word) => !("target" in word)),
        }),
      ),
      rule("when I start", "@door = {message target}"),
      owner,
    ).problems.map(({ code }) => code),
    ["message.target-outside"],
  );
  assert.deepEqual(
    found(rule("when the {Hero} knocks on me", "open the message target")),
    [["message.target-needs-braces", 2, "open the {message target}"]],
  );
});

test("no thing can have an ID the language keeps", () => {
  for (const id of ["Family", "siblings", "Sender", "message target"]) {
    const ids: ScriptIds = new Map([
      ...SPEC_IDS,
      [id.toLowerCase(), { id, where: ["the mill"] }],
    ]);
    assert.deepEqual(
      parseScript(
        doors,
        rule("when I start", `@a = {Baker}`, `open {${id}}`),
        owner,
        { ids },
      )
        .problems.filter(({ code }) => code === "id.family-taken")
        .map(({ line, message }) => [line, message]),
      [
        [
          3,
          `{${id}} now means something in every script. Rename the thing whose ID is "${id}" before using this script.`,
        ],
      ],
      id,
    );
  }
});

test("do and parent are colored as a step, then as what they start", () => {
  const colors = (line: string) => {
    const roles = scriptLineRoles(village, line);
    assert.equal(roles.length, line.length, line);
    return line
      .split(/(?<=\S)(?=\s)/)
      .map((word, index, all) => {
        const at = all.slice(0, index).join("").length;
        return roles[at + word.search(/\S/)];
      })
      .join(" ");
  };
  assert.equal(colors("  do when I start"), "step event who event");
  assert.equal(
    colors('  log do when "alarm" with @floor = 2'),
    "log step event text option variable set number",
  );
  assert.equal(colors("  do @m with 3"), "step variable option number");
  assert.equal(colors("  parent"), "step");
  assert.equal(colors('  parent whenever "alarm"'), "step event text");
  assert.equal(colors("  parent cheer"), "step function");
  // A function of the script's own that starts with "do" is all one name.
  assert.equal(colors("  do a flip"), "function function function");
  assert.equal(colors("  stop the message"), "step step step");
  assert.equal(colors("  stop"), "loop");
});
