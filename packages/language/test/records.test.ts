import assert from "node:assert/strict";
import test from "node:test";

import {
  isScriptRecord,
  pathVariable,
  readPathVariable,
  SCRIPT_RECORD_DEPTH,
  SCRIPT_RECORD_MOST,
  type ScriptRecord,
  type ScriptValue,
  scriptInside,
  scriptToBlocks,
  scriptValueJson,
  scriptValuesCompare,
  scriptVariableId,
  scriptVariableShown,
  scriptWith,
  scriptWithout,
  variablesRead,
} from "../src/index";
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

test("a path says where to look, by name, @variable, words, place or sum", () => {
  assert.deepEqual(
    logs(`@people.Baker.met = yes
@who = "Baker"
@doors."Mill door".open = no
@months = "Jan", "Feb", "Mar"
@n = 2
log "(@people.Baker.met) (@people.@who.met) (@doors.\\"Mill door\\".open)"
log "(@months.2) (@months.@n) (@months.(@n + 1))"
@quest.giver = "Baker"
log "(@people.(@quest.giver).met)"`),
    ["yes yes no", "Feb Feb Mar", "yes"],
  );
});

test("a path said by itself is what is inside, as in brackets in quotes", () => {
  const owner = SPEC_OWNERS.person;
  const read = (step: string) => {
    const source = starting(step);
    // Looking at the blocks first changes nothing.
    scriptToBlocks(village, source, owner);
    const { rules, problems } = village.parse(source, { owner, ids: SPEC_IDS });
    assert.deepEqual(problems, []);
    return rules[0]!.body;
  };
  for (const path of [
    "@baker.hello",
    "@baker.@what",
    '@doors."Mill door"',
    "@months.(1 + 1)",
    "{Baker}'s @loaves.rye",
  ]) {
    const [value, say] = read(`say ${path}`);
    assert.ok(value?.type === "call" && say?.type === "command", path);
    assert.deepEqual(
      read(`say "(${path.replaceAll('"', '\\"')})"`),
      [value, say],
      path,
    );
  }
});

test("a path in quotes with no brackets gets a tip, and the line put right", () => {
  const tips = (body: string, before = "") =>
    village
      .parse(starting(body, before), { owner: SPEC_OWNERS.person })
      .problems.filter(({ code }) => code === "words.path-plain")
      .map(({ suggestion }) => suggestion);

  const record = '@baker.hello = "Hi"\n@who = "hello"\n';
  assert.deepEqual(tips(`${record}log "Baker: @baker.hello."`), [
    'log "Baker: (@baker.hello)."',
  ]);
  assert.deepEqual(tips(`${record}log "@baker.@who and @baker.hello"`), [
    'log "(@baker.@who) and @baker.hello"',
    'log "@baker.@who and (@baker.hello)"',
  ]);
  assert.deepEqual(tips('log "It is {Baker}\'s @loaves.rye"'), [
    'log "It is ({Baker}\'s @loaves.rye)"',
  ]);
  // What it holds isn't known: a function's own value.
  assert.deepEqual(
    tips("greet with 1", 'learn to greet with @one\n  log "@one.name"\nend\n'),
    ['log "(@one.name)"'],
  );
  const list = '@months = "Jan", "Feb"\n';
  assert.deepEqual(tips(`${list}log "@months.2"`), ['log "(@months.2)"']);

  for (const body of [
    `${record}log "(@baker.hello)"`,
    `${record}log "((@baker.hello))"`,
    `${record}log "I met @baker. Hello."`,
    `${record}log "\\@baker.hello"`,
    `${record}log "Hi" # "@baker.hello"`,
    `${record}@x = @baker.hello`,
    `${list}log "I like @months.And you?"`,
    '@name = "Ann"\nlog "Hi @name.Welcome!"',
    '@pounds = 3\nlog "It costs @pounds.50"',
    'log "Write to bob@splatlabs.games"',
    'log "It is in @file.json"',
    'log "shared @people.Baker"',
  ])
    assert.deepEqual(tips(body), [], body);
  assert.deepEqual(tips('log "@coins.Well"', "my @coins = 3\n"), []);
});

