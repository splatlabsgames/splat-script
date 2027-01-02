import assert from "node:assert/strict";
import test from "node:test";

import { SPEC_OWNERS } from "./fixtures/spec-game";
import { playVillage, village } from "./support/village-player";

/** What a script's `log` lines write, played as the Baker's. */
const logs = (source: string, seconds = 3) =>
  playVillage([{ who: "Baker", owner: "person", source }], seconds).map(
    ({ text }) => text,
  );
const problems = (source: string) =>
  village
    .parse(source, { owner: SPEC_OWNERS.person })
    .problems.map(
      ({ code, line, severity }) => `${severity} ${code} on ${line}`,
    );

test("a local variable is its function's, and gone after it", () => {
  assert.deepEqual(
    logs(`learn to count up
  local @line = 5
  @line = @line + 1
  log "inside @line"
end

when I start
  @line = 1
  count up
  log "outside @line"
end`),
    ["inside 6", "outside 1"],
  );
});

test("a local variable starts afresh in each call", () => {
  assert.deepEqual(
    logs(`learn to look
  log "@line."
  local @line = "seen"
end

when I start
  look
  look
end`),
    [".", "."],
  );
});

test("a local line can read the variable it hides", () => {
  assert.deepEqual(
    logs(`learn to increase
  local @line = @line + 1
  log "inside @line"
end

when I start
  @line = 1
  increase
  increase
  log "outside @line"
end`),
    ["inside 2", "inside 2", "outside 1"],
  );
});

test("a function called from there doesn't see or change it", () => {
  assert.deepEqual(
    logs(`learn to change
  log "called @line"
  @line = 9
end

learn to begin
  local @line = 5
  change
  log "after @line"
end

when I start
  @line = 1
  begin
  log "outside @line"
end`),
    ["called 1", "after 5", "outside 9"],
  );
});

test("local goes in front of any line that gives a variable a value", () => {
  assert.deepEqual(
    logs(`learn to try
  local @list = "a", "b"
  add "c" to @list
  local @big = whether 3 > 2
  local @one = a random number from 4 to 4
  local @size = the number of @list
  log "@list, @big, @one, @size"
end

when I start
  try
  log "[@list@big@one@size]"
end`),
    ["a, b and c, yes, 4, 3", "[]"],
  );
});

test("a local made in a repeat is the function's, and outlives it", () => {
  assert.deepEqual(
    logs(`learn to go round
  repeat for @i from 1 to 3
    local @last = @i
  end
  log "@last"
end

when I start
  go round
  log "[@last]"
end`),
    ["3", "[]"],
  );
});

test("a local keeps its value while its function waits", () => {
  assert.deepEqual(
    logs(`learn to sit a bit
  local @line = 5
  wait 1 second
  log "@line"
end

when I start
  sit a bit
end`),
    ["5"],
  );
});

test("local only goes inside a function or a rule, on a plain variable", () => {
  const inside = (line: string) =>
    problems(`learn to try with @given
  repeat for @i from 1 to 2
    ${line}
  end
end`);
  assert.deepEqual(inside("local @x = 1"), []);
  assert.deepEqual(inside("log local @x = 1"), []);
  assert.deepEqual(inside("local @given = 1"), ["error local.taken on 3"]);
  assert.deepEqual(inside("local @i = 1"), ["error local.taken on 3"]);
  assert.deepEqual(inside("local shared @x = 1"), [
    "error local.not-plain on 3",
  ]);
  assert.deepEqual(inside("local my @x = 1"), ["error local.not-plain on 3"]);
  assert.deepEqual(inside("local @x"), ["error local.needs-set on 3"]);
  assert.deepEqual(problems("local @x = 1"), [
    "error local.outside-function on 1",
  ]);
  assert.deepEqual(problems("when I start\n  local @x = 1\nend"), []);
  const inRule = (line: string) =>
    problems(`when I start
  repeat for @i from 1 to 2
    ${line}
  end
end`);
  assert.deepEqual(inRule("local @x = 1"), []);
  assert.deepEqual(inRule("log local @x = 1"), []);
  assert.deepEqual(inRule("local @i = 1"), ["error local.taken on 3"]);
  assert.deepEqual(inRule("local my @x = 1"), ["error local.not-plain on 3"]);
  assert.deepEqual(inRule("local @x"), ["error local.needs-set on 3"]);
  assert.equal(
    village
      .parse(
        "when I start\n  repeat for @i from 1 to 2\n    local @i = 1\n  end\nend",
        {
          owner: SPEC_OWNERS.person,
        },
      )
      .problems[0]!.message.startsWith("@i already belongs to this rule."),
    true,
  );
  assert.deepEqual(inside("local @x is 1"), [
    "error strict.assignment.is on 3",
  ]);
});

