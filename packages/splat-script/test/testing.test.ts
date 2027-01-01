import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  formatScript,
  SCRIPT_TEST_RULES,
  scriptRuleKey,
} from "../src/index";
import { createScriptPlayer } from "../src/player/index";
import { SPEC_GAME, SPEC_OWNERS } from "./fixtures/spec-game";

const splat = createSplatScript(SPEC_GAME, { features: ["import"] });
const owner = SPEC_OWNERS.person;

const read = (source: string, libraries: Record<string, string> = {}) =>
  splat.parse(source, { owner, sources: (name) => libraries[name] });
/** The problems of a script: "warning rule.twice on 4". */
const problems = (source: string, libraries: Record<string, string> = {}) =>
  read(source, libraries).problems.map(
    ({ code, line, severity }) => `${severity} ${code} on ${line}`,
  );
const rule = (first: string, ...steps: string[]) =>
  [first, ...steps.map((step) => `  ${step}`), "end", ""].join("\n");

const FIVE = [
  rule("before testing", "@a = 1"),
  rule("before test", "@b = 1"),
  rule("when testing", "test if @a == 1"),
  rule("after test", "@b = 0"),
  rule("after testing", "@a = 0"),
].join("");

test("the five rules for testing are the language's own", () => {
  const { rules, problems: found } = read(FIVE);
  assert.deepEqual(found, []);
  assert.deepEqual(
    rules.map(({ event }) => event.word),
    ["before_testing", "before_test", "testing", "after_test", "after_testing"],
  );
  assert.ok(rules.every(({ event }) => SCRIPT_TEST_RULES.has(event.word)));
  assert.equal(SCRIPT_TEST_RULES.size, 5);
});

test("after still takes a time, and a time is no test rule", () => {
  const { rules, problems: found } = read(rule("after 3 seconds", "wave"));
  assert.deepEqual(found, []);
  assert.deepEqual(rules[0]!.event, {
    word: "after",
    args: { seconds: 3 },
    line: 1,
  });
  assert.ok(!SCRIPT_TEST_RULES.has("after"));
  assert.deepEqual(problems(rule("after test 3 seconds", "wave")), [
    "error phrase.no-number on 1",
  ]);
});

test("a test can have a name, and tests with different names are different rules", () => {
  const { rules, problems: found } = read(
    rule("when testing", "wave") +
      rule('when testing "a meal heals"', "wave") +
      rule('when testing "the sword hurts more"', "wave"),
  );
  assert.deepEqual(found, []);
  assert.deepEqual(
    rules.map(({ event }) => [event.word, event.args.text]),
    [
      ["testing", undefined],
      ["testing", "a meal heals"],
      ["testing", "the sword hurts more"],
    ],
  );
  assert.equal(new Set(rules.map(({ event }) => scriptRuleKey(event))).size, 3);
});

test("the same test twice is one rule twice, and so is any of the four", () => {
  const named = rule('when testing "one"', "wave");
  assert.deepEqual(problems(named + named), ["warning rule.twice on 4"]);
  for (const first of [
    "when testing",
    "before testing",
    "before test",
    "after test",
    "after testing",
  ])
    assert.deepEqual(
      problems(rule(first, "wave") + rule(first, "wave")),
      ["warning rule.twice on 4"],
      first,
    );
});

test("a test's name is 1 to 1000 letters in quotes", () => {
  const named = (name: string) =>
    problems(rule(`when testing ${name}`, "wave"));
  assert.deepEqual(named(`"${"a".repeat(1000)}"`), []);
  assert.equal(named(`"${"a".repeat(1001)}"`).length, 1);
  assert.equal(named('""').length, 1);
  assert.deepEqual(named("3"), ["error text.needs-quotes on 1"]);
});

test("before starts only the two rules", () => {
  assert.deepEqual(problems(rule("before lunch", "wave")), [
    "error phrase.unknown-word on 1",
  ]);
  assert.deepEqual(problems(rule("before", "wave")), [
    "error phrase.not-understood on 1",
  ]);
  assert.deepEqual(problems(rule("before each test", "wave")), [
    "error phrase.unknown-word on 1",
  ]);
});

test("the five rules are laid out as other rules are", () => {
  assert.equal(
    formatScript(
      splat,
      'before test\n@b = 1\n  end\nwhen   testing "one"\n      test if @b == 1\nend\nafter   testing\n@b = 0\nend\n',
      owner,
    ),
    'before test\n  @b = 1\nend\n\nwhen testing "one"\n  test if @b == 1\nend\n\nafter testing\n  @b = 0\nend',
  );
});

test("a library's tests get no warning, and its other rules still do", () => {
  const library = rule("learn double with @n", "give back @n * 2");
  const tests =
    rule("before test", "@two = 2") +
    rule('when testing "doubles"', "test if (double with @two) == 4") +
    rule("after testing", "@two = nothing");
  const uses = 'import "maths"\n' + rule("when I start", "@x = double with 2");
  assert.deepEqual(problems(uses, { maths: library + tests }), []);
  assert.deepEqual(
    problems(uses, { maths: library + tests + rule("when I start", "wave") }),
    ["warning import.only-functions on 1"],
  );
});

