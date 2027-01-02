import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  scriptFileNameProblem,
  scriptFileUses,
} from "../src/index";
import { readScriptJson, writeScriptJson } from "../src/json";
import {
  createScriptPlayer,
  type ScriptFiles,
  type ScriptPlayer,
  type ScriptStage,
  type ScriptStageSave,
} from "../src/player/index";
import { SPEC_GAME, SPEC_OWNERS } from "./fixtures/spec-game";

// JSON and text files (the "files" feature): what is in them, what they are
// called, and how a script waits for them.

const filing = createSplatScript(SPEC_GAME, { features: ["files"] });
const plain = createSplatScript(SPEC_GAME);
const owner = SPEC_OWNERS.person;
const LIMITS = { size: 100_000, number: { min: -1e12, max: 1e12 } };

const when = (...lines: string[]) =>
  ["when I start", ...lines.map((line) => `  ${line}`), "end"].join("\n");

const problems = (source: string, splat = filing) =>
  splat
    .parse(source, { owner })
    .problems.map(({ line, code }) => `${line} ${code}`);

/** Files in memory, and what was asked of them. */
function folder(given: Record<string, string> = {}) {
  const has = new Map(Object.entries(given));
  const asked: string[] = [];
  const files: ScriptFiles = {
    read({ name }) {
      asked.push(`read ${name}`);
      return { text: has.get(name) ?? null };
    },
    write({ name, text }) {
      asked.push(`write ${name}`);
      has.set(name, text);
      return { written: true };
    },
  };
  return { has, asked, files };
}

function makePlayer(files: ScriptFiles) {
  const player = createScriptPlayer(filing, {
    files,
    starts(turn) {
      if (turn.fresh) turn.fire("when_start");
    },
  });
  const lines: string[] = [];
  player.log.listen(({ text }) => lines.push(text));
  return { player, lines };
}

const stageOf = (
  player: ScriptPlayer,
  source: string,
  saved?: ScriptStageSave,
) =>
  player.stage([{ id: "Me", source, owner }], {
    random: () => 0.5,
    ...(saved ? { saved } : {}),
  });

function run(stage: ScriptStage, ticks: number) {
  for (let tick = 0; tick < ticks; tick += 1) stage.step();
}

/** Plays a script with these files, and gives what the log says. */
function play(source: string, files: ScriptFiles, ticks = 40): string[] {
  assert.deepEqual(problems(source), []);
  const { player, lines } = makePlayer(files);
  run(stageOf(player, source), ticks);
  return lines;
}

test("JSON read and written back holds the same values", () => {
  for (const value of [
    { Baker: { met: true, says: ["Hi", "Bye"] }, count: 3.25 },
    [1, "two", true, false, null, [3, [4]], { five: {} }, []],
    'say "hi"\n\ttab \\ é 👋',
    0,
    -12.5,
    true,
    null,
    {},
    [],
    { "": 1, "two words": 2, constructor: 3, __proto: 4, "10": 5, "2": 6 },
  ]) {
    const read = readScriptJson(JSON.stringify(value), LIMITS);
    assert.ok("value" in read, JSON.stringify(read));
    const written = writeScriptJson(read.value);
    assert.ok(written.endsWith("\n"));
    assert.deepEqual(JSON.parse(written), value);
    assert.deepEqual(readScriptJson(written, LIMITS), read);
  }
});

test("names stay in the order a JSON file has them", () => {
  const text = '{\n  "b": 1,\n  "10": 2,\n  "a": 3,\n  "2": 4\n}\n';
  const read = readScriptJson(text, LIMITS);
  assert.ok("value" in read);
  assert.equal(writeScriptJson(read.value), text);
});

test("what isn't JSON, or is past a limit, says why and where", () => {
  const why = (text: string) => {
    const read = readScriptJson(text, LIMITS);
    assert.ok("why" in read, text);
    return read;
  };
  assert.equal(why('{\n  "a": 1,\n  "b" 2\n}').line, 3);
  assert.equal(why('{\n  "a": 1,\n}').line, 3);
  for (const text of [
    "",
    "[1, 2",
    "[1] 2",
    "{a: 1}",
    "[01]",
    "[+1]",
    "[.5]",
    "NaN",
    "'a'",
    '"a\nb"',
    '"\\x"',
    "// note\n1",
    '{"a": 1, "a": 2}',
    "1e999",
    "[".repeat(100_000),
    `[${"1,".repeat(1000)}1]`,
    JSON.stringify("x".repeat(1001)),
    JSON.stringify(Array.from({ length: 200 }, () => "x".repeat(900))),
  ])
    assert.ok(why(text).why.length > 0, text.slice(0, 30));
});

