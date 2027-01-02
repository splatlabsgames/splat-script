import assert from "node:assert/strict";
import test from "node:test";

import { formatScript, scriptRoles } from "../src/index";
import { SPEC_IDS, SPEC_OWNERS } from "./fixtures/spec-game";
import { playVillage, village } from "./support/village-player";

const starting = (body: string, before = "") =>
  `${before}when I start\n${body}\nend`;

/** What the log has after `when I start` and these steps, as the Baker's. */
const logs = (body: string, before = "", seconds = 1) =>
  playVillage(
    [{ who: "Baker", owner: "person", source: starting(body, before) }],
    seconds,
  ).map(({ text }) => text);

const problems = (source: string) =>
  village
    .parse(source, {
      owner: SPEC_OWNERS.person,
      ids: SPEC_IDS,
      variableTypes: [],
    })
    .problems.map(
      ({ code, line, severity }) => `${severity} ${code} on ${line}`,
    );
const wrong = (body: string) => problems(starting(body));

test("a record in two braces is a record", () => {
  assert.deepEqual(
    logs(
      [
        '  @baker = {{ name: "Alice", age: 23, met: no }}',
        '  log "(@baker.name) is (@baker.age): (@baker.met)"',
        "  @names = the names in @baker",
        '  log "@names"',
      ].join("\n"),
    ),
    ["Alice is 23: no", "name, age and met"],
  );
});

test("it goes over several lines, and holds lists and records", () => {
  assert.deepEqual(
    logs(
      [
        "  @room = {{",
        '    name: "Cellar",  # where it is',
        '    exits: ["up"],',
        '    "Mill door": {{ locked: yes, key: "brass" }},',
        "    end: 5,",
        "  }}",
        "  @n = the number of @room.exits",
        '  @door = @room."Mill door"',
        '  log "(@room.name) @n (@door.key) (@room.end)"',
      ].join("\n"),
    ),
    ["Cellar 1 brass 5"],
  );
});

test("a record with nothing in it, and records in a list", () => {
  assert.deepEqual(
    logs(
      [
        "  @none = {{}}",
        "  @n = the number of @none",
        '  @people = [{{ name: "Ann" }}, {{ name: "Bo" }}]',
        '  log "@n (@people.2.name)"',
      ].join("\n"),
    ),
    ["0 Bo"],
  );
});

test("a name keeps its capitals, and a value can be a sum or a variable", () => {
  assert.deepEqual(
    logs(
      [
        "  @base = 3",
        '  @who = "Ann"',
        "  @prices = {{ Bread: @base, Cake: @base + 5, by: @who }}",
        "  @names = the names in @prices",
        '  log "@names: (@prices.Cake) (@prices.by)"',
      ].join("\n"),
    ),
    ["Bread, Cake and by: 8 Ann"],
  );
});

test("words over several lines are a value in one", () => {
  assert.deepEqual(
    logs(
      [
        "  @sign = {{",
        '    says: """',
        "      Keep out.",
        '      Or "else".',
        '      """,',
        "    tall: 2,",
        "  }}",
        '  log "(@sign.says) (@sign.tall)"',
      ].join("\n"),
    ),
    ['Keep out.\nOr "else". 2'],
  );
});

test("it is a function's value, and is given back", () => {
  assert.deepEqual(
    logs(
      [
        '  @made = make with {{ name: "Ann" }}, ["a", "b"]',
        '  log "(@made.who) (@made.count)"',
      ].join("\n"),
      [
        "learn to make with @person, @tags",
        "  @n = the number of @tags",
        "  give back {{ who: @person.name, count: @n }}",
        "end",
        "",
      ].join("\n"),
    ),
    ["Ann 2"],
  );
});

test("what is wrong in one", () => {
  assert.deepEqual(wrong('  @r = {{ name "Alice" }}'), [
    "error record.needs-name on 2",
  ]);
  assert.deepEqual(wrong('  @r = {{ exits: "up", "down" }}'), [
    "error record.needs-name on 2",
  ]);
  assert.deepEqual(wrong("  @r = {{ a: 1, a: 2 }}"), [
    "error record.name-twice on 2",
  ]);
  assert.deepEqual(wrong("  @r = {{ who: {Baker} }}"), [
    "error record.no-things on 2",
  ]);
  assert.deepEqual(wrong("  @r = {{ done: true }}"), [
    "error written.yes-no on 2",
  ]);
  assert.equal(wrong("  @r = {{ a: 1")[0], "error strict.open-written on 2");
});

test("a thing's ID in one brace is still a thing", () => {
  assert.deepEqual(wrong("  @who = {Baker}"), []);
});

test("Format lays lists and records out, and changes no old list", () => {
  const source = starting(
    [
      "@room = {{",
      '      name: "Cellar",   # where',
      '  exits: ["up"],',
      "  # the door",
      '        "Mill door": {{ locked: yes ,key:"brass"}},',
      "    }}  # done",
      '      @v = ["a",   "b"]',
      '  @long = ["January", "February", "March", "April", "May", "June", "July"]',
      '@old = "a", "b"',
      "@e = {{}}",
      "@m = [[1,0],",
      " [0,1]]",
    ].join("\n"),
  );
  const formatted = formatScript(village, source, SPEC_OWNERS.person);
  assert.equal(
    formatted,
    starting(
      [
        "  @room = {{",
        '    name: "Cellar", # where',
        '    exits: ["up"],',
        "    # the door",
        '    "Mill door": {{ locked: yes, key: "brass" }},',
        "  }} # done",
        '  @v = ["a", "b"]',
        "  @long = [",
        '    "January",',
        '    "February",',
        '    "March",',
        '    "April",',
        '    "May",',
        '    "June",',
        '    "July",',
        "  ]",
        '  @old = "a", "b"',
        "  @e = {{}}",
        "  @m = [",
        "    [1, 0],",
        "    [0, 1],",
        "  ]",
      ].join("\n"),
    ),
  );
  assert.equal(formatScript(village, formatted, SPEC_OWNERS.person), formatted);
  // What it laid out reads as what was written.
  assert.deepEqual(problems(formatted), problems(source));
});

test("a record's names are colored as a property, and its values as they are", () => {
  const source = starting(
    [
      "  @room = {{",
      '    name: "Cellar", # where',
      "    open: yes, n: @count,",
      "  }}",
    ].join("\n"),
  );
  const roles = scriptRoles(village, source);
  const of = (line: number, word: string) =>
    roles[line]![source.split("\n")[line]!.indexOf(word)];
  assert.equal(of(2, "name"), "property");
  assert.equal(of(2, "Cellar"), "text");
  assert.equal(of(2, "# where"), "comment");
  assert.equal(of(3, "open"), "property");
  assert.equal(of(3, "yes"), "number");
  assert.equal(of(3, "@count"), "variable");
  assert.equal(of(1, "{{"), "plain");
  assert.equal(of(4, "}}"), "plain");
});

test("a thing a variable brings is left out, and the log says so", () => {
  assert.deepEqual(wrong("@r = {{ who: {Baker} }}"), [
    "error record.no-things on 2",
  ]);
  assert.deepEqual(
    logs(
      [
        "  @who = {Baker}",
        "  @r = {{ who: @who, n: 1 }}",
        "  @rows = [[@who], [1]]",
        '  log "(@r.n) (@r.who)"',
      ].join("\n"),
    ),
    [
      "A record can't hold {Baker}, so its name holds nothing. Keep its name in quotes instead",
      "A list in a list can't hold {Baker}, so it's left out. Keep its name in quotes instead",
      "1 ",
    ],
  );
});