test("a function can still have a name that starts with local", () => {
  assert.deepEqual(
    logs(`learn to local weather with @kind
  log "@kind"
end

when I start
  local weather with "rain"
end`),
    ["rain"],
  );
});

test("a local isn't one of the game's variables for the types", () => {
  const parsed = village.parse(
    `learn to try
  local @x = "words"
  give back @x
end`,
    { owner: SPEC_OWNERS.person, variableTypes: [] },
  );
  assert.deepEqual(parsed.problems, []);
  assert.deepEqual(parsed.words[0]!.locals, ["x"]);
});

test("local is colored like secret, and the line like any other", () => {
  const line = "local @x = 5";
  const roles = village.roles(line)[0]!;
  assert.equal(roles[0], "learn");
  assert.deepEqual(roles.slice(6), village.roles("@x = 5")[0]);
});

test("a local line is laid out and goes through blocks as it is written", () => {
  const source = `learn to try
  local @x = "a",
    "b"
  log "@x"
end`;
  const owner = SPEC_OWNERS.person;
  assert.deepEqual(problems(source), []);
  assert.equal(
    village.blocks.write(village.blocks.read(source, owner)),
    source,
  );
  assert.equal(
    village.format(source, owner).trim().includes("local @x ="),
    true,
  );
  const inRule = `when I start
  local @x = "a",
    "b"
  log "@x"
end`;
  assert.deepEqual(problems(inRule), []);
  assert.equal(
    village.blocks.write(village.blocks.read(inRule, owner)),
    inRule,
  );
  assert.equal(village.format(inRule, owner).trim(), inRule);
});

test("a local variable in a rule is the rule's, and gone after it", () => {
  assert.deepEqual(
    logs(`when I start
  @line = 1
  broadcast "alarm"
  log "after @line"
end

when "alarm"
  local @line = 5
  @line = @line + 1
  log "inside @line"
end`),
    ["inside 6", "after 1"],
  );
});

test("a rule's local starts afresh each time the rule starts", () => {
  assert.deepEqual(
    logs(`when I start
  broadcast "alarm"
  broadcast "alarm"
end

when "alarm"
  log "[@line]"
  local @line = "seen"
end`),
    ["[]", "[]"],
  );
});

test("a rule's local line can read the variable it hides", () => {
  assert.deepEqual(
    logs(`when I start
  @line = 1
  local @line = @line + 1
  log "@line, and shared @line"
end`),
    ["2, and 1"],
  );
});

test("a function the rule calls doesn't see or change the rule's local", () => {
  assert.deepEqual(
    logs(`learn to change
  log "called @line"
  @line = 9
end

when I start
  @line = 1
  local @line = 5
  change
  log "after @line, and shared @line"
end`),
    ["called 1", "after 5, and 9"],
  );
});

test("a rule's local made in a repeat outlives it, and a function's own is apart", () => {
  assert.deepEqual(
    logs(`learn to peek
  local @last = "mine"
  give back @last
end

when I start
  repeat for @i from 1 to 3
    local @last = @i
    @seen = peek
  end
  log "@last, @seen"
end`),
    ["3, mine"],
  );
});

test("a rule's local keeps its value while the rule waits", () => {
  assert.deepEqual(
    logs(`when I start
  local @line = 5
  wait 1 second
  log "@line"
end`),
    ["5"],
  );
});

test("a rule that takes over doesn't see the local of the rule it stopped", () => {
  assert.deepEqual(
    logs(
      `when I start
  local @line = 5
  wait 5 seconds
end

after 1 second
  log "[@line]"
end`,
      3,
    ),
    ["[]"],
  );
});

test("a local in a rule gives the shared variable no type", () => {
  assert.deepEqual(
    problems(`when I start
  local @line = 5
  log "@line"
end

when "alarm"
  @line = "words"
end`),
    [],
  );
});
