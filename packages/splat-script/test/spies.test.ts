import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  formatScript,
  parseScript,
  scriptLineRoles,
  scriptRuleKey,
} from "../src/index";
import {
  createScriptPlayer,
  SCRIPT_SPY_ERRORS,
  SCRIPT_SPY_SECONDS,
} from "../src/player/index";
import { SPEC_GAME, SPEC_OWNERS } from "./fixtures/spec-game";

const splat = createSplatScript(SPEC_GAME, { features: ["import"] });
const owner = SPEC_OWNERS.person;

const read = (source: string) => splat.parse(source, { owner });
/** The problems of a script: "error spy.no-rule on 4". */
const problems = (source: string) =>
  read(source).problems.map(
    ({ code, line, severity }) => `${severity} ${code} on ${line}`,
  );
const rule = (first: string, ...steps: string[]) =>
  [first, ...steps.map((step) => `  ${step}`), "end", ""].join("\n");

const START = rule("when I start", "wave");
const ALARM = rule('when "alarm"', "wave");
/** A script with two rules to spy on, and a test with these steps. */
const testing = (...steps: string[]) =>
  START + ALARM + rule("when testing", ...steps);

test("a spy is a line that sets a @variable, and names a rule by its first line", () => {
  const { rules, problems: found } = read(
    testing("@m = spy on when I start", "trigger @m"),
  );
  assert.deepEqual(found, []);
  assert.deepEqual(rules[2]!.body, [
    {
      type: "command",
      word: "set_spy",
      args: {
        variable: "m",
        spies: scriptRuleKey(rules[0]!.event),
        text: "when I start",
      },
      line: 8,
    },
    { type: "trigger", name: "", values: [], spy: "m", line: 9 },
  ]);
});

test("the rule is read as a first line is, however it is spaced", () => {
  const { rules, problems: found } = read(
    testing('@m = spy on   when   "alarm"', "@n.one = spy on when  I  start"),
  );
  assert.deepEqual(found, []);
  assert.deepEqual(
    rules[2]!.body.map((step) => "args" in step && step.args.spies),
    [scriptRuleKey(rules[1]!.event), scriptRuleKey(rules[0]!.event)],
  );
});

test("a spy can be local, and logged", () => {
  const { rules, problems: found } = read(
    START +
      rule("before test", "local @m = spy on when I start") +
      rule("when testing", "log trigger @m", "test if @m.happy"),
  );
  assert.deepEqual(found, []);
  assert.deepEqual(rules[1]!.locals, ["m"]);
  assert.deepEqual(rules[2]!.body[0], {
    type: "trigger",
    name: "",
    values: [],
    spy: "m",
    line: 8,
    log: "trigger @m",
  });
});

test("a spy is only for the five rules for testing", () => {
  assert.deepEqual(problems(rule("when I start", "@m = spy on when I start")), [
    "error spy.outside-test on 2",
  ]);
  // Not in a function either, though a test may call it.
  assert.deepEqual(
    problems(
      rule("learn to set up", "@m = spy on when I start") +
        START +
        rule("when testing", "set up"),
    ),
    ["error spy.outside-test on 2"],
  );
  for (const first of [
    "before testing",
    "before test",
    "when testing",
    'when testing "greets"',
    "after test",
    "after testing",
  ])
    assert.deepEqual(
      problems(START + rule(first, "@m = spy on when I start", "trigger @m")),
      [],
      first,
    );
  // Outside them, "trigger" still wants a name.
  assert.deepEqual(problems(rule("when I start", "trigger @m")), [
    "error trigger.needs-name on 2",
  ]);
});

test("a spy is on a rule the script has, and not on a rule for testing", () => {
  assert.deepEqual(problems(testing("@m = spy")), [
    "error spy.needs-rule on 8",
  ]);
  assert.deepEqual(problems(testing("@m = spy on")), [
    "error spy.needs-rule on 8",
  ]);
  // "spy on" is the only way to write it.
  assert.deepEqual(problems(testing("@m = watch when I start")), [
    "error remember.how on 8",
  ]);
  // Both words are needed.
  assert.deepEqual(problems(testing("@m = spy when I start")), [
    "error spy.needs-rule on 8",
  ]);
  assert.deepEqual(problems(testing("@m = spy on I start")), [
    "error spy.needs-rule on 8",
  ]);
  assert.deepEqual(
    problems(testing("@m = spy on when the {Hero} talks to me")),
    ["error spy.no-rule on 8"],
  );
  assert.deepEqual(problems(testing('@m = spy on when "bell"')), [
    "error spy.no-rule on 8",
  ]);
  assert.deepEqual(problems(testing("@m = spy on when testing")), [
    "error spy.test-rule on 8",
  ]);
  assert.deepEqual(problems(testing("@m = spy on before test")), [
    "error spy.test-rule on 8",
  ]);
  // A first line that can't be read says so as it does on a rule.
  assert.deepEqual(problems(testing("@m = spy on when I stop")), [
    "error phrase.not-understood-meant on 8",
  ]);
  // The rule may come after the test.
  assert.deepEqual(
    problems(rule("when testing", "@m = spy on when I start") + START),
    [],
  );
});