test("a path goes wherever a variable can", () => {
  assert.deepEqual(
    logs(`@b.count = @b.count + 2
@b.big = whether @b.count > 1
@b.roll = a random number from 4 to 4
if @b.big and @b.count == 2 and @b.roll > 3
  log "sums and checks"
end
add "a" to @b.words
add "b" to @b.words
remove "a" from @b.words
log "(@b.words)"
repeat for @word in @b.words
  log "for @word"
end
repeat (@b.count) times
  log "round"
end
shared @all.b = @b.count * 2
@size = the number of @b.words
@all = shared @all.b
log "@size @all"`),
    ["sums and checks", "b", "for b", "round", "round", "1 4"],
  );
});

test("without brackets a dot in quotes only ends the sentence", () => {
  assert.deepEqual(
    logs(`@name = "Ann"\nlog "I met @name."\nlog "I met @name.Hello"`),
    ["I met Ann.", "I met Ann.Hello"],
  );
});

test("a name is looked for as it is, and then without caring for capitals", () => {
  assert.deepEqual(
    logs(`@x.Lamp = 1
@x.LAMP = 2
@typed = " lamp "
log "(@x.@typed)"
@y."LAMP" = 1
@y.lamp = 2
log @y`),
    ["2", '@y is {"LAMP": 2}'],
  );
  const both: ScriptRecord = {
    record: [
      ["Lamp", 1],
      ["LAMP", 2],
    ],
  };
  assert.equal(scriptInside(both, "LAMP"), 2);
  assert.equal(scriptInside(both, " lamp "), 1);
  assert.equal(scriptInside(both, "door"), null);
});

test("any words can be a name, and none is special", () => {
  assert.deepEqual(
    logs(`@x."__proto__" = 1
@x.constructor = 2
@x."" = 3
@x.when = 4
@x.the = 5
log @x`),
    ['@x is {"__proto__": 1, "constructor": 2, "": 3, "when": 4, "the": 5}'],
  );
});

test("what is missing is made, and the log tells of a name beside others", () => {
  assert.deepEqual(
    logs(`@people.Baker.met = yes
@people.Bakr.met = no
log @people`),
    [
      'There was no "Bakr" in @people, so @people.Bakr.met made it',
      '@people is {"Baker": {"met": true}, "Bakr": {"met": false}}',
    ],
  );
});

test("a step that can't be done changes nothing, and the log says why", () => {
  assert.deepEqual(
    logs(`@n = 5
@n.a = 1
@none.2 = 1
@months = "Jan", "Feb"
@months.3 = "Mar"
@months.2 = 5
remove @months.9
@b.a = 1
remove @b.z
add 1 to @b
remove 1 from @b
set item 1 of @b to 3
@who = yes
@b.@who = 1
log "@n, @none, @months, (@b.a)"`),
    [
      "@n.a wasn't changed: 5 has nothing inside it",
      "@none.2 wasn't changed: there's nothing there to have a place 2",
      "@months.3 wasn't changed: there's no place 3 in a list of 2 values",
      "@months.2 wasn't changed: the list holds words, and 5 is a number",
      "@months.9 wasn't changed: there's no place 9 in a list of 2 values",
      '@b.z wasn\'t changed: it has no "z"',
      "@b holds a record, not a list, so it wasn't changed",
      "@b holds a record, not a list, so it wasn't changed",
      "@b holds a record, not a list, so it wasn't changed",
      "@b.@who wasn't changed: part of it isn't a name or a place",
      "5, , Jan and Feb, 1",
    ],
  );
});

test("nothing keeps the name, and remove takes it out", () => {
  assert.deepEqual(
    logs(`@b.a = 1
@b.c = 2
@b.a = nothing
log @b
if "a" is in @b
  log "still there"
end
remove @b.a
log @b
remove @b.c
if @b is empty
  log "empty"
end`),
    ['@b is {"a": null, "c": 2}', "still there", '@b is {"c": 2}', "empty"],
  );
});

