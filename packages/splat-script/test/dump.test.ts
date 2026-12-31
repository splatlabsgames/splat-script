import assert from "node:assert/strict";
import test from "node:test";

import {
  SCRIPT_WRAP_LETTERS,
  scriptPointer,
  type ScriptValue,
  scriptValueDumped,
} from "../src/index";
import { SPEC_IDS, SPEC_OWNERS } from "./fixtures/spec-game";
import { playVillage, village } from "./support/village-player";

const starting = (body: string, before = "") =>
  `${before}when I start\n${body}\nend`;

/** What the log has after `when I start` and these steps, as the Baker's. */
const logs = (body: string, before = "") =>
  playVillage(
    [{ who: "Baker", owner: "person", source: starting(body, before) }],
    1,
  ).map(({ text }) => text);

const problems = (source: string) =>
  village
    .parse(source, { owner: SPEC_OWNERS.person, ids: SPEC_IDS })
    .problems.map(
      ({ code, line, severity }) => `${severity} ${code} on ${line}`,
    );

test("dump writes each kind of value as a script writes it", () => {
  assert.deepEqual(
    logs(`@count = 3
@third = 1 / 3
@name = "Alice"
@met = yes
@who = {Baker}
dump @count
dump @third
dump -0.5
dump @name
dump @met
dump no
dump @never
dump nothing
dump @who
dump ""`),
    [
      "3",
      "0.333333",
      "-0.5",
      '"Alice"',
      "yes",
      "no",
      "nothing",
      "nothing",
      "{Baker}",
      '""',
    ],
  );
});

test("a list and a record that fit go on one line", () => {
  assert.deepEqual(
    logs(`@months = ["Jan", "Feb", "Mar"]
@grid = [[1, 0], [0, 1]]
@baker = {{ name: "Alice", age: 23, met: no }}
@people = [{{ name: "Ann" }}, {{ name: "Bo" }}]
dump @months
dump @grid
dump @baker
dump @people
dump []
dump {{}}`),
    [
      '["Jan", "Feb", "Mar"]',
      "[[1, 0], [0, 1]]",
      '{{ name: "Alice", age: 23, met: no }}',
      '[{{ name: "Ann" }}, {{ name: "Bo" }}]',
      "[]",
      "{{}}",
    ],
  );
});

test("a long list or record has a value to a line, as Format lays it out", () => {
  assert.deepEqual(
    logs(`@room = {{
  name: "Cellar",
  exits: ["up", "down"],
  "Mill door": {{ locked: yes, key: "brass" }},
}}
dump @room`),
    [
      `{{
  name: "Cellar",
  exits: ["up", "down"],
  "Mill door": {{ locked: yes, key: "brass" }},
}}`,
    ],
  );
  // Each one inside is laid out by the same rule.
  const row = {
    record: [
      ["name", "a".repeat(30)],
      ["note", "b".repeat(30)],
    ],
  } as const;
  assert.equal(
    scriptValueDumped({ record: [["rows", [row, { record: [["n", 1]] }]]] }),
    `{{
  rows: [
    {{
      name: "${"a".repeat(30)}",
      note: "${"b".repeat(30)}",
    }},
    {{ n: 1 }},
  ],
}}`,
  );
  // 60 letters fit on the line, and 61 don't.
  const fits = ["a".repeat(SCRIPT_WRAP_LETTERS - 4)];
  assert.equal(scriptValueDumped(fits), `["${fits[0]}"]`);
  assert.equal(scriptValueDumped([`${fits[0]}a`]), `[\n  "${fits[0]}a",\n]`);
});

test("a record's name is plain when it is one plain word", () => {
  assert.deepEqual(
    logs(`@x."Mill door" = 1
@x.plain_1 = 2
@x."" = 3
@x."a:b" = 4
@x.when = 5
dump @x`),
    ['{{ "Mill door": 1, plain_1: 2, "": 3, "a:b": 4, when: 5 }}'],
  );
});

test("words keep the backslashes a script needs to say the same", () => {
  assert.deepEqual(
    logs(String.raw`@q = "She said \"hi\" a\\b \@c \(@d) \shared @e bob@x.y (you)"
dump @q`),
    [String.raw`"She said \"hi\" a\\b \@c \(@d) \shared @e bob@x.y (you)"`],
  );
  // A bracket that would start code, were the words read again.
  assert.equal(
    scriptValueDumped("(@a) ({Baker}) (b)"),
    String.raw`"\(@a) \({Baker}) (b)"`,
  );
});