test("a script reads, changes and writes a record", () => {
  const { has, files } = folder({
    "dialog.json": '{"Baker": {"met": false, "lines": ["Hi", "Bye"]}}',
  });
  const lines = play(
    when(
      '@dialog = the json of "progress.json"',
      "if @dialog == nothing",
      '  @dialog = the json of "dialog.json"',
      "end",
      'log "(@dialog.Baker.lines.2)"',
      "@dialog.Baker.met = yes",
      'write the json of @dialog to "progress.json"',
      '@again = the json of "progress.json"',
      'log "(@again.Baker.met)"',
    ),
    files,
  );
  assert.deepEqual(lines, ["Bye", "yes"]);
  assert.deepEqual(JSON.parse(has.get("progress.json")!), {
    Baker: { met: true, lines: ["Hi", "Bye"] },
  });
});

test("a list from JSON can hold anything, and is changed as it is", () => {
  const { has, files } = folder({ "a.json": '[1, "two", [3], null]' });
  play(
    when(
      '@list = the json of "a.json"',
      "add yes to @list",
      "@list.1 = nothing",
      "@list.3.1 = 4",
      'write the json of @list to "b.json"',
    ),
    files,
  );
  assert.deepEqual(JSON.parse(has.get("b.json")!), [
    null,
    "two",
    [4],
    null,
    true,
  ]);
});

test("a text file from Windows reads as one from Linux does", () => {
  const source = when(
    '@lines = the lines of "a.txt"',
    "@count = the number of @lines",
    'log "@count: (@lines.2), (@lines.4)"',
    '@text = the text of "a.txt"',
    'write the json of @text to "a.json"',
  );
  const seen = ["\n", "\r\n", "\r"].map((end) => {
    const { has, files } = folder({
      "a.txt": `\uFEFF${["one", "two", "", "four", ""].join(end)}`,
    });
    return [play(source, files), has.get("a.json")];
  });
  assert.deepEqual(seen[0], [["4: two, four"], '"one\\ntwo\\n\\nfour"\n']);
  assert.deepEqual(seen[1], seen[0]);
  assert.deepEqual(seen[2], seen[0]);
});

test("a text file's empty lines are kept, but not the end of its last", () => {
  const count = (text: string) =>
    play(
      when(
        '@lines = the lines of "a.txt"',
        "@count = the number of @lines",
        'log "@count"',
      ),
      folder({ "a.txt": text }).files,
    )[0];
  assert.deepEqual(["", "a", "a\n", "a\n\n", "\n"].map(count), [
    "0",
    "1",
    "1",
    "2",
    "1",
  ]);
});

test("no such file is nothing, and isn't a problem", () => {
  assert.deepEqual(
    play(
      when(
        '@a = the json of "a.json"',
        '@b = the text of "b.txt"',
        '@c = the lines of "c.txt"',
        "if @a == nothing and @b == nothing and @c == nothing",
        '  log "none"',
        "end",
      ),
      folder().files,
    ),
    ["none"],
  );
});