test("a repeat goes through a record as it was when it started", () => {
  assert.deepEqual(
    logs(`@p.Bread = 3
@p.Cake = 8
repeat for @what, @price in @p
  log "@what costs @price"
  @p.Pie = 5
  remove @p.Cake
end
repeat for @price in @p
  log "@price"
end`),
    [
      "Bread costs 3",
      "Cake costs 8",
      '@p.Cake wasn\'t changed: it has no "Cake"',
      "3",
      "5",
    ],
  );
});

test("a record goes on through a wait in its repeat", () => {
  assert.deepEqual(
    logs(
      `@p.a = 1
@p.b = 2
repeat for @name, @value in @p
  wait 1 second
  log "@name @value"
end`,
      "",
      4,
    ),
    ["a 1", "b 2"],
  );
});

test("a record is copied, never shared", () => {
  assert.deepEqual(
    logs(
      `@people.Baker.met = no
@baker = @people.Baker
@baker.met = yes
log "(@people.Baker.met)"
@people.Baker = @baker
log "(@people.Baker.met)"
@people.self = @people
log @people
change with @baker
log "(@baker.met)"
@made = make
log "(@made.a.b)"`,
      `learn to change with @r
@r.met = "changed"
end

learn to make
local @r = empty record
@r.a.b = 2
give back @r
end

`,
    ),
    [
      "no",
      "yes",
      '@people is {"Baker": {"met": true}, "self": {"Baker": {"met": true}}}',
      "yes",
      "2",
    ],
  );
});

test("a list of records holds only records, each one value", () => {
  assert.deepEqual(
    logs(`@ann.name = "Ann"
@bo.name = "Bo"
@people = @ann, @bo
@people.2.name = "Bob"
add @ann to @people
add "Cy" to @people
@size = the number of @people
log "@size"
log @people
if @ann is in @people
  log "Ann is in"
end
remove @ann from @people
log "(@people.1.name)"`),
    [
      '@people holds records, and "Cy" is words, so nothing was added',
      "3",
      '@people is a list of 3: {"name": "Ann"}; {"name": "Bob"}; {"name": "Ann"}',
      "Ann is in",
      "Bob",
    ],
  );
});

test("a record can't hold a thing", () => {
  assert.deepEqual(wrong("@x.who = {Baker}"), ["error record.no-things on 2"]);
  assert.deepEqual(wrong("add {Baker} to @x.friends"), [
    "error record.no-things on 2",
  ]);
  assert.deepEqual(
    logs(`@a = {Baker}
@x.who = @a
@x.all = @a, @a
@x.@a = "the name"
log @x`),
    [
      "@x.who wasn't changed: a record can't hold {Baker}. Keep its name in quotes instead",
      "@x.all wasn't changed: a record can't hold {Baker}. Keep its name in quotes instead",
      '@x is {"Baker": "the name"}',
    ],
  );
});

test("records are the same with the same names and values, in any order", () => {
  const one: ScriptRecord = {
    record: [
      ["a", 1],
      ["b", { record: [["c", "Hi"]] }],
    ],
  };
  const other: ScriptRecord = {
    record: [
      ["B", { record: [["c", "hi"]] }],
      ["a", "1"],
    ],
  };
  assert.equal(scriptValuesCompare(one, "eq", other), true);
  assert.equal(scriptValuesCompare(one, "eq", { record: [["a", 1]] }), false);
  assert.equal(scriptValuesCompare(one, "eq", null), false);
  assert.equal(scriptValuesCompare(one, "gt", 0), false);
});

test("a record has a most names, and a most depth", () => {
  const full: ScriptRecord = {
    record: Array.from(
      { length: SCRIPT_RECORD_MOST },
      (_, at) => [`n${at}`, at] as const,
    ),
  };
  assert.ok("why" in scriptWith(full, ["more"], 1));
  assert.ok("value" in scriptWith(full, ["n5"], 1));

  const names = (length: number) =>
    Array.from({ length }, (_, at) => `deep${at}`);
  assert.ok("value" in scriptWith(null, names(SCRIPT_RECORD_DEPTH), 1));
  assert.ok("why" in scriptWith(null, names(SCRIPT_RECORD_DEPTH + 1), 1));
  assert.ok("why" in scriptWith(null, names(SCRIPT_RECORD_DEPTH), [1, 2]));
});