test("words with a line break go between the long marks", () => {
  const sign = `@sign = """
  Keep out.
    That means "you".
  """`;
  assert.deepEqual(logs(`${sign}\ndump @sign`), [
    `"""
  Keep out.
    That means "you".
  """`,
  ]);
  // One level further in than the line they open on, and what holds them
  // has a value to a line.
  assert.deepEqual(
    logs(
      `${sign}\n@room = {{ sign: @sign, n: 1 }}\ndump @room\n@all = [@sign, "b"]\ndump @all`,
    ),
    [
      `{{
  sign: """
    Keep out.
      That means "you".
    """,
  n: 1,
}}`,
      `[
  """
    Keep out.
      That means "you".
    """,
  "b",
]`,
    ],
  );
  // An empty line stays empty, and three quote marks are kept apart.
  assert.equal(
    scriptValueDumped('a\n\n"""b'),
    '"""\n  a\n\n  \\"\\"\\"b\n  """',
  );
});

test("what dump writes reads back as the same value", () => {
  const values: ScriptValue[] = [
    3,
    -0.5,
    "Alice",
    'She said "hi" \\ (you)',
    'Keep out.\n  That means "you".\n\nBye',
    true,
    false,
    null,
    [],
    { record: [] },
    ["Jan", "Feb"],
    [
      [1, 0],
      [0, 1],
    ],
    {
      record: [
        ["name", "Cellar"],
        ["exits", ["up", "down"]],
        [
          "Mill door",
          {
            record: [
              ["locked", true],
              ["sign", "a\nb"],
            ],
          },
        ],
        ["long", ["a".repeat(40), "b".repeat(40)]],
      ],
    },
  ];
  for (const value of values) {
    const written = scriptValueDumped(value, 1);
    assert.deepEqual(
      logs(`@v = ${written}\ndump @v`),
      [scriptValueDumped(value)],
      written,
    );
  }
});

test("dump takes any value: a path, a sum, a function, a filter", () => {
  assert.deepEqual(
    logs(
      `@room = {{ name: "Cellar", exits: ["up", "down"] }}
dump @room.exits
dump @room.exits.2
dump @room.nope
dump 1 + 2
dump (@room.exits.1) then upper case
dump the number of @room.exits
dump double with 4
dump my health
dump "a", "b"
dump "@room is (1 + 1)"`,
      "learn to double with @n\n  give back @n * 2\nend\n",
    ),
    [
      '["up", "down"]',
      '"down"',
      "nothing",
      "3",
      '"UP"',
      "2",
      "8",
      "100",
      '["a", "b"]',
      '"@room is (1 + 1)"',
    ],
  );
});

test("dump reads what another thing has: its variable and its property", () => {
  const baker = starting(`my @loaves = 5
secret my @recipe = "rye"`);
  const miller = `after 1 second
  dump {Baker}'s @loaves
  dump {Baker} @loaves
  dump {Baker}'s @loaves + 1
  dump {Baker}'s @recipe
  dump {Baker}'s health
  dump {Baker} health
end`;
  assert.deepEqual(
    playVillage(
      [
        { who: "Baker", owner: "person", source: baker },
        { who: "Miller", owner: "person", source: miller },
      ],
      2,
    ).map(({ text }) => text),
    ["5", "5", "6", "nothing", "100", "100"],
  );
});

test("a thing is its ID in curly brackets", () => {
  assert.equal(
    scriptValueDumped(scriptPointer("person", "baker", "Baker")),
    "{Baker}",
  );
  assert.equal(
    scriptValueDumped([
      scriptPointer("person", "a", "Slime King"),
      scriptPointer("door", "b", "Mill door"),
    ]),
    "[{Slime King}, {Mill door}]",
  );
});

test("dump needs a value, and a function can't have its name", () => {
  assert.deepEqual(problems(starting("dump")), ["error phrase.needs on 2"]);
  assert.deepEqual(problems("learn to dump the trash\n  wave\nend"), [
    "error learn.name-like-word on 1",
  ]);
  assert.deepEqual(problems(starting("@x = 1\ndump @x\nlog dump @x")), []);
});

test("a value too long to show is cut short, and the note says by how much", () => {
  const [note] = logs(`@big = "${"a".repeat(1000)}"
repeat 20 times
  add @big to @all
end
dump @all`);
  const lines = note!.split("\n");
  assert.equal(lines.at(-1), "… and 10123 more letters");
  assert.equal(lines.slice(0, -1).join("\n").length, 10000);
});