test("a family's rule can be spied on by one of the family", () => {
  const family = parseScript(splat, START, owner, {
    scopes: { isFamily: true },
  });
  const source = rule("when testing", "@m = spy on when I start", "trigger @m");
  const found = parseScript(splat, source, owner, {
    scopes: {
      family: {
        name: "Bakers",
        words: family.words,
        rules: new Set(family.rules.map(({ event }) => scriptRuleKey(event))),
        variables: [],
      },
    },
  }).problems;
  assert.deepEqual(found, []);
});

test("a spy is started with trigger and its @variable, and nothing more", () => {
  const spy = "@m = spy on when I start";
  assert.deepEqual(problems(testing(spy, "trigger @m and go")), [
    "error spy.trigger-alone on 9",
  ]);
  assert.deepEqual(problems(testing(spy, "trigger @m with 3")), [
    "error spy.trigger-alone on 9",
  ]);
  // A trigger with a name is what it was, in a test too.
  assert.deepEqual(problems(testing('trigger "alarm" with 3')), []);
});

test("a spy's line is colored as what sets a @variable, then a rule's first line", () => {
  const line = '  local @m = spy on when "alarm"';
  const roles = scriptLineRoles(splat, line);
  const of = (words: string) => roles[line.indexOf(words)];
  assert.equal(roles.length, line.length);
  assert.deepEqual(
    [
      of("local"),
      of("@m"),
      of("="),
      of("spy"),
      of("on"),
      of("when"),
      of('"alarm"'),
    ],
    ["learn", "variable", "set", "function", "function", "event", "text"],
  );
  assert.equal(scriptLineRoles(splat, "trigger @m")[0], "step");
});

test("a spy's lines are laid out as other lines are", () => {
  assert.equal(
    formatScript(
      splat,
      "when I start\nwave\nend\nwhen testing\nlocal   @m  =  spy   on   when   I   start\n   trigger   @m\nend\n",
      owner,
    ),
    "when I start\n  wave\nend\n\nwhen testing\n  local @m = spy on when I start\n  trigger @m\nend",
  );
});

type Tested = { text: string; passed: boolean; seconds: number };

/**
 * What a script logs and tests when a tool starts its rules for testing in
 * this order, each as "before_test", or "testing:its name" for a test with
 * one. Each has as many seconds as `seconds` says, and `between` runs
 * before each tick, for what a game does meanwhile.
 */
function tested(
  source: string,
  order: readonly string[],
  {
    who = "person",
    seconds = 1,
    between,
  }: {
    who?: "person" | "village";
    seconds?: number;
    between?: (tick: number, fire: (event: string) => void) => void;
  } = {},
): { logs: string[]; tests: Tested[] } {
  const logs: string[] = [];
  const tests: Tested[] = [];
  let next: { word: string; name?: string } | undefined;
  let fired: string[] = [];
  const player = createScriptPlayer(splat, {
    sources: () => undefined,
    events(turn) {
      for (const event of fired) turn.fire(event);
      fired = [];
      if (!next) return;
      const { word, name } = next;
      next = undefined;
      turn.fire(word, (at) => turn.ruleArgs(at).text === name);
    },
  });
  player.log.listen(({ text }) => logs.push(text));
  player.tests.listen(({ text, passed, seconds: at }) =>
    tests.push({ text, passed, seconds: at }),
  );
  const stage = player.stage(
    [{ id: "Baker", owner: SPEC_OWNERS[who], source }],
    { random: () => 0.5 },
  );
  let tick = 0;
  const run = (start?: typeof next) => {
    next = start;
    for (let at = 0; at < seconds * 20; at += 1) {
      between?.(tick, (event) => fired.push(event));
      stage.step();
      tick += 1;
    }
  };
  run();
  for (const each of order) {
    const [word, name] = each.split(":");
    run({ word: word!, ...(name === undefined ? {} : { name }) });
  }
  return { logs, tests };
}