test("changing a value leaves the one before as it was", () => {
  const before: ScriptValue = {
    record: [["list", ["a", "b"]]],
  };
  const kept = structuredClone(before);
  const changed = scriptWith(before, ["list", 1], "z");
  assert.ok("value" in changed);
  assert.equal(scriptValueJson(changed.value), '{"list": ["z", "b"]}');
  const without = scriptWithout(before, ["list"]);
  assert.ok("value" in without && isScriptRecord(without.value));
  assert.deepEqual(before, kept);
});

test("a record too big to keep isn't kept, and isn't cut", () => {
  const written = logs(
    `@w = "${"x".repeat(100)}"
@w = "(@w)(@w)(@w)(@w)(@w)(@w)(@w)(@w)(@w)(@w)"
repeat for @i from 1 to 150
  @key = "n(@i)"
  @x.@key = @w
end
@size = the number of @x
log "@size"`,
    "",
    9,
  );
  assert.match(written[0]!, /^That's too much for @x: 100\d{3} letters/);
  assert.equal(written.at(-1), "99");
});

test("a path that is written wrong is an error", () => {
  assert.deepEqual(wrong("@x. = 3"), ["error strict.path-needs-name on 2"]);
  assert.deepEqual(wrong("@x.(double with 2) = 3"), [
    "error path.no-functions on 2",
  ]);
  assert.deepEqual(wrong("remove @x"), ["error remove.needs-path on 2"]);
  assert.deepEqual(wrong("@x = empty record of words"), [
    "error record.no-kind on 2",
  ]);
  assert.deepEqual(wrong('repeat for @a.b in @x\nlog "a"\nend'), [
    "error repeat.for-in-plain on 2",
  ]);
  assert.deepEqual(problems("my @x.y = 1"), ["error path.not-here on 1"]);
  assert.deepEqual(problems('learn to go with @a.b\nlog "x"\nend'), [
    "error learn.values-variables on 1",
  ]);
  assert.deepEqual(problems("learn to go\nlocal @a.b = 5\nend"), [
    "error local.not-plain on 2",
  ]);
});

test("the reader knows a record's kind, and says nothing of what is in it", () => {
  assert.deepEqual(
    wrong(`@b.name = "Ann"
@b.age = 5
@b.age = "five"
@size = the number of @b
repeat for @name, @value in @b
  log "@name @value"
end
if "name" is in @b
  log "yes"
end`),
    [],
  );
  assert.deepEqual(wrong("@b.name = 1\n@b = 5"), [
    "warning type.changes on 2",
    "warning type.changes on 3",
  ]);
  assert.deepEqual(wrong("@b.name = 1\n@c = item 1 of @b"), [
    "warning type.holds-not-list on 3",
  ]);
  // A place could be in either.
  assert.deepEqual(wrong('@m = "a", "b"\n@m.1 = "c"\n@n = 1\n@m.@n = "d"'), []);
});

test("a record's names and its values can each be had as a list", () => {
  assert.deepEqual(
    logs(`@prices.bread = 2
@prices.cake = 5
@prices."iced bun" = 3
@names = the names in @prices
@values = the values in @prices
log "@names"
log "@values"
@size = the number of @names
@last = item 3 of @names
@price = item 2 of @values
log "@size @last @price"
@shop.prices = @prices
@shop.open = yes
@top = the names in @shop
log "@top"
@inner = the names in @shop.prices
log "@inner"
@which = "prices"
@found = the values in @shop.@which
log "@found"
repeat for @name in @names
  log "@name"
end
if "cake" is in @names
  log "has cake"
end`),
    [
      "bread, cake and iced bun",
      "2, 5 and 3",
      "3 iced bun 5",
      "prices and open",
      "bread, cake and iced bun",
      "2, 5 and 3",
      "bread",
      "cake",
      "iced bun",
      "has cake",
    ],
  );
});

test("only a record has names, and a list is its own values", () => {
  assert.deepEqual(
    logs(`@months = "Jan", "Feb"
@none = the names in @months
@same = the values in @months
@one = the values in @size
@size = 4
@four = the values in @size
@empty = empty record
@no = the names in @empty
@never = the names in @unset
@a = the number of @none
@b = the number of @same
@c = the number of @one
@d = the number of @four
@e = the number of @no
@f = the number of @never
log "@a @b @c @d @e @f"`),
    ["0 2 0 1 0 0"],
  );
  assert.deepEqual(wrong('@m = "a", "b"\n@n = the names in @m'), [
    "warning type.no-names on 3",
  ]);
  assert.deepEqual(wrong("@m = 4\n@n = the values in @m"), [
    "warning type.no-values on 3",
  ]);
  assert.deepEqual(
    wrong(`@b.name = "Ann"
@m = "a", "b"
@x = the names in @b
@y = the values in @b
@z = the values in @m
@q = the names in @b.name`),
    [],
  );
});

test("the keys of a record are its names, and the note says so", () => {
  const found = village.parse(starting("@b.x = 1\n@n = the keys in @b"), {
    owner: SPEC_OWNERS.person,
    ids: SPEC_IDS,
    variableTypes: [],
  }).problems;
  assert.deepEqual(
    found.map(({ code, line, suggestion }) => [code, line, suggestion]),
    [["record.says-names", 3, "@n = the names in @b"]],
  );
  // A function of the script's own can still have the words.
  assert.deepEqual(
    problems(
      starting(
        "@n = keys in with 2",
        "learn keys in with @x\n  give back @x\nend\n",
      ),
    ),
    [],
  );
});

test("a misspelt variable is noticed in a path, and in its steps", () => {
  assert.deepEqual(wrong('@people.Baker = 1\nlog "(@peple.Baker)"'), [
    "warning variable.never-set on 3",
  ]);
  assert.deepEqual(wrong('@name = "Baker"\n@people.@nme = 1'), [
    "warning variable.never-set on 3",
  ]);
});

test("a path is one variable, whose name says all of it", () => {
  const { tokens } = village.lex('@people.@who."Mill door".2.(@n + 1).Met');
  const [token, next] = tokens;
  assert.equal(next?.type, "newline");
  assert.ok(token?.type === "variable");
  assert.equal(readPathVariable(token.value)?.base, "people");
  assert.equal(
    scriptVariableShown(village, token.value),
    '@people.@who."Mill door".2.(@n + 1).Met',
  );
  assert.deepEqual(variablesRead(token.value), ["people", "who", "n"]);
  assert.equal(
    pathVariable({ base: "a", steps: ["b"] }),
    pathVariable({ base: "a", steps: ["b"] }),
  );
  assert.equal(readPathVariable("people"), undefined);
});

test("a message shows a path as it is written", () => {
  const { problems: found } = village.parse(
    starting('@x.a = "b"\nmy hat = @x.a.(@n + 1)\n@l = 1\n@l attack'),
    { owner: SPEC_OWNERS.person, ids: SPEC_IDS, variableTypes: [] },
  );
  for (const { message } of found)
    assert.doesNotMatch(message, /path:|\uE011/, message);
  assert.equal(
    village.message("their.secret", {
      id: scriptVariableId(pathVariable({ base: "a", steps: ["b"] })),
      name: "coins",
    }),
    "@coins is a secret of @a.b's. Only its own script can use it.",
  );
});

test("all the names of a path are colored as a variable", () => {
  for (const [line, colored] of [
    ["@people.@who.met = yes", ["@people.@who.met"]],
    ['@doors."Mill door".health.2 = yes', ["@doors", ".health.2"]],
    ["@rows.(@n + 1).my.seen = yes", ["@rows", "@n", ".my.seen"]],
  ] as const) {
    const roles = village.roles(line)[0]!;
    const pieces = [...line]
      .map((letter, at) => (roles[at] === "variable" ? letter : "\n"))
      .join("")
      .split("\n")
      .filter(Boolean);
    assert.deepEqual(pieces, colored, line);
  }
});
