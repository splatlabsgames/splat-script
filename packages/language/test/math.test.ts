import assert from "node:assert/strict";
import test from "node:test";

import {
  foldScriptMath,
  SCRIPT_MATH_MAX_DEPTH,
  scriptMathDividesByZero,
  scriptMathShown,
  scriptMathValue,
  scriptMathVariables,
  scriptTokenVariables,
  type ScriptLexProblem,
  type ScriptMath,
  type ScriptMathSide,
  type ScriptRawToken,
  type ScriptToken,
} from "../src/index";

const SIGNS = new Set(["+", "-", "*", "/", "(", ")", ","]);

/**
 * A line's raw tokens, as a lexer would hand them over: the parts are split
 * at spaces, so "( 2 + 3 ) * @count" is seven tokens.
 */
function raw(line: string): ScriptRawToken[] {
  let at = 0;
  return line.split(" ").map((part) => {
    const place = { line: 1, start: at, end: at + part.length };
    at += part.length + 1;
    if (SIGNS.has(part))
      return { ...place, type: "symbol", value: part } as ScriptRawToken;
    if (part.startsWith("@"))
      return { ...place, type: "variable", value: part.slice(1) };
    if (part.startsWith('"'))
      return { ...place, type: "text", value: part.slice(1, -1) };
    if (/^-?\d/.test(part))
      return {
        ...place,
        type: "number",
        value: Number.parseFloat(part),
        percent: part.endsWith("%"),
      };
    return {
      ...place,
      type: "word",
      value: part === "=" ? "is" : part,
      ...(part === "=" ? { binding: true as const } : {}),
    };
  });
}

function fold(line: string): {
  tokens: ScriptToken[];
  problems: ScriptLexProblem[];
} {
  const problems: ScriptLexProblem[] = [];
  return { tokens: foldScriptMath(raw(line), problems, "shared:"), problems };
}

/** The one sum a line folds to. */
function sumOf(line: string): ScriptMath {
  const { tokens, problems } = fold(line);
  assert.deepEqual(problems, []);
  assert.equal(tokens.length, 1, JSON.stringify(tokens));
  const [token] = tokens;
  assert.equal(token.type, "math");
  return (token as Extract<ScriptToken, { type: "math" }>).value;
}

function valueOf(math: ScriptMathSide, variables: Record<string, number> = {}) {
  return scriptMathValue(math, (value) =>
    "variable" in value ? (variables[value.variable] ?? 0) : 0,
  );
}

test("times and divide are done before plus and minus", () => {
  assert.equal(valueOf(sumOf("2 + 3 * 4")), 14);
  assert.equal(valueOf(sumOf("20 - 8 / 4")), 18);
  assert.equal(valueOf(sumOf("10 - 2 - 3")), 5);
});

test("brackets are done first", () => {
  assert.equal(valueOf(sumOf("( 2 + 3 ) * 4")), 20);
  assert.equal(valueOf(sumOf("( 2 + 2 ) / ( 1 + 1 )")), 2);
});

test("a sum reads its @variables when it's worked out", () => {
  const sum = sumOf("( @coins + 2 ) * 3");
  assert.deepEqual(scriptMathVariables(sum), ["coins"]);
  assert.equal(valueOf(sum, { coins: 4 }), 18);
  assert.equal(valueOf(sum, { coins: 0 }), 6);
});

test('a "shared @x" is named apart from a plain @x', () => {
  const sum = sumOf("shared @score + 1");
  assert.deepEqual(scriptMathVariables(sum), ["shared:score"]);
});

test('a number with its "-" stuck on still takes away', () => {
  assert.equal(valueOf(sumOf("@count -3"), { count: 10 }), 7);
  assert.equal(valueOf(sumOf("- @count + 1"), { count: 4 }), -3);
});

test("dividing by 0 gives 0, and says so", () => {
  const sum = sumOf("@count / 0");
  assert.equal(scriptMathDividesByZero(sum), true);
  assert.equal(scriptMathDividesByZero(sumOf("@count / 2")), false);
  let told = 0;
  const value = scriptMathValue(
    sum,
    () => 8,
    () => (told += 1),
  );
  assert.equal(value, 0);
  assert.equal(told, 1);
});

test("math that is one number is a number token", () => {
  const { tokens, problems } = fold("( 3 )");
  assert.deepEqual(problems, []);
  assert.deepEqual(tokens, [
    { type: "number", value: 3, percent: false, line: 1, start: 0, end: 5 },
  ]);
});

test("tokens with no math come back as they were, with structural commas", () => {
  const { tokens, problems } = fold("say @name , 5");
  assert.deepEqual(problems, []);
  assert.deepEqual(
    tokens.map((token) => token.type),
    ["word", "variable", "word", "number"],
  );
});

test("a function in brackets is kept as a group, for the parser", () => {
  const { tokens, problems } = fold("@x = ( double with 2 )");
  assert.deepEqual(problems, []);
  const group = tokens.at(-1);
  assert.equal(group?.type, "group");
  assert.deepEqual(
    (group as Extract<ScriptToken, { type: "group" }>).tokens.map((token) =>
      token.type === "word" || token.type === "number" ? token.value : "",
    ),
    ["double", "with", 2],
  );
});

test("a sum is shown as it would be written", () => {
  const show = (line: string) =>
    scriptMathShown(sumOf(line), (name) => `@${name}`);
  assert.equal(show("( @a + 1 ) * 2"), "(@a + 1) * 2");
  assert.equal(show("@a + 1 * 2"), "@a + 1 * 2");
  assert.equal(show("@a - ( @b - 1 )"), "@a - (@b - 1)");
});

test("the @variables in tokens are found in their math and brackets too", () => {
  const { tokens } = fold("@a = @b + ( @c * 2 )");
  assert.deepEqual(scriptTokenVariables(tokens), ["a", "b", "c"]);
});

test("math that can't be read is one problem, and breaks the line", () => {
  const cases: [string, RegExp][] = [
    ["@x = 2 + )", /needs a number or a @variable after it/],
    ["@x = 2 )", /has no "\(" before it/],
    ["@x = ( 2 + 3", /can't find the "\)"/],
    ['@x = "a" + 2', /Math is for numbers/],
    ["@x = 2 * 50%", /A % can't go in math/],
    ["@x = 2 + double", /put it in brackets/],
  ];
  for (const [line, message] of cases) {
    const { tokens, problems } = fold(line);
    assert.equal(problems.length, 1, line);
    assert.match(problems[0].message, message, line);
    assert.equal(problems[0].line, 1);
    assert.ok(problems[0].end >= problems[0].start, line);
    assert.equal(tokens.at(-1)?.type, "broken", line);
    assert.ok(
      tokens.every((token) => (token as ScriptRawToken).type !== "symbol"),
      line,
    );
  }
});

test("brackets can only go so deep", () => {
  const deep = SCRIPT_MATH_MAX_DEPTH + 1;
  const line = `${"( ".repeat(deep)}1${" )".repeat(deep)}`;
  const { problems } = fold(line);
  assert.equal(problems.length, 1);
  assert.match(problems[0].message, /too many brackets/);
  const fine = SCRIPT_MATH_MAX_DEPTH;
  assert.deepEqual(
    fold(`${"( ".repeat(fine)}1${" )".repeat(fine)}`).problems,
    [],
  );
});