test("a spy is a record from its first line on, and trigger fills it in", () => {
  const { logs, tests } = tested(
    rule("when I start", "test if 1 == 1", 'test "sums" if 1 + 1 == 3') +
      rule(
        "when testing",
        "@m = spy on when I start",
        "@n = the number of @m.tests",
        'log "(@m.rule), (@m.timeout), (@m.happy), (@m.error), @n"',
        "trigger @m",
        "@n = the number of @m.tests",
        'log "(@m.rule), (@m.timeout), (@m.happy), (@m.error), @n"',
        "repeat for @test in @m.tests",
        '  log "(@test.words) on (@test.line): (@test.happy)"',
        "end",
        "test if @m.happy",
      ),
    ["testing"],
  );
  assert.equal(SCRIPT_SPY_SECONDS, 10);
  assert.deepEqual(logs, [
    "when I start, 10, no, , 0",
    "when I start, 10, yes, , 2",
    "1 == 1 on 2: yes",
    "sums on 3: no",
  ]);
  // The rule's own tests count as they would in a game, with the test's.
  assert.deepEqual(
    tests.map(({ text, passed }) => [text, passed]),
    [
      ["1 == 1", true],
      ["sums", false],
      ["@m.happy", true],
    ],
  );
});

test("the test waits for the rule, however long the rule waits", () => {
  const { logs } = tested(
    rule("when I start", 'log "started"', "wait 2 seconds", 'log "done"') +
      rule(
        "when testing",
        "@m = spy on when I start",
        'log "before"',
        "trigger @m",
        'log "after, (@m.happy)"',
      ),
    ["testing"],
    { seconds: 3 },
  );
  assert.deepEqual(logs, ["before", "started", "done", "after, yes"]);
});

test("a rule that runs longer than its timeout is stopped, and says so", () => {
  const forever = rule(
    'when "loop"',
    "test if 1 == 1",
    "repeat forever",
    "  wait 1 second",
    "end",
    'log "never"',
  );
  const { logs } = tested(
    forever +
      rule(
        "when testing",
        '@m = spy on when "loop"',
        "@m.timeout = 2",
        "trigger @m",
        "@n = the number of @m.tests",
        'log "(@m.happy), (@m.error), @n"',
        "trigger @m",
        'log "again, (@m.error)"',
      ),
    ["testing"],
    { seconds: 5 },
  );
  assert.equal(SCRIPT_SPY_ERRORS.long, "Timed out");
  assert.deepEqual(logs, ["no, Timed out, 1", "again, Timed out"]);
});

test("the timeout is the game's time, and a rule may take all of it", () => {
  const { logs } = tested(
    rule("when I start", "wait 2 seconds") +
      rule(
        "when testing",
        "@m = spy on when I start",
        "@m.timeout = 2",
        "trigger @m",
        'log "(@m.happy)"',
        "@m.timeout = 1.9",
        "trigger @m",
        'log "(@m.happy), (@m.error)"',
      ),
    ["testing"],
    { seconds: 5 },
  );
  assert.deepEqual(logs, ["yes", "no, Timed out"]);
});

test("a happy spy has no error, and a later run starts its tests afresh", () => {
  const { logs } = tested(
    rule(
      'when "loop"',
      "test if 1 == 1",
      "if @long",
      "  wait 5 seconds",
      "end",
    ) +
      rule(
        "when testing",
        '@m = spy on when "loop"',
        "@m.timeout = 1",
        "@long = yes",
        "trigger @m",
        "@n = the number of @m.tests",
        'log "(@m.happy), (@m.error), @n"',
        "@long = no",
        "trigger @m",
        "@n = the number of @m.tests",
        'log "(@m.happy), (@m.error), @n"',
      ),
    ["testing"],
    { seconds: 3 },
  );
  assert.deepEqual(logs, ["no, Timed out, 1", "yes, , 1"]);
});

test("a rule that is spied on sees the globals, and not what the tests made local", () => {
  const { logs } = tested(
    rule("when I start", 'log "rule: @count"', "@count = @count + 1") +
      rule("before test", "@count = 1", "local @m = spy on when I start") +
      rule(
        "when testing",
        "local @count = 50",
        "trigger @m",
        'log "test: @count, (@m.happy)"',
      ) +
      rule("after test", 'log "after: @count"', "@m = nothing"),
    ["before_test", "testing", "after_test"],
  );
  assert.deepEqual(logs, ["rule: 1", "test: 50, yes", "after: 50"]);
});