test("a file past a limit gives nothing, and the log says why", () => {
  const { files } = folder({
    "long.txt": "x".repeat(1001),
    "many.txt": "x\n".repeat(1001),
    "wide.txt": `a\n${"x".repeat(1001)}`,
    "big.txt": `${"x".repeat(900)}\n`.repeat(200),
  });
  const lines = play(
    when(
      '@a = the text of "long.txt"',
      '@b = the lines of "many.txt"',
      '@c = the lines of "wide.txt"',
      '@d = the lines of "big.txt"',
      "if @a == nothing and @b == nothing and @c == nothing and @d == nothing",
      '  log "none"',
      "end",
    ),
    files,
  );
  assert.equal(lines.length, 5);
  assert.match(lines[0]!, /^"long\.txt" can't be read: .*the lines of/);
  assert.match(lines[1]!, /1001 lines/);
  assert.match(lines[2]!, /line 2: it has 1001 letters/);
  assert.match(lines[3]!, /too big/);
  assert.equal(lines[4], "none");
});

test("a broken JSON file isn't written over until it reads well", () => {
  const { has, asked, files } = folder({ "save.json": '{\n  "a": 1,,\n}' });
  const source = when(
    '@save = the json of "save.json"',
    'write the json of 5 to "SAVE.json"',
    "wait 1 second",
    '@save = the json of "save.json"',
    'write the json of 6 to "save.json"',
  );
  const { player, lines } = makePlayer(files);
  const stage = stageOf(player, source);
  run(stage, 10);
  assert.match(lines[0]!, /^"save\.json" can't be read: line 2: /);
  assert.match(lines[1]!, /^"SAVE\.json" wasn't written: /);
  assert.deepEqual(asked, ["read save.json"]);
  // Nor by a saved game that goes on somewhere else.
  const elsewhere = makePlayer(files);
  const saved = JSON.parse(JSON.stringify(stage.save())) as ScriptStageSave;
  run(stageOf(elsewhere.player, source, saved), 40);
  assert.match(elsewhere.lines.at(-1)!, /wasn't written/);
  // Somebody mended it.
  has.set("save.json", "1");
  run(stage, 40);
  assert.equal(has.get("save.json"), "6\n");
});

test("a game can say why it won't read or write", () => {
  const lines = play(
    when(
      '@a = the json of "a.json"',
      'write the json of @a to "b.json"',
      'log "on"',
    ),
    {
      read: () => ({ problem: "it is locked" }),
      write: () => ({ problem: "the folder is full" }),
    },
  );
  assert.deepEqual(lines, [
    '"a.json" can\'t be read: it is locked. It gives nothing',
    '"b.json" wasn\'t written: the folder is full',
    "on",
  ]);
});

test("a rule waits for its file, and other scripts go on", () => {
  const ready: { answer?: { text: string } } = {};
  const tokens = new Set<string>();
  const { player, lines } = makePlayer({
    read({ token }) {
      tokens.add(token);
      return ready.answer;
    },
    write: () => undefined,
  });
  const stage = player.stage([
    {
      id: "Me",
      source: when(
        '@first = item 1 of (the lines of "a.txt")',
        'log "@first"',
        'write the json of 1 to "a.json"',
        'log "never"',
      ),
      owner,
    },
    { id: "Other", source: when("wait 1 second", 'log "other"'), owner },
  ]);
  run(stage, 30);
  assert.deepEqual(lines, ["other"]);
  assert.equal(stage.idle, false);
  ready.answer = { text: "one\ntwo" };
  run(stage, 30);
  assert.deepEqual(lines, ["other", "one"]);
  // It is the same one that is asked for each time.
  assert.equal(tokens.size, 1);
  assert.equal(stage.idle, false);
});

test("a file always takes a tick, however soon it is there", () => {
  const { player, lines } = makePlayer(folder({ "a.json": "1" }).files);
  const stage = stageOf(player, when('@a = the json of "a.json"', 'log "@a"'));
  stage.step();
  assert.deepEqual(lines, []);
  stage.step();
  assert.deepEqual(lines, ["1"]);
});

test("a game saved while it waits asks again when it goes on", () => {
  const source = when(
    '@a = the json of "a.json"',
    'write the json of @a to "b.json"',
    'log "(@a.b)"',
  );
  const waiting = makePlayer({ read: () => undefined, write: () => undefined });
  const stage = stageOf(waiting.player, source);
  run(stage, 5);
  const reading = JSON.parse(JSON.stringify(stage.save())) as ScriptStageSave;
  const { has, files } = folder({ "a.json": '{"b": 2}' });
  const half = makePlayer({ ...files, write: () => undefined });
  const next = stageOf(half.player, source, reading);
  run(next, 5);
  assert.deepEqual(half.lines, []);
  const writing = JSON.parse(JSON.stringify(next.save())) as ScriptStageSave;
  const last = makePlayer(files);
  run(stageOf(last.player, source, writing), 5);
  assert.deepEqual(last.lines, ["2"]);
  assert.deepEqual(JSON.parse(has.get("b.json")!), { b: 2 });
});

test("a rule put by for a trigger still gets its own file", () => {
  let ready = false;
  const { player, lines } = makePlayer({
    read: ({ name }) => (ready ? { text: name } : undefined),
    write: () => undefined,
  });
  const source = [
    when('@a = the text of "a.txt"', 'log "@a"'),
    'when "go"\n  @b = the text of "b.txt"\n  log "@b"\nend',
  ].join("\n\n");
  const stage = player.stage([
    { id: "Me", source, owner },
    { id: "Other", source: when('broadcast "go" and go'), owner },
  ]);
  run(stage, 5);
  ready = true;
  run(stage, 5);
  assert.deepEqual(lines, ["b.txt", "a.txt"]);
});

test("a setting's file is there before its script starts", () => {
  let ready = false;
  const { player, lines } = makePlayer({
    read({ name }) {
      if (name === "a.txt") return { text: "one\ntwo" };
      return ready ? { text: '{"b": 2}' } : undefined;
    },
    write: () => undefined,
  });
  const source = [
    'my @lines = the lines of "a.txt"',
    '@shared = the json of "a.json"',
    'my @again = the json of "a.json"',
    'my @none = the json of "none.json"',
    "",
    when('log "(@lines.2) (@shared.b) (@again.b)"'),
    "",
    'after 1 second\n  log "after"\nend',
  ].join("\n");
  assert.deepEqual(problems(source), []);
  const stage = stageOf(player, source);
  run(stage, 30);
  assert.deepEqual(lines, []);
  assert.equal(stage.idle, false);
  // Saved while it loads, it goes on loading.
  const saved = JSON.parse(JSON.stringify(stage.save())) as ScriptStageSave;
  ready = true;
  run(stage, 1);
  assert.deepEqual(lines, ["two 2 2"]);
  run(stage, 19);
  assert.equal(lines.length, 1);
  run(stage, 1);
  assert.deepEqual(lines, ["two 2 2", "after"]);
  const other = makePlayer(folder({ "a.txt": "1\n3", "a.json": "{}" }).files);
  run(stageOf(other.player, source, saved), 1);
  // What was read already is kept.
  assert.deepEqual(other.lines, ["two  "]);
});

test("a trigger that comes while a script loads is heard when it starts", () => {
  let ready = false;
  const { player, lines } = makePlayer({
    read: () => (ready ? { text: "x" } : undefined),
    write: () => undefined,
  });
  const stage = player.stage([
    {
      id: "Me",
      source: 'my @a = the text of "a.txt"\n\nwhen "go"\n  log "heard @a"\nend',
      owner,
    },
    { id: "Other", source: when('broadcast "go" and go'), owner },
  ]);
  run(stage, 5);
  ready = true;
  run(stage, 5);
  assert.deepEqual(lines, ["heard x"]);
});

test("a name that is worked out is checked when it is used", () => {
  const { asked, files } = folder({ "a/1.json": "1" });
  const lines = play(
    when(
      "@n = 1",
      '@a = the json of "a/@n.json"',
      'log "@a"',
      '@file = "../secret.json"',
      "@b = the json of @file",
      "@c = the json of @n",
      '@name = "x.txt"',
      'write the json of 1 to "@name"',
    ),
    files,
  );
  assert.deepEqual(asked, ["read a/1.json"]);
  assert.deepEqual(lines, [
    "1",
    "\"../secret.json\" can't be read: it can't be the name of a file here. It gives nothing",
    "1 can't be read: a file's name has to be words. It gives nothing",
    "\"x.txt\" wasn't written: its name doesn't end in .json",
  ]);
});

test("a name can't lead out of the game's folder, or to a tool's files", () => {
  for (const name of ["a.json", "town/b c.json", "Año.json", "a.b.json"])
    assert.equal(scriptFileNameProblem(name, "json"), undefined, name);
  for (const name of [
    "",
    "../a.json",
    "a/../b.json",
    "./a.json",
    "/a.json",
    "a//b.json",
    "a/",
    "C:/a.json",
    "a\\b.json",
    ".save.json",
    ".splat/config.json",
    "a/.b/c.json",
    "con.json",
    "a/LPT1.json",
    "a .json /b.json",
    "a\u0000.json",
    "a\n.json",
    "a?.json",
    "a.json.",
    `${"a".repeat(200)}.json`,
  ])
    assert.equal(scriptFileNameProblem(name, "json"), "name", name);
  assert.equal(scriptFileNameProblem("a.txt", "json"), "ending");
  assert.equal(scriptFileNameProblem("a.JSON", "json"), "ending");
  assert.equal(scriptFileNameProblem("a.json", "text"), "ending");
  assert.equal(scriptFileNameProblem("a.txt", "lines"), undefined);
});

test("slips with files say what to write", () => {
  const code = (line: string) => problems(when(line));
  assert.deepEqual(code('@a = the lines in "a.txt"'), ["2 file.says-of"]);
  assert.deepEqual(code("@a = the text in @b"), ["2 file.says-of"]);
  assert.deepEqual(code('@a = the json of "a.txt"'), ["2 file.needs-ending"]);
  assert.deepEqual(code('@a = the text of "../a.txt"'), ["2 file.bad-name"]);
  assert.deepEqual(code('write the text of @a to "a.txt"'), [
    "2 file.only-json",
  ]);
  assert.deepEqual(code('write the json of @a to "a.txt"'), [
    "2 file.needs-ending",
  ]);
  assert.deepEqual(code("write the json of @a to @b"), ["2 file.needs-quotes"]);
  for (const line of [
    "my @a = the json of @b",
    'my @a = the json of "@b.json"',
    'my @a = the lines of "a.txt" then reverse',
  ])
    assert.deepEqual(problems(line), ["1 file.needs-written-name"], line);
  assert.deepEqual(problems('my @a = the text in "a.txt"'), ["1 file.says-of"]);
  // Nothing else is taken for a file.
  assert.deepEqual(code('@a = the words in "the lines in a"'), []);
  assert.deepEqual(code("@a = the number of @lines"), []);
});

test("with files off, a script that uses them stops the game", () => {
  for (const source of [
    when('@a = the json of "a.json"'),
    when('@a = item 1 of (the lines of "a.txt")'),
    when("if (the text of @b) == nothing", '  log "x"', "end"),
    when('log "(@a + (the json of @b))"'),
    when('write the json of @a to "a.json"'),
    'my @a = the lines of "a.txt"',
  ]) {
    const found = plain.parse(source, { owner }).problems;
    assert.deepEqual(
      [...new Set(found.map(({ code }) => code))],
      ["feature.off"],
      source,
    );
    assert.ok(found.every(({ stops }) => stops === "game"));
    assert.equal(found[0]!.message, "This game has files turned off.");
    assert.equal(plain.stops(source).length > 0, true);
  }
  // A game without them reads its scripts as it always has.
  const own =
    "learn json of with @a\n  give back @a\nend\n\n" +
    when('@b = json of with "x"');
  assert.deepEqual(problems(own, plain), []);
  assert.deepEqual(problems(own)[0], "1 learn.name-builtin");
  assert.ok(!plain.words.some(({ id }) => id === "write_json"));
  assert.ok(filing.words.some(({ id }) => id === "write_json"));
});

test("turning files on takes a way to read and write them", () => {
  assert.throws(() => createScriptPlayer(filing), /files: the "files" feature/);
  createScriptPlayer(plain);
});

test("a tool can list the files a script uses", () => {
  const source = [
    'my @a = the lines of "a.txt"',
    when(
      '@b = the json of "@name.json"',
      'log "(@b + (the json of @c))"',
      'write the json of @b to "b.json"',
      '# the json of "no.json"',
    ),
  ].join("\n");
  assert.deepEqual(
    scriptFileUses(filing, source).map(({ does, as, name, line }) =>
      [line, does, as, name ?? "?"].join(" "),
    ),
    [
      "1 read lines a.txt",
      "3 read json ?",
      "4 read json ?",
      "5 write json b.json",
    ],
  );
});

test("lines with files keep their shape in a script laid out again", () => {
  const source = [
    'my @a = the lines of "a.txt"',
    "",
    when('@b = the json of "b.json"', 'write the json of @b to "c.json"'),
  ].join("\n");
  assert.equal(filing.format(source, owner).trim(), source);
  assert.equal(
    filing.blocks.write(filing.blocks.read(source, owner)).trim(),
    source,
  );
});
