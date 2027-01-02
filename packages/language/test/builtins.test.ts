import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  groupLines,
  isScriptTimeZone,
  phraseTokens,
  readScriptBuiltin,
  SCRIPT_BUILTINS,
  scriptBuiltinName,
  scriptBuiltinNameClash,
  scriptBuiltinOf,
  scriptBuiltinType,
  scriptBuiltinValue,
  scriptFilterWords,
  SCRIPT_LIST_MOST,
} from "../src/index";

import { ROBOT_VOCABULARY } from "./fixtures/robot-vocabulary";

const robots = createSplatScript(ROBOT_VOCABULARY);

/** The words after "@x =" read as a built-in function. */
function builtin(text: string, say?: Parameters<typeof readScriptBuiltin>[1]) {
  const lexed = robots.lex(text);
  const [line] = groupLines(robots, lexed.tokens, lexed.lines);
  return readScriptBuiltin(phraseTokens(robots, line.tokens), say);
}

const NOON = new Date("2026-03-04T12:30:00Z");

test("a built-in function is read with its values", () => {
  assert.deepEqual(builtin("day of week"), { id: "day_of_week", values: [] });
  assert.deepEqual(builtin("bigger of 3, 9, 4"), {
    id: "bigger",
    values: [3, 9, 4],
  });
  assert.deepEqual(builtin("@count rounded"), undefined);
  assert.equal(builtin("roll home"), undefined);
});

test("every built-in's example names it", () => {
  for (const word of SCRIPT_BUILTINS) {
    const name = scriptBuiltinName(word.id);
    assert.equal(scriptBuiltinOf(name), word.id, word.id);
    assert.deepEqual(scriptBuiltinType(name), word.type, word.id);
  }
  assert.equal(scriptBuiltinOf("count"), undefined);
});

test("a built-in written wrong says why, by code, in words a game can change", () => {
  const wrong = builtin("date 3");
  assert.ok(wrong && "error" in wrong);
  assert.equal(wrong.code, "builtin.takes-nothing");
  assert.equal(wrong.error, robots.message(wrong.code, wrong.data));
  const said = builtin("date 3", (code) => `<${code}>`);
  assert.ok(said && "error" in said);
  assert.equal(said.error, "<builtin.takes-nothing>");
  const two = builtin("bigger of 3");
  assert.ok(two && "error" in two);
  assert.equal(two.code, "builtin.needs-two");
});

test("the clock is read in the time zone given", () => {
  const at = (zone: string) => scriptBuiltinValue("hour", [], NOON, 0, zone);
  assert.equal(at("UTC"), 12);
  assert.equal(at("Asia/Tokyo"), 21);
  assert.equal(scriptBuiltinValue("date", [], NOON, 0, "UTC"), "4 March 2026");
  assert.equal(scriptBuiltinValue("day_of_week", [], NOON, 0, "UTC"), 3);
  assert.ok(isScriptTimeZone("Europe/London"));
  assert.ok(!isScriptTimeZone("Mars/Olympus"));
});

test("built-ins work out numbers and words", () => {
  const value = (
    id: Parameters<typeof scriptBuiltinValue>[0],
    ...values: (string | number)[]
  ) => scriptBuiltinValue(id, values, NOON, 0);
  assert.equal(value("bigger", 3, 9, 4), 9);
  assert.equal(value("smaller", 3, 9, 4), 3);
  assert.equal(value("remainder", 7, 3), 1);
  assert.equal(value("rounded", 2.5), 3);
  assert.equal(value("rounded_down", 2.9), 2);
  assert.equal(value("upper_case", "rusty"), "RUSTY");
  assert.equal(value("reverse", "abc"), "cba");
  assert.equal(value("letters", "rusty"), 5);
  // "replace "-" with "+" in "a-b-c"": what to find, what to put, and where.
  assert.equal(value("replace", "-", "+", "a-b-c"), "a+b+c");
});

test("the names in a record and the values in it are lists", () => {
  const prices = { record: [["bread", 2] as const, ["cake", "five"] as const] };
  const names = (value: Parameters<typeof scriptBuiltinValue>[1][number]) =>
    scriptBuiltinValue("names_in", [value], NOON, 0);
  const values = (value: Parameters<typeof scriptBuiltinValue>[1][number]) =>
    scriptBuiltinValue("values_in", [value], NOON, 0);
  assert.deepEqual(names(prices), ["bread", "cake"]);
  assert.deepEqual(values(prices), [2, "five"]);
  assert.deepEqual(names({ record: [] }), []);
  assert.deepEqual(values({ record: [] }), []);
  // Only a record has names. A list is its own values, and one value is one.
  assert.deepEqual(names(["a", "b"]), []);
  assert.deepEqual(names("bread"), []);
  assert.deepEqual(names(null), []);
  assert.deepEqual(values(["a", "b"]), ["a", "b"]);
  assert.deepEqual(values("bread"), ["bread"]);
  assert.deepEqual(values(null), []);
});

test("the words in some text are a list, split at the spaces", () => {
  const words = (value: string | number | null) =>
    scriptBuiltinValue("words_in", [value], NOON, 0);
  assert.deepEqual(words("take lamp"), ["take", "lamp"]);
  assert.deepEqual(words("  Hello,   old\nman. "), ["Hello,", "old", "man."]);
  assert.deepEqual(words(42), ["42"]);
  assert.deepEqual(words(""), []);
  assert.deepEqual(words("   "), []);
  assert.deepEqual(words(null), []);
  // Past what a list holds, the rest are left out.
  assert.deepEqual(
    words("a ".repeat(SCRIPT_LIST_MOST + 5)),
    Array(SCRIPT_LIST_MOST).fill("a"),
  );
});

test("a kid's function can't take a built-in's name", () => {
  assert.equal(scriptBuiltinNameClash("the date of launch"), "the date");
  assert.equal(scriptBuiltinNameClash("my own thing"), undefined);
  assert.ok(scriptFilterWords("upper case"));
  assert.ok(!scriptFilterWords("sideways"));
});