test("nothing starts the five rules but the one who tests the script", () => {
  const source =
    rule("when I start", 'log "started"') +
    rule("before testing", 'log "before testing"') +
    rule("before test", 'log "before test"') +
    rule("when testing", 'log "plain"') +
    rule('when testing "named"', 'log "named"') +
    rule("after test", 'log "after test"') +
    rule("after testing", 'log "after testing"');
  const logs: string[] = [];
  /** What the one who tests starts next: a rule's word, and a test's name. */
  let next: { word: string; name?: string } | undefined;
  const player = createScriptPlayer(splat, {
    sources: () => undefined,
    starts(turn) {
      if (turn.fresh) turn.fire("when_start");
    },
    events(turn) {
      if (!next) return;
      const { word, name } = next;
      next = undefined;
      turn.fire(word, (at) => turn.ruleArgs(at).text === name);
    },
  });
  player.log.listen(({ text }) => logs.push(text));
  const stage = player.stage([{ id: "Baker", owner, source }], {
    random: () => 0.5,
  });
  const run = (start?: typeof next) => {
    next = start;
    for (let tick = 0; tick < 5; tick += 1) stage.step();
  };
  run();
  assert.deepEqual(logs, ["started"]);
  for (const start of [
    { word: "before_testing" },
    { word: "before_test" },
    { word: "testing" },
    { word: "after_test" },
    { word: "before_test" },
    { word: "testing", name: "named" },
    { word: "after_test" },
    { word: "after_testing" },
  ])
    run(start);
  assert.deepEqual(logs, [
    "started",
    "before testing",
    "before test",
    "plain",
    "after test",
    "before test",
    "named",
    "after test",
    "after testing",
  ]);
});

/**
 * What a script logs when a tool starts its rules for testing in this
 * order, each as "before_test", or "testing:its name" for a test with one.
 * Each has five ticks, and `when I start` runs first.
 */
function tested(source: string, order: readonly string[]): string[] {
  const logs: string[] = [];
  let next: { word: string; name?: string } | undefined;
  const player = createScriptPlayer(splat, {
    sources: () => undefined,
    starts(turn) {
      if (turn.fresh) turn.fire("when_start");
    },
    events(turn) {
      if (!next) return;
      const { word, name } = next;
      next = undefined;
      turn.fire(word, (at) => turn.ruleArgs(at).text === name);
    },
  });
  player.log.listen(({ text }) => logs.push(text));
  const stage = player.stage([{ id: "Baker", owner, source }], {
    random: () => 0.5,
  });
  const run = (start?: typeof next) => {
    next = start;
    for (let tick = 0; tick < 5; tick += 1) stage.step();
  };
  run();
  for (const each of order) {
    const [word, name] = each.split(":");
    run({ word: word!, ...(name === undefined ? {} : { name }) });
  }
  return logs;
}

const ONE_TEST = [
  "before_testing",
  "before_test",
  "testing",
  "after_test",
  "after_testing",
];

test("a local in a rule for testing is all five rules', and stays between them", () => {
  assert.deepEqual(
    tested(
      [
        rule("when I start", "@m = 1"),
        rule("before testing", "local @made = 1"),
        rule("before test", "local @m = 5", 'log "before test @m, @made"'),
        rule("when testing", "@m = @m + 1", 'log "test @m, @made"'),
        rule("after test", 'log "after test @m"', "@m = nothing"),
        rule("after testing", 'log "after testing [@m] @made"'),
      ].join(""),
      ONE_TEST,
    ),
    ["before test 5, 1", "test 6, 1", "after test 6", "after testing [] 1"],
  );
});

test("no other rule sees what the rules for testing made local, and it changes no shared one", () => {
  assert.deepEqual(
    tested(
      [
        rule("when I start", "@m = 1"),
        rule("before test", "local @m = 5"),
        rule(
          "when testing",
          "@m = @m + 1",
          'broadcast "alarm"',
          'log "test @m"',
        ),
        rule('when "alarm"', 'log "alarm @m"', "@m = @m + 10"),
        rule("after test", 'log "after test @m, and shared @m"'),
      ].join(""),
      ONE_TEST,
    ),
    ["alarm 1", "test 6", "after test 6, and 11"],
  );
});

test("a function that a rule for testing calls doesn't see its locals", () => {
  assert.deepEqual(
    tested(
      [
        "learn peek\n  give back @m\nend\n",
        rule("when I start", "@m = 1"),
        rule("before test", "local @m = 5"),
        rule("when testing", "@seen = peek", 'log "test @m, peek @seen"'),
      ].join(""),
      ONE_TEST,
    ),
    ["test 5, peek 1"],
  );
});

test("a local of the rules for testing is carried from one test to the next", () => {
  assert.deepEqual(
    tested(
      [
        rule("before testing", "local @count = 0"),
        rule('when testing "one"', "@count = @count + 1", 'log "one @count"'),
        rule('when testing "two"', "@count = @count + 1", 'log "two @count"'),
        rule(
          "after testing",
          'log "after [@count], and shared [shared @count]"',
        ),
      ].join(""),
      ["before_testing", "testing:one", "testing:two", "after_testing"],
    ),
    ["one 1", "two 2", "after [2], and shared []"],
  );
});

test("local in a rule for testing has no problems, and gives a shared variable no type", () => {
  assert.deepEqual(
    problems(
      [
        rule("before test", "local @m = 5"),
        rule("when testing", "test if @m == 5"),
        rule("after test", "@m = nothing"),
        rule("when I start", '@m = "words"'),
      ].join(""),
    ),
    [],
  );
});
