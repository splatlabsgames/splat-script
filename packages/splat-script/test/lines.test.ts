import assert from "node:assert/strict";
import test from "node:test";

import {
  compareWords,
  createSplatScript,
  groupLines,
  isEndLine,
  isEventLine,
  isIfLine,
  isLearnLine,
  isLookLine,
  isRepeatLine,
  readScriptTree,
  scriptLogLead,
  scriptTreeLines,
  scriptTreeText,
  SHARED_VARIABLE,
} from "../src/index";

import { ROBOT_VOCABULARY } from "./fixtures/robot-vocabulary";

const robots = createSplatScript(ROBOT_VOCABULARY);

function lines(source: string) {
  const lexed = robots.lex(source);
  return groupLines(robots, lexed.tokens, lexed.lines);
}
const words = (source: string) =>
  lines(source).map((line) =>
    line.tokens.map((token) => ("value" in token ? token.value : token.type)),
  );

test("a script's tokens are grouped into its lines, without the small words", () => {
  assert.deepEqual(words("when I bump a shelf\n  beep 2 times  # twice"), [
    ["when", "i", "bump", "shelf"],
    ["beep", 2, "times"],
  ]);
  const [, second] = lines("when I power on\n  beep 2 times  # twice");
  assert.deepEqual(second.text, { text: "beep 2 times", start: 2, end: 14 });
  assert.equal(second.number, 2);
});

test('a deeper line under a "my" line that ends in a comma carries it on', () => {
  const [line, next] = lines("my lamp is red,\n  glow is 50%\nbeep");
  assert.deepEqual(
    line.tokens.map((token) => ("value" in token ? token.value : "")),
    ["my", "lamp", "is", "red", ",", "glow", "is", 50],
  );
  assert.deepEqual(Object.keys(line.continued ?? {}), ["2"]);
  assert.equal(next.number, 3);
});

test('"log" in front of a line is taken off, and remembered', () => {
  const [line] = lines("  log lift 1 metre");
  assert.equal(line.logged, true);
  assert.equal(line.loggedAt, 2);
  assert.equal(line.text.text, "lift 1 metre");
  assert.equal(scriptLogLead("log lift 1 metre"), 4);
  // The "log" step itself, with its words in quotes, isn't one.
  assert.equal(scriptLogLead('log "hello"'), 0);
  assert.equal(lines('log "hello"')[0].logged, undefined);
});

test('"shared @x" is one variable, and "greater than" is "more than"', () => {
  assert.deepEqual(words("shared @count is 3"), [
    [`${SHARED_VARIABLE}count`, "is", 3],
  ]);
  const [line] = lines("if @count is greater than 3");
  assert.deepEqual(
    compareWords(line.tokens).map((token) =>
      "value" in token ? token.value : "",
    ),
    ["if", "count", "is", "more", "than", 3],
  );
});

test("what kind of line each is", () => {
  const [when, repeat, end, check, learn, endIf] = lines(
    "when I power on\nrepeat 3 times\nend repeat\nif @count is 3\nlearn to dance\nend if",
  );
  assert.ok(isEventLine(when));
  assert.ok(isRepeatLine(repeat));
  assert.ok(isEndLine(end));
  assert.ok(isIfLine(check));
  assert.ok(isLearnLine(learn));
  assert.ok(isEndLine(endIf));
  assert.ok(!isEndLine(when));
});

test("a settings line is one of the game's own, by how its words start", () => {
  const look = (source: string) => isLookLine(robots, lines(source)[0]);
  assert.ok(look("my lamp is green"));
  // A @variable's first value is said the way the game's word says it.
  assert.ok(look("@orders begins as 3"));
  assert.ok(!look("@orders starts at 3"));
  // No robot setting starts with "I", or with an entity's ID.
  assert.ok(!look("I power on"));
  assert.ok(!look("{Dock} starting crates is 3"));
  const depot = createSplatScript({
    name: "depot",
    entities: [{ id: "Depot" }],
    words: [
      {
        id: "starting_crates",
        kind: "look",
        patterns: ["{Depot} starting crates is {count}"],
        example: "{Depot} starting crates is 3",
        help: "How many crates the depot opens with.",
      },
      {
        id: "idle",
        kind: "look",
        patterns: ["I am idle"],
        example: "I am idle",
        help: "Do nothing.",
      },
    ],
  });
  const depotLook = (source: string) => {
    const lexed = depot.lex(source);
    const [line] = groupLines(depot, lexed.tokens, lexed.lines);
    return isLookLine(depot, line);
  };
  assert.ok(depotLook("{Depot} starting crates is 3"));
  assert.ok(depotLook("{depot} starting crates is 3"));
  assert.ok(!depotLook("{Depot} closing crates is 3"));
  assert.ok(depotLook("I am idle"));
  assert.ok(!depotLook("I power on"));
});

const SCRIPT = `# What a lifter does
when I power on
  repeat 3 times
    beep
  end
  if @count is 3
    lift 1 metre
  else
    beep
  end

learn to dance
  beep 2 times
`;

test("a script's shape is a tree that writes back out exactly", () => {
  const tree = readScriptTree(robots, SCRIPT);
  assert.deepEqual(
    tree.body.map((node) => node.kind),
    ["note", "rule", "learn"],
  );
  const rule = tree.body[1];
  assert.ok(rule.kind === "rule");
  assert.deepEqual(
    rule.body.map((node) => node.kind),
    ["repeat", "if"],
  );
  assert.equal(scriptTreeText(tree), SCRIPT);
  assert.equal(
    [...scriptTreeLines(tree.body)].length,
    SCRIPT.trimEnd()
      .split("\n")
      .filter((line) => line.trim()).length,
  );
});

test("the last trees read are kept, each game its own", () => {
  const tree = readScriptTree(robots, SCRIPT);
  assert.equal(readScriptTree(robots, SCRIPT), tree);
  const other = createSplatScript(ROBOT_VOCABULARY);
  assert.notEqual(readScriptTree(other, SCRIPT), tree);
});
