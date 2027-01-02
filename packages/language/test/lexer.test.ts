import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  propertyVariable,
  readPropertyVariable,
  scriptPropertyShown,
  scriptVariableShown,
  scriptWhoOfId,
  theirVariable,
  messageOwnRead,
  messageWrittenSource,
  SCRIPT_PLAIN_WORD,
  messageValueOf,
  type ScriptToken,
} from "../src/index";
import { lexStrictScript } from "../src/lexer";

import { ROBOT_VOCABULARY } from "./fixtures/robot-vocabulary";

/** A game with no vocabulary at all: the language on its own. */
const plain = createSplatScript({ name: "plain" });
const robots = createSplatScript(ROBOT_VOCABULARY);

/** A line's tokens, each as its type and value, without where it is. */
function read(
  splat: { lex: typeof plain.lex },
  line: string,
): (string | number)[][] {
  return splat
    .lex(line)
    .tokens.filter(
      (token) => token.type !== "newline" && token.type !== "end-of-script",
    )
    .map((token: ScriptToken) =>
      "value" in token && typeof token.value !== "object"
        ? [token.type, token.value]
        : [token.type],
    );
}

test("the language reads words, numbers, quotes, @variables and IDs with no vocabulary", () => {
  assert.deepEqual(
    read(plain, 'Whenever @Count is 3 say "Hi there" to the {Old Well} # note'),
    [
      ["word", "when"],
      ["variable", "count"],
      ["word", "is"],
      ["number", 3],
      ["word", "say"],
      ["text", "Hi there"],
      ["word", "to"],
      ["id", "Old Well"],
    ],
  );
});

test("another's @variable and what a trigger brought are one value each", () => {
  assert.deepEqual(read(plain, "if {Guard}'s @coins is message @amount"), [
    ["word", "if"],
    ["variable", theirVariable("Guard", "coins")],
    ["word", "is"],
    ["variable", "message:amount"],
  ]);
  assert.deepEqual(read(plain, "log message 2nd value"), [
    ["word", "log"],
    ["variable", "message:#2"],
  ]);
  // Every game's triggers know their name and who sent them.
  assert.deepEqual(read(plain, "log sender name"), [
    ["word", "log"],
    ["variable", "message:.name"],
  ]);
});

test("a property is one value only where the game's vocabulary has it", () => {
  const battery = propertyVariable({ property: "battery", who: "me" });
  assert.deepEqual(read(robots, "if my battery is under 20"), [
    ["word", "if"],
    ["variable", battery],
    ["word", "is"],
    ["word", "under"],
    ["number", 20],
  ]);
  assert.deepEqual(read(plain, "if my battery is under 20"), [
    ["word", "if"],
    ["word", "my"],
    ["word", "battery"],
    ["word", "is"],
    ["word", "under"],
    ["number", 20],
  ]);
});

test("a property a step sets stays words where a line starts with it", () => {
  assert.deepEqual(read(robots, "my battery is 50"), [
    ["word", "my"],
    ["word", "battery"],
    ["word", "is"],
    ["number", 50],
  ]);
  // One that is given a value is a value there too.
  assert.deepEqual(read(robots, "my aisle is 4")[0], [
    "variable",
    propertyVariable({ property: "aisle", who: "me" }),
  ]);
});

test("whose a property is: mine, an entity's by its word or its ID, or a thing's", () => {
  const dock = propertyVariable({ property: "aisle", who: "dock" });
  for (const line of [
    "log the dock's aisle",
    "log dock aisle",
    "log {Dock}'s aisle",
    "log {dock} aisle",
  ])
    assert.deepEqual(read(robots, line)[1], ["variable", dock], line);
  const lexed = robots.lex("log {Bolt}'s aisle");
  assert.deepEqual(read(robots, "log {Bolt}'s aisle")[1], [
    "variable",
    propertyVariable({ property: "aisle", who: { id: "Bolt" } }),
  ]);
  // The ID inside it is still there to be checked; an entity's isn't.
  assert.deepEqual(
    lexed.placeIds.map((token) => (token.type === "id" ? token.value : "")),
    ["Bolt"],
  );
  assert.deepEqual(robots.lex("log {Dock}'s aisle").placeIds, []);
});

test("a property measured to a second thing", () => {
  const lexed = robots.lex("if my gap to {Shelf 3} is under 2");
  assert.deepEqual(read(robots, "if my gap to {Shelf 3} is under 2")[1], [
    "variable",
    propertyVariable({ property: "gap", who: "me", to: { id: "Shelf 3" } }),
  ]);
  assert.equal(lexed.placeIds.length, 1);
  assert.deepEqual(read(robots, "log {Bolt} gap from the dock")[1], [
    "variable",
    propertyVariable({
      property: "gap",
      who: { id: "Bolt" },
      to: "dock",
    }),
  ]);
  // Without the second thing it isn't that property.
  assert.deepEqual(read(robots, "log my gap"), [
    ["word", "log"],
    ["word", "my"],
    ["word", "gap"],
  ]);
});