test("a spy made in before test is each test's own", () => {
  const { logs } = tested(
    rule("when I start", "test if 1 == 1") +
      rule("before test", "local @m = spy on when I start") +
      rule('when testing "one"', "trigger @m", 'log "one: (@m.happy)"') +
      rule('when testing "two"', 'log "two: (@m.happy)"'),
    ["before_test", "testing:one", "before_test", "testing:two"],
  );
  assert.deepEqual(logs, ["one: yes", "two: no"]);
});

test("two spies are two runs, each with its own tests", () => {
  const { logs } = tested(
    rule("when I start", "test if 1 == 1") +
      rule('when "alarm"', "test if 1 == 2", "test if 2 == 2") +
      rule(
        "when testing",
        "@start = spy on when I start",
        '@alarm = spy on when "alarm"',
        "trigger @start",
        "trigger @alarm",
        "@n1 = the number of @start.tests",
        "@n2 = the number of @alarm.tests",
        'log "@n1, @n2"',
        'log "(@alarm.tests.1.happy), (@alarm.tests.2.happy)"',
      ),
    ["testing"],
  );
  assert.deepEqual(logs, ["1, 2", "no, yes"]);
});

test("a rule that a spy starts can send triggers and call functions", () => {
  const { logs } = tested(
    rule("learn to check", "test if 1 == 1") +
      rule("when I start", "check", 'trigger "alarm"', 'log "start done"') +
      rule('when "alarm"', "test if 2 == 2", 'log "alarm"') +
      rule(
        "when testing",
        "@m = spy on when I start",
        "trigger @m",
        // Only what its own run came to: the alarm is another rule's.
        "@n = the number of @m.tests",
        'log "(@m.happy), @n"',
      ),
    ["testing"],
  );
  assert.deepEqual(logs, ["alarm", "start done", "yes, 1"]);
});

test("nothing comes with a rule that a spy starts", () => {
  const { logs } = tested(
    rule(
      'when "alarm"',
      "@count = trigger @count",
      "@first = trigger 1st value",
      "@none = whether @count == nothing and @first == nothing",
      'log "got @none"',
    ) + rule("when testing", '@m = spy on when "alarm"', "trigger @m"),
    ["testing"],
  );
  assert.deepEqual(logs, ["got yes"]);
});

test("trigger skips what is no spy, and a spy on no rule says so", () => {
  const { logs } = tested(
    START +
      rule(
        "when testing",
        "@m = 3",
        "log trigger @m",
        "@m = spy on when I start",
        '@m.rule = "when I stop"',
        "trigger @m",
        'log "(@m.happy), (@m.error)"',
      ),
    ["testing"],
  );
  assert.equal(SCRIPT_SPY_ERRORS.missing, "No such rule");
  assert.deepEqual(logs, [
    "trigger @m: skipped, @m holds no spy",
    "no, No such rule",
  ]);
});

test("a logged trigger says when the rule is done", () => {
  const { logs } = tested(
    rule("when I start", "wait 1 second") +
      rule("when testing", "@m = spy on when I start", "log trigger @m"),
    ["testing"],
    { seconds: 2 },
  );
  assert.deepEqual(logs, ["trigger @m: done after 1 second"]);
});

test("side by side, a rule that is spied on runs beside the test, which waits for it", () => {
  const source =
    rule(
      "when the game starts",
      'log "started"',
      "test if 1 == 1",
      "wait 1 second",
      'log "done"',
    ) +
    rule('when "loop"', "repeat forever", "  wait 1 second", "end") +
    rule(
      "when testing",
      "@m = spy on when the game starts",
      '@loop = spy on when "loop"',
      "@loop.timeout = 1",
      "trigger @m",
      "@n = the number of @m.tests",
      'log "(@m.happy), @n"',
      "trigger @loop",
      'log "(@loop.happy), (@loop.error)"',
    );
  const { logs } = tested(source, ["testing"], { who: "village", seconds: 4 });
  assert.deepEqual(logs, ["started", "done", "yes, 1", "no, Timed out"]);
});

test("side by side, a rule that is spied on that the game starts again was stopped", () => {
  const source =
    rule("when the game starts", "wait 2 seconds", 'log "done"') +
    rule(
      "when testing",
      "@m = spy on when the game starts",
      "trigger @m",
      'log "(@m.happy), (@m.error)"',
    );
  const { logs } = tested(source, ["testing"], {
    who: "village",
    seconds: 4,
    // (The test starts after the first four seconds, at tick 80.)
    between: (tick, fire) => tick === 90 && fire("when_game_starts"),
  });
  assert.equal(SCRIPT_SPY_ERRORS.stopped, "Stopped");
  assert.deepEqual(logs, ["no, Stopped", "done"]);
});
