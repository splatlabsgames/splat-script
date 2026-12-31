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
  // What doesn't start as a rule does is taken for a function's name.
  assert.deepEqual(problems(testing("@m = spy on I start")), [
    "error spy.no-function on 8",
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

test("a spy is started with trigger and its @variable, and is always waited for", () => {
  const spy = "@m = spy on when I start";
  assert.deepEqual(problems(testing(spy, "trigger @m and go")), [
    "error spy.trigger-alone on 9",
  ]);
  for (const after of ["3", "with", "with 3 and go", "to 3"])
    assert.deepEqual(
      problems(testing(spy, `trigger @m ${after}`)),
      ["error spy.trigger-alone on 9"],
      after,
    );
  // A trigger with a name is what it was, in a test too.
  assert.deepEqual(problems(testing('trigger "alarm" with 3')), []);
});

test("what a spy starts is given its values after with, as a trigger's are", () => {
  const { rules, problems: found } = read(
    testing(
      "@m = spy on when I start",
      "trigger @m with 3",
      'trigger @m with @count = 2, @words = "Hi"',
      "log trigger @m with 1 + 1",
    ),
  );
  assert.deepEqual(found, []);
  assert.deepEqual(rules[2]!.body.slice(1), [
    { type: "trigger", name: "", values: [3], spy: "m", line: 9 },
    {
      type: "trigger",
      name: "",
      values: [2, "Hi"],
      names: ["count", "words"],
      spy: "m",
      line: 10,
    },
    {
      type: "trigger",
      name: "",
      values: [{ math: "+", left: 1, right: 1 }],
      spy: "m",
      line: 11,
      log: "trigger @m with 1 + 1",
    },
  ]);
  assert.deepEqual(
    problems(
      testing("@m = spy on when I start", "trigger @m with @a = 1, @a = 2"),
    ),
    ["error call.value-twice on 9"],
  );
});

const PAY = rule("learn to pay with @price", "@coins = @coins - @price");
const GREET = rule("learn to greet the baker", "wave");

test("a spy can be on a function, named without its values", () => {
  const { rules, problems: found } = read(
    PAY +
      GREET +
      rule(
        "when testing",
        "@m = spy on pay",
        "local @n = spy on greet the baker",
        "trigger @m with 3",
        // A function the line uses for a value is still one.
        "@m.timeout = 2",
      ),
  );
  assert.deepEqual(found, []);
  assert.deepEqual(rules[0]!.body.slice(0, 2), [
    {
      type: "command",
      word: "set_spy",
      args: { variable: "m", learned: "pay", text: "pay" },
      line: 8,
    },
    {
      type: "command",
      word: "set_spy",
      // (The name is as the language reads it, without "the".)
      args: {
        variable: "n",
        learned: "greet baker",
        text: "greet baker",
        local: true,
      },
      line: 9,
    },
  ]);
});

test("a spy on a function names one the script has, and gives it no values", () => {
  const spied = (line: string) => problems(PAY + rule("when testing", line));
  assert.deepEqual(spied("@m = spy on bake"), ["error spy.no-function on 5"]);
  assert.deepEqual(spied("@m = spy on pay now"), [
    "error spy.no-function on 5",
  ]);
  // No built-in function either.
  assert.deepEqual(spied("@m = spy on the number of @list"), [
    "error spy.no-function on 5",
  ]);
  assert.deepEqual(spied("@m = spy on pay with 3"), [
    "error spy.function-values on 5",
  ]);
  assert.deepEqual(spied("@m = spy on pay with"), [
    "error spy.function-values on 5",
  ]);
  // The function may come after the test.
  assert.deepEqual(problems(rule("when testing", "@m = spy on pay") + PAY), []);
  // And only in the rules for testing, like a spy on a rule.
  assert.deepEqual(problems(PAY + rule("when I start", "@m = spy on pay")), [
    "error spy.outside-test on 5",
  ]);
});

test("a spy on a function is colored as what sets a @variable, then a function", () => {
  const line = "  @m = spy on greet the baker";
  const roles = scriptLineRoles(splat, line);
  const of = (words: string) => roles[line.indexOf(words)];
  assert.equal(roles.length, line.length);
  assert.deepEqual(
    [of("@m"), of("="), of("spy"), of("on")],
    ["variable", "set", "function", "function"],
  );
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
    game = splat,
    libraries = {},
  }: {
    who?: "person" | "village";
    seconds?: number;
    between?: (tick: number, fire: (event: string) => void) => void;
    /** Another game than the village. */
    game?: typeof splat;
    /** The libraries it can import, by name. */
    libraries?: Record<string, string>;
  } = {},
): { logs: string[]; tests: Tested[]; asked: string[] } {
  const logs: string[] = [];
  const tests: Tested[] = [];
  let next: { word: string; name?: string } | undefined;
  let fired: string[] = [];
  /** The questions the player was asked: nobody answers them. */
  const asked: string[] = [];
  const sources = (name: string) => libraries[name];
  const player = createScriptPlayer(game, {
    sources,
    steps: {
      // `ask "Tea?" with yes, no`: the answer picked goes in @picked.
      ask: {
        start: (turn, args) => void asked.push(turn.filledIn(args.text ?? "")),
        going: (turn, args) => turn.filledIn(args.text ?? "") !== "",
        asks: {
          // (With no words to ask, it asks nothing.)
          question: (turn, args) => turn.filledIn(args.text ?? "") || undefined,
          answer(turn, args, answer) {
            const at = (args.answers ?? []).findIndex(
              (each) => each.toLowerCase() === answer.toLowerCase(),
            );
            if (at < 0) return false;
            turn.setVariable(
              "picked",
              args.answerValues?.[at] ?? args.answers![at]!,
            );
            return true;
          },
        },
      },
    },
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
  // A script that can't be read would run as nothing, and pass for it.
  assert.deepEqual(
    game
      .parse(source, { owner: SPEC_OWNERS[who], sources })
      .problems.filter(({ severity }) => severity === "error")
      .map(({ code, line }) => `${code} on ${line}`),
    [],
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
  return { logs, tests, asked };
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

/** A function that asks, and gives back what was picked. */
const OFFER = rule(
  "learn to offer with @what",
  'ask "@what?" with yes, no',
  "give back @picked",
);

// A rule that asks twice, and keeps what was picked.
const TEA = rule(
  "when I start",
  'ask "Tea?" with yes, no',
  "@tea = @picked",
  'ask "Cake?" with yes, no',
  "@cake = @picked",
  'log "tea @tea, cake @cake"',
);

test("a question in a rule that is spied on takes the spy's next answer", () => {
  const { logs, asked } = tested(
    TEA +
      rule(
        "when testing",
        "@m = spy on when I start",
        "@left = the number of @m.answers",
        "@were = the number of @m.asked",
        'log "@left, @were"',
        '@m.answers = ["yes", "no", "yes"]',
        "trigger @m",
        "@left = the number of @m.answers",
        "@were = the number of @m.asked",
        'log "(@m.happy), (@m.asked.1), (@m.asked.2), @were, @left, (@m.answers.1)"',
      ),
    ["testing"],
  );
  assert.deepEqual(logs, [
    "0, 0",
    "tea yes, cake no",
    "yes, Tea?, Cake?, 2, 1, yes",
  ]);
  // Nobody was asked: the rule took no time over its questions.
  assert.deepEqual(asked, []);
});

test("the answers left are the next run's, and what was asked starts afresh", () => {
  const { logs } = tested(
    rule("when I start", 'ask "Tea?" with yes, no', 'log "tea @picked"') +
      rule(
        "when testing",
        "@m = spy on when I start",
        '@m.answers = ["yes", "no"]',
        "trigger @m",
        "trigger @m",
        "@were = the number of @m.asked",
        'log "(@m.happy), @were"',
        "trigger @m",
        "@were = the number of @m.asked",
        'log "(@m.happy), (@m.error), @were"',
      ),
    ["testing"],
  );
  assert.equal(SCRIPT_SPY_ERRORS.unanswered, "No answer");
  assert.deepEqual(logs, [
    "tea yes",
    "tea no",
    "yes, 1",
    // Stopped at its question, which still counts as asked.
    "no, No answer, 1",
  ]);
});

test("an answer the game won't take stops the rule, and says so", () => {
  const { logs, asked } = tested(
    TEA +
      rule(
        "when testing",
        "@m = spy on when I start",
        '@m.answers = ["yes", "maybe", "no"]',
        "trigger @m",
        "@left = the number of @m.answers",
        'log "(@m.happy), (@m.error), (@m.asked.2), @left, @tea"',
      ),
    ["testing"],
  );
  assert.equal(SCRIPT_SPY_ERRORS.refused, "Wrong answer");
  // The answer it wouldn't take is used up like any other.
  assert.deepEqual(logs, ["no, Wrong answer, Cake?, 1, yes"]);
  assert.deepEqual(asked, []);
});

test("an answer is words, and a number or a yes or no counts as its words", () => {
  const { logs } = tested(
    rule(
      "when I start",
      'ask "How many?" with "1", "2"',
      'log "picked @picked"',
    ) +
      rule('when "tea"', 'ask "Tea?" with yes, no', 'log "picked @picked"') +
      rule(
        "when testing",
        "@m = spy on when I start",
        "@m.answers = [2]",
        "trigger @m",
        '@n = spy on when "tea"',
        "@n.answers = [no]",
        "trigger @n",
        'log "(@m.happy), (@n.happy)"',
      ),
    ["testing"],
  );
  assert.deepEqual(logs, ["picked 2", "picked no", "yes, yes"]);
});

test("a step with nothing to ask runs as it does, and takes no answer", () => {
  const { logs, asked } = tested(
    rule("when I start", 'ask "@unset" with yes, no', 'log "went on"') +
      rule(
        "when testing",
        "@m = spy on when I start",
        '@m.answers = ["yes"]',
        "trigger @m",
        "@left = the number of @m.answers",
        "@were = the number of @m.asked",
        'log "(@m.happy), @left, @were"',
      ),
    ["testing"],
  );
  assert.deepEqual(logs, ["went on", "yes, 1, 0"]);
  // (The game was handed the step, as it is in a game.)
  assert.deepEqual(asked, [""]);
});

test("answers that are no list count as none", () => {
  const { logs } = tested(
    rule("when I start", 'ask "Tea?" with yes, no', 'log "never"') +
      rule(
        "when testing",
        "@m = spy on when I start",
        '@m.answers = "yes"',
        "trigger @m",
        'log "(@m.happy), (@m.error), (@m.answers)"',
      ),
    ["testing"],
  );
  assert.deepEqual(logs, ["no, No answer, yes"]);
});

test("a question outside a spy is the game's to ask, as it was", () => {
  const { logs, asked } = tested(
    rule("when I start", "wave") +
      rule(
        "when testing",
        "@m = spy on when I start",
        '@m.answers = ["yes"]',
        "trigger @m",
        // The test's own question: its spy's answers aren't for it.
        'ask "Tea?" with yes, no',
        'log "never"',
      ),
    ["testing"],
  );
  assert.deepEqual(logs, []);
  assert.deepEqual(asked, ["Tea?"]);
});

test("the answers are also for the functions it uses, and a rule it waits for", () => {
  const { logs, asked } = tested(
    OFFER +
      rule(
        "when I start",
        '@tea = offer with "Tea"',
        'trigger "cake"',
        'log "tea @tea, cake @cake"',
      ) +
      rule('when "cake"', '@cake = offer with "Cake"') +
      rule(
        "when testing",
        "@m = spy on when I start",
        '@m.answers = ["no", "yes"]',
        "trigger @m",
        "@left = the number of @m.answers",
        'log "(@m.happy), (@m.asked.1), (@m.asked.2), @left"',
      ),
    ["testing"],
  );
  assert.deepEqual(logs, ["tea no, cake yes", "yes, Tea?, Cake?, 0"]);
  assert.deepEqual(asked, []);
});

test("one at a time, a trigger's rule that it is paused for takes its answers, waited for or not", () => {
  const { logs, asked } = tested(
    rule("when I start", 'trigger "cake" and go', 'log "start done"') +
      rule('when "cake"', 'ask "Cake?" with yes, no', 'log "cake @picked"') +
      rule(
        "when testing",
        "@m = spy on when I start",
        '@m.answers = ["yes"]',
        "trigger @m",
        "@left = the number of @m.answers",
        'log "(@m.happy), (@m.asked.1), @left"',
      ),
    ["testing"],
    { seconds: 2 },
  );
  assert.deepEqual(logs, ["cake yes", "start done", "yes, Cake?, 0"]);
  assert.deepEqual(asked, []);
});

const SUM = rule(
  "learn to sum up with @a, @b",
  "test if @a != nothing",
  "give back @a + @b",
);

test("a spy on a function is a record too, and trigger fills in what it gave", () => {
  const { logs, tests } = tested(
    SUM +
      rule(
        "when testing",
        "@m = spy on sum up",
        'log "(@m.learned), (@m.rule), (@m.timeout), (@m.happy), (@m.gave)"',
        "trigger @m with 1, 2",
        "@n = the number of @m.tests",
        'log "(@m.learned), (@m.happy), (@m.error), (@m.gave), @n"',
        "trigger @m with @b = 5, @a = 10",
        'log "(@m.gave), (@m.tests.1.words)"',
        "@m.answers = [1]",
        'log "(@m.gave), (@m.answers.1)"',
      ),
    ["testing"],
  );
  assert.deepEqual(logs, [
    "sum up, , 10, no, ",
    "sum up, yes, , 3, 1",
    "15, @a != nothing",
    // What the test sets is kept, and what a run filled in too.
    "15, 1",
  ]);
  assert.deepEqual(
    tests.map(({ text, passed }) => [text, passed]),
    [
      ["@a != nothing", true],
      ["@a != nothing", true],
    ],
  );
});

test("a function that gives nothing back is happy, and gave nothing", () => {
  const { logs } = tested(
    rule("learn to count up", "@count = @count + 1") +
      rule("learn to leave early", "give back 7", 'log "never"') +
      rule(
        "when testing",
        "@count = 1",
        "@m = spy on count up",
        "trigger @m",
        "@none = whether @m.gave == nothing",
        'log "(@m.happy), @none, @count"',
        "@n = spy on leave early",
        "trigger @n",
        'log "(@n.happy), (@n.gave)"',
        // What a run gave isn't the next run's.
        '@n.learned = "count up"',
        "trigger @n",
        "@none = whether @n.gave == nothing",
        'log "(@n.happy), @none, @count"',
      ),
    ["testing"],
  );
  assert.deepEqual(logs, ["yes, yes, 2", "yes, 7", "yes, yes, 3"]);
});

test("values a function doesn't take start nothing, and the spy says so", () => {
  const { logs } = tested(
    rule("learn to sum up with @a, @b", 'log "ran"', "give back @a + @b") +
      rule(
        "when testing",
        "@m = spy on sum up",
        "trigger @m with 1, 2",
        "trigger @m with 1, 2, 3",
        'log "(@m.happy), (@m.error), (@m.gave)"',
        // A call gives each of its values, and so does a spy.
        "log trigger @m with 1",
        "trigger @m with @c = 3",
        'log "(@m.happy), (@m.error)"',
        '@m.learned = "sum down"',
        "trigger @m",
        'log "(@m.happy), (@m.error)"',
      ),
    ["testing"],
  );
  assert.equal(SCRIPT_SPY_ERRORS.values, "Wrong values");
  assert.equal(SCRIPT_SPY_ERRORS.unlearned, "No such function");
  assert.deepEqual(logs, [
    "ran",
    "no, Wrong values, ",
    "trigger @m with 1: skipped, wrong values",
    "no, Wrong values",
    "no, No such function",
  ]);
});

test("a function a library lends can be spied on", () => {
  const { logs } = tested(
    'import "maths"\n' +
      rule(
        "when testing",
        "@m = spy on double",
        "trigger @m with 4",
        'log "(@m.learned), (@m.happy), (@m.gave)"',
      ),
    ["testing"],
    {
      libraries: { maths: rule("learn to double with @n", "give back @n * 2") },
    },
  );
  assert.deepEqual(logs, ["double, yes, 8"]);
});

test("a function that is spied on is waited for, and stopped after its timeout", () => {
  const { logs } = tested(
    rule("learn to nap with @long", "wait @long seconds", "give back @long") +
      rule(
        "when testing",
        "@m = spy on nap",
        "@m.timeout = 2",
        'log "before"',
        "trigger @m with 1",
        'log "(@m.happy), (@m.gave)"',
        "log trigger @m with 3",
        "@none = whether @m.gave == nothing",
        'log "(@m.happy), (@m.error), @none"',
      ),
    ["testing"],
    { seconds: 5 },
  );
  assert.deepEqual(logs, [
    "before",
    "yes, 1",
    "trigger @m with 3: timed out after 2.1 seconds",
    "no, Timed out, yes",
  ]);
});

test("a function that is spied on sees the globals, and not what the tests made local", () => {
  const { logs } = tested(
    rule("learn to peek", 'log "sees @count and @mine"') +
      rule(
        "when testing",
        "@count = 3",
        'local @mine = "hidden"',
        "local @m = spy on peek",
        "trigger @m",
        'log "still @mine"',
      ),
    ["testing"],
  );
  assert.deepEqual(logs, ["sees 3 and ", "still hidden"]);
});

test("a function that asks takes its spy's answers", () => {
  const { logs, asked } = tested(
    OFFER +
      rule(
        "when testing",
        "@m = spy on offer",
        '@m.answers = ["no"]',
        'trigger @m with "Tea"',
        'log "(@m.happy), (@m.gave), (@m.asked.1)"',
        'log trigger @m with "Cake"',
        "@none = whether @m.gave == nothing",
        'log "(@m.happy), (@m.error), @none, (@m.asked.1)"',
      ),
    ["testing"],
  );
  assert.deepEqual(logs, [
    "yes, no, Tea?",
    'trigger @m with "Cake": no answer after 0 seconds',
    "no, No answer, yes, Cake?",
  ]);
  assert.deepEqual(asked, []);
});

test("a rule a trigger starts is given the spy's values as what the trigger brought", () => {
  const { logs } = tested(
    rule(
      'when "order"',
      "@first = trigger 1st value",
      "@count = trigger @count",
      "@words = trigger @words",
      'log "@first, @count, @words"',
    ) +
      rule("when I start", 'log "never"') +
      rule(
        "when testing",
        '@m = spy on when "order"',
        'trigger @m with 2, "buns"',
        'trigger @m with @count = 3, @words = "pies"',
        'log "(@m.happy)"',
        "@n = spy on when I start",
        "trigger @n with 1",
        'log "(@n.happy), (@n.error)"',
      ),
    ["testing"],
  );
  assert.deepEqual(logs, ["2, , ", "3, 3, pies", "yes", "no, Wrong values"]);
});

// The village, where anyone can ask: its rules run side by side.
const asking = createSplatScript({
  ...SPEC_GAME,
  words: SPEC_GAME.words.map((word) => {
    if (word.id !== "ask") return word;
    const { owners: _people, ...anyone } = word;
    return anyone;
  }),
}) as unknown as typeof splat;

test("side by side, the answers are for the run the spy started", () => {
  const source =
    OFFER +
    rule(
      "when the game starts",
      '@tea = offer with "Tea"',
      "wait 1 second",
      'ask "Cake?" with yes, no',
      'log "tea @tea, cake @picked"',
      // Another rule's run, beside this one: the game asks for it.
      'trigger "pie" and go',
    ) +
    rule('when "pie"', 'ask "More pie?" with yes, no', 'log "never"') +
    rule(
      "when testing",
      "@m = spy on when the game starts",
      '@m.answers = ["no", "yes", "no"]',
      "trigger @m",
      "@left = the number of @m.answers",
      'log "(@m.happy), (@m.asked.2), @left"',
      "@n = spy on offer",
      "@n.answers = @m.answers",
      'trigger @n with "Pie"',
      'log "(@n.happy), (@n.gave), (@n.asked.1)"',
      'trigger @n with "Pie"',
      'log "(@n.happy), (@n.error)"',
    );
  const { logs, asked } = tested(source, ["testing"], {
    who: "village",
    seconds: 4,
    game: asking,
  });
  assert.deepEqual(logs, [
    "tea no, cake yes",
    "yes, Cake?, 1",
    "yes, no, Pie?",
    "no, No answer",
  ]);
  assert.deepEqual(asked, ["More pie?"]);
});