test("a property only one entity has, and one led in by a word", () => {
  assert.deepEqual(read(robots, "log {Warehouse} stock list")[1], [
    "variable",
    propertyVariable({ property: "stock", who: { id: "Warehouse" } }),
  ]);
  assert.deepEqual(read(robots, "log {Bolt} stock list"), [
    ["word", "log"],
    ["id", "Bolt"],
    ["word", "stock"],
    ["word", "list"],
  ]);
  // The longest name that fits wins.
  assert.deepEqual(read(robots, "log factory top speed")[1], [
    "variable",
    propertyVariable({ property: "factory.top speed", who: "me" }),
  ]);
  assert.deepEqual(read(robots, "log factory speed")[1], [
    "variable",
    propertyVariable({ property: "factory.speed", who: "me" }),
  ]);
});

test("a step that names a property keeps it as words", () => {
  assert.deepEqual(read(robots, "then recharge my battery"), [
    ["word", "then"],
    ["word", "recharge"],
    ["word", "my"],
    ["word", "battery"],
  ]);
});

test("a game's own message values, written with a space or a hyphen", () => {
  for (const line of ["log message parcel size", "log message parcel-size"])
    assert.deepEqual(
      read(robots, line)[1],
      ["variable", "message:.parcel-size"],
      line,
    );
  assert.equal(messageOwnRead(robots, "Parcel Size"), ".parcel-size");
  assert.equal(messageOwnRead(plain, "parcel size"), undefined);
  // What stands in words in quotes: the message's after "message", who
  // sent it after "sender", and neither after the mark a backslash leaves.
  const written = new RegExp(messageWrittenSource(robots), "gi");
  assert.deepEqual(
    `message aisle, message parcel-size, sender name, sender aisle, ${SCRIPT_PLAIN_WORD}message aisle`.match(
      written,
    ),
    ["message aisle", "message parcel-size", "sender name"],
  );
  assert.deepEqual(read(robots, 'log "a \\message aisle"')[1], [
    "text",
    `a ${SCRIPT_PLAIN_WORD}message aisle`,
  ]);
  assert.deepEqual(messageValueOf(robots, "message:.parcel-size")?.choices, [
    "small",
    "big",
  ]);
  // In a game without it, the words stay words.
  assert.deepEqual(read(plain, "log message parcel size"), [
    ["word", "log"],
    ["word", "message"],
    ["word", "parcel"],
    ["word", "size"],
  ]);
});

test("a thing's parts are one ID where the game has parts", () => {
  assert.deepEqual(read(robots, "tell my {left arm} to wave")[1], [
    "id",
    "robot, left arm",
  ]);
  assert.deepEqual(read(robots, "tell my {Chassis} to wave")[1], [
    "id",
    "robot",
  ]);
  assert.deepEqual(read(robots, "tell {Bolt}'s {left arm} to wave")[1], [
    "id",
    "Bolt, left arm",
  ]);
  assert.deepEqual(read(plain, "tell my {left arm} to wave").slice(1, 3), [
    ["word", "my"],
    ["id", "left arm"],
  ]);
});

test("a problem has a code, its data, and the game's own words for it", () => {
  const [open] = plain.lex('say "hello').problems;
  assert.equal(open.code, "lex.open-quote");
  assert.equal(
    open.message,
    "I can't find the end of these words. Put a \" after them.",
  );
  assert.equal(open.suggestion, 'say "hello"');

  const [comma] = robots.lex("tell {Bolt, left arm} to wave").problems;
  assert.equal(comma.code, "lex.part-comma");
  assert.deepEqual(comma.data, { better: "{Bolt}'s {left arm}" });

  const loud = createSplatScript({
    name: "loud",
    messages: { "lex.open-quote": "CLOSE THE QUOTE!" },
  });
  assert.equal(loud.lex('say "hello').problems[0].message, "CLOSE THE QUOTE!");

  const [math] = plain.lex("@x is 2 +").problems;
  assert.equal(math.code, "math.sign-needs-value");
  assert.deepEqual(math.data, { sign: "+", example: "+ 2" });
});

test("a script that is too long is cut where the game says", () => {
  const long = Array.from({ length: 45 }, () => "wait").join("\n");
  const cut = robots.lex(long);
  assert.equal(cut.lines.length, 40);
  assert.equal(cut.problems[0].code, "lex.too-many-lines");
  assert.deepEqual(cut.problems[0].data, { max: 40 });
  assert.deepEqual(plain.lex(long).problems, []);
});

test("values are shown as a kid would write them", () => {
  const shown = (name: string) => scriptVariableShown(robots, name);
  assert.equal(shown("count"), "@count");
  assert.equal(shown("shared:count"), "shared @count");
  assert.equal(shown(theirVariable("Bolt", "count")), "{Bolt} @count");
  assert.equal(shown("message:#2"), "message 2nd value");
  assert.equal(shown("message:.parcel-size"), "message parcel-size");
  assert.equal(
    shown(propertyVariable({ property: "battery", who: "me" })),
    "my battery",
  );
  assert.equal(
    shown(propertyVariable({ property: "serial", who: "dock" })),
    "{Dock}'s serial number",
  );
  assert.equal(
    shown(propertyVariable({ property: "gap", who: "me", to: "dock" })),
    "my gap to {Dock}",
  );
  assert.equal(
    scriptPropertyShown(robots, {
      property: "stock",
      who: { id: "Warehouse" },
    }),
    "{Warehouse} stock list",
  );
  assert.equal(
    shown(propertyVariable({ property: "factory.top speed", who: "me" })),
    "factory top speed",
  );
});

test("a property's name is read back as it was made", () => {
  const value = {
    property: "gap",
    who: { id: "Bolt" },
    to: "dock",
  } as const;
  assert.deepEqual(readPropertyVariable(propertyVariable(value)), value);
  assert.equal(readPropertyVariable("count"), undefined);
  assert.equal(scriptWhoOfId(robots, "DOCK"), "dock");
  assert.deepEqual(scriptWhoOfId(robots, "Bolt"), { id: "Bolt" });
});

test("strict lexer keeps symbol operators contiguous and reports their spans", () => {
  const result = lexStrictScript("if @score != 5 and @lives <= 2");
  assert.deepEqual(
    result.tokens
      .filter(
        (token) => token.type !== "newline" && token.type !== "end-of-script",
      )
      .map((token) => [
        token.type,
        "value" in token ? token.value : undefined,
        token.start,
        token.end,
      ]),
    [
      ["word", "if", 0, 2],
      ["variable", "score", 3, 9],
      ["operator", "!=", 10, 12],
      ["number", 5, 13, 14],
      ["word", "and", 15, 18],
      ["variable", "lives", 19, 25],
      ["operator", "<=", 26, 28],
      ["number", 2, 29, 30],
    ],
  );
  assert.deepEqual(result.problems, []);
});

test("strict lexer rejects unsupported operator runs instead of translating them", () => {
  const result = lexStrictScript("if @ready !@armed or @score === 5");
  assert.deepEqual(
    result.problems.map((problem) => problem.code),
    ["strict.malformed-operator", "strict.malformed-operator"],
  );
  assert.deepEqual(
    result.tokens
      .filter((token) => token.type === "broken")
      .map((token) => [token.start, token.end]),
    [
      [10, 17],
      [28, 31],
    ],
  );
});

test("strict tokens preserve possessive properties and signed comparison operands", () => {
  const source = "if the {Hero}'s column>=-2";
  const read = lexStrictScript(source);
  assert.deepEqual(read.problems, []);
  assert.ok(
    read.tokens.some(
      (token) => token.type === "operator" && token.value === ">=",
    ),
  );
  assert.ok(
    read.tokens.some((token) => token.type === "number" && token.value === -2),
  );
});

test('words between """ marks are one text token, over their lines', () => {
  const source = [
    'say """',
    "  One. # not a note",
    '  "Two."',
    '  """, "green" # a note',
    'say "after"',
  ].join("\n");
  const tokens = plain
    .lex(source)
    .tokens.filter(
      (token) => token.type !== "newline" && token.type !== "end-of-script",
    )
    .map((token) => [
      token.type,
      "value" in token ? token.value : "",
      token.line,
      token.start,
      token.end,
    ]);
  assert.deepEqual(tokens, [
    ["word", "say", 1, 0, 3],
    ["text", 'One. # not a note\n"Two."', 1, 4, 7],
    ["word", ",", 4, 5, 6],
    ["text", "green", 4, 7, 14],
    ["word", "say", 5, 0, 3],
    ["text", "after", 5, 4, 11],
  ]);
  const strict = lexStrictScript(source);
  assert.deepEqual(strict.problems, []);
  assert.deepEqual(
    strict.tokens
      .filter((token) => token.type === "text")
      .map((token) => (token as { value: string }).value),
    ['One. # not a note\n"Two."', "green", "after"],
  );
});

test('words between """ marks that are never closed are a problem', () => {
  const source = 'say """One.\nsay "two"';
  assert.deepEqual(
    plain.lex(source).problems.map(({ code, line }) => [code, line]),
    [["lex.open-long-quote", 1]],
  );
  assert.deepEqual(
    lexStrictScript(source).problems.map(({ code, line }) => [code, line]),
    [["strict.open-long-quote", 1]],
  );
});
