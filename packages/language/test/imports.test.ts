import assert from "node:assert/strict";
import test from "node:test";

import { createSplatScript, type ScriptSources } from "../src/index";
import {
  createScriptPlayer,
  type ScriptProgramWith,
  ScriptStopsGameError,
} from "../src/player/index";
import { SPEC_GAME, SPEC_OWNERS } from "./fixtures/spec-game";
import { village } from "./support/village-player";

const importing = createSplatScript(SPEC_GAME, { features: ["import"] });
const owner = SPEC_OWNERS.person;

/** The libraries of a test, by name. */
const from =
  (libraries: Readonly<Record<string, string>>): ScriptSources =>
  (name) =>
    libraries[name];

const read = (
  source: string,
  libraries: Readonly<Record<string, string>> = {},
) => importing.parse(source, { owner, sources: from(libraries) });
/** The problems of a script: "error import.circle on 1". */
const problems = (
  source: string,
  libraries: Readonly<Record<string, string>> = {},
) =>
  read(source, libraries).problems.map(
    ({ code, line, severity, stops }) =>
      `${severity} ${code} on ${line}${stops ? ", stops the game" : ""}`,
  );

const playerOf = (libraries: Readonly<Record<string, string>>) =>
  createScriptPlayer(importing, {
    sources: from(libraries),
    starts(turn) {
      if (turn.fresh) turn.fire("when_start");
    },
  });

/** What a script logs, played with these libraries. */
function logs(
  source: string,
  libraries: Readonly<Record<string, string>>,
  given?: ScriptProgramWith,
) {
  const player = playerOf(libraries);
  const lines: string[] = [];
  player.log.listen(({ text }) => lines.push(text));
  const stage = player.stage(
    [{ id: "Baker", owner, source, ...(given ? { given } : {}) }],
    { random: () => 0.5 },
  );
  for (let tick = 0; tick < 40; tick += 1) stage.step();
  return lines;
}

const says = (name: string, words: string) =>
  `learn to ${name}\n  log "${words}"\nend`;
const start = (...steps: string[]) =>
  `when I start\n${steps.map((step) => `  ${step}`).join("\n")}\nend`;

test("a script and a library, each with its own imports, run", () => {
  assert.deepEqual(
    logs(
      `import "treasure"
import "talk"

when I start
  @coins = reward with 10
  shout with "Found (@coins)"
end`,
      {
        treasure: `import "luck"

learn to reward with @level
  local @coins = 5
  give back @coins + (lucky number with @level)
end`,
        talk: `learn to shout with @what
  log "@what!"
end`,
        luck: `learn to lucky number with @most
  give back @most * 2
end`,
      },
    ),
    ["Found 25!"],
  );
});

test("which function wins: own, then family's, then imported, then shared", () => {
  const libraries = {
    lib: ["one", "two", "three", "four"]
      .map((name) => says(name, `${name} imported`))
      .join("\n\n"),
  };
  const shared = {
    owner: SPEC_OWNERS.village,
    source: ["three", "five"]
      .map((name) => says(name, `${name} shared`))
      .join("\n\n"),
  };
  assert.deepEqual(
    logs(
      `import "lib"\n\n${says("one", "one own")}\n\n${start("one", "two", "three", "four", "five")}`,
      libraries,
      {
        shared,
        family: ["one", "two"]
          .map((name) => says(name, `${name} family`))
          .join("\n\n"),
      },
    ),
    ["one own", "two family", "three imported", "four imported", "five shared"],
  );
});

test("a library's functions call its own, never the importing script's", () => {
  assert.deepEqual(
    logs(
      `import "lib"\n\n${says("helper", "the script's")}\n\n${start("do it", "helper")}`,
      {
        lib: `learn to do it\n  helper\nend\n\n${says("helper", "the library's")}`,
      },
    ),
    ["the library's", "the script's"],
  );
  // The script's own using the library's isn't a circle.
  assert.deepEqual(
    problems(
      `import "lib"\n\nlearn to helper\n  do it\nend\n\n${start("helper")}`,
      { lib: `learn to do it\n  helper\nend\n\n${says("helper", "it")}` },
    ),
    [],
  );
});

test("the shared script and a family can import too, for themselves", () => {
  const libraries = {
    a: says("from a", "a"),
    b: says("from b", "b"),
  };
  const given = {
    shared: {
      owner: SPEC_OWNERS.village,
      source: `import "a"\n\nlearn to use a\n  from a\nend`,
    },
    family: `import "b"\n\nlearn to use b\n  from b\nend`,
  };
  assert.deepEqual(logs(start("use a", "use b"), libraries, given), ["a", "b"]);
  // What they import isn't the script's.
  assert.deepEqual(logs(start("from a", "from b"), libraries, given), []);
});

test("a library's secret functions, and what it imports, stay its own", () => {
  const libraries = {
    lib: `import "deep"\n\nsecret learn to hide\n  log "x"\nend\n\n${says("show", "y")}`,
    deep: says("dig", "z"),
  };
  assert.deepEqual(
    problems(`import "lib"\n\n${start("show", "hide", "dig")}`, libraries),
    ["error call.shared-secret on 5", "error phrase.unknown-word on 6"],
  );
});

test("one function in two libraries is an error only when it's called", () => {
  const libraries = {
    a: `${says("greet", "a")}\n\n${says("only a", "only a")}`,
    b: says("greet", "b"),
  };
  const both = `import "a"\nimport "b"\n\n`;
  assert.deepEqual(problems(`${both}${start("only a")}`, libraries), []);
  const [problem] = read(`${both}${start("greet")}`, libraries).problems;
  assert.equal(problem?.code, "import.same-function");
  assert.deepEqual(problem.data, { name: "greet", first: "a", second: "b" });
  assert.equal(problem.stops, undefined);
  // The script's own settles it.
  assert.deepEqual(
    logs(`${both}${says("greet", "own")}\n\n${start("greet")}`, libraries),
    ["own"],
  );
});

test("a filter can come from a library", () => {
  assert.deepEqual(
    logs(`import "text"\n\n${start('@word = "hi" then loud', 'log "@word"')}`, {
      text: `learn the filter loud with @words
  give back "(@words)!"
end`,
    }),
    ["hi!"],
  );
});

test("an import that can't be loaded stops the game", () => {
  const stops = (code: string, line = 1) => [
    `error ${code} on ${line}, stops the game`,
  ];
  assert.deepEqual(problems('import "nope"'), stops("import.not-found"));
  assert.deepEqual(problems('import "a"', { a: 'import "a"' }), [
    ...stops("import.library-stops"),
  ]);
  assert.deepEqual(problems("import treasure"), stops("import.needs-name"));
  assert.deepEqual(problems("import"), stops("import.needs-name"));
  assert.deepEqual(problems('import ""'), stops("import.needs-name"));
  assert.deepEqual(
    problems('import "a", "b"', { a: "", b: "" }),
    stops("import.needs-name"),
  );
  assert.deepEqual(
    problems(`${says("x", "x")}\n\nimport "a"`, { a: "" }),
    stops("import.not-first", 5),
  );
  assert.deepEqual(
    problems(start('import "a"'), { a: "" }),
    stops("import.not-first", 2),
  );
  // Even in a script that is broken some other way.
  assert.deepEqual(problems('import "nope"\n\nwhen I start'), [
    "error strict.block.end on 3",
    ...stops("import.not-found"),
  ]);
});

test("a name with its ending is shown without it", () => {
  const [problem] = read('import "treasure.splatscript"', {
    treasure: "",
  }).problems;
  assert.equal(problem?.code, "import.has-ending");
  assert.equal(problem.suggestion, 'import "treasure"');
  assert.equal(problem.stops, "game");
});

test("a circle, and a problem further in, say where they are", () => {
  const circle = importing.stops(
    'import "a"',
    from({ a: 'import "b"', b: '# hi\nimport "a"' }),
  );
  assert.equal(circle.length, 1);
  assert.deepEqual(circle[0]!.data, {
    name: "a",
    library: "b",
    line: 2,
    why: 'These imports go round in a circle, so they would never finish: "a" imports "b" imports "a".',
  });
  const missing = importing.stops(
    'import "a"',
    from({ a: 'import "b"', b: 'import "c"' }),
  );
  assert.equal(
    missing[0]!.message,
    '"a" can\'t be imported because of line 1 of "b": I can\'t find "c" to import.',
  );
});

test("libraries that share one, many times over, are quick to read", () => {
  const libraries: Record<string, string> = { l0: says("last", "x") };
  for (let at = 1; at <= 40; at += 1) {
    libraries[`l${at}`] = `import "l${at - 1}"\nimport "m${at - 1}"`;
    libraries[`m${at - 1}`] = `import "l${at - 1}"`;
  }
  const began = Date.now();
  assert.deepEqual(problems('import "l40"', libraries), []);
  assert.deepEqual(logs(`import "l40"\n\n${start('log "ok"')}`, libraries), [
    "ok",
  ]);
  assert.ok(Date.now() - began < 5000);
});

test("warnings: imported twice, more than functions, an error inside", () => {
  assert.deepEqual(problems('import "a"\nimport "a"', { a: says("x", "x") }), [
    "warning import.twice on 2",
  ]);
  const rules = `my color = red\n\n${start('log "never"')}`;
  assert.deepEqual(problems('import "a"', { a: rules }), [
    "warning import.only-functions on 1",
  ]);
  assert.deepEqual(logs('import "a"', { a: rules }), []);
  assert.deepEqual(problems('import "a"', { a: "learn to x\n  juggle\nend" }), [
    "warning import.has-errors on 1",
  ]);
});

test("a game without the feature says it is off, and stops", () => {
  const parsed = village.parse('import "a"', { owner, sources: () => "" });
  assert.deepEqual(parsed.problems, [
    {
      line: 1,
      start: 0,
      end: 10,
      severity: "error",
      code: "feature.off",
      data: { feature: "import" },
      message: "This game has import turned off.",
      stops: "game",
    },
  ]);
  // Anywhere, even where it would never run.
  assert.equal(village.stops(start('import "a"')).length, 1);
  // Words that only look like one read as they always did.
  assert.deepEqual(village.stops(`# import "a"\n${start('log "import"')}`), []);
  const own = `${says("import goods", "in")}\n\n${start("import goods")}`;
  for (const splat of [village, importing])
    assert.deepEqual(splat.parse(own, { owner }).problems, []);
});

test("a stage isn't made when any script in it stops the game", () => {
  const player = playerOf({ lib: 'import "gone"' });
  const good = { id: "Baker", owner, source: start('log "hi"') };
  const bad = { id: "Miller", owner, source: 'import "lib"' };
  assert.throws(
    () => player.stage([good, bad]),
    (error) => {
      assert.ok(error instanceof ScriptStopsGameError);
      assert.deepEqual(
        error.scripts.map(({ id, problems: [first] }) => [id, first?.code]),
        [["Miller", "import.library-stops"]],
      );
      assert.match(
        error.message,
        /\{Miller\}, line 1: "lib" can't be imported/,
      );
      return true;
    },
  );
  // Through the scripts it is given, too.
  for (const given of [
    { family: 'import "gone"' },
    { shared: { owner: SPEC_OWNERS.village, source: 'import "gone"' } },
  ])
    assert.throws(
      () => player.stage([{ ...good, given }]),
      ScriptStopsGameError,
    );
  // Put on later, it changes nothing.
  const stage = player.stage([good]);
  assert.throws(() => stage.add({ ...bad, id: "Baker" }), ScriptStopsGameError);
  stage.step();
  assert.ok(stage.state("Baker"));
  // A game that steps its scripts itself is told, and nothing runs.
  const program = player.program(bad.source, owner);
  assert.equal(program.stops?.length, 1);
  assert.deepEqual([program.rules, program.setup], [[], []]);
});

test("editing a library makes a new program; without one the key is as before", () => {
  const program = (libraries: Record<string, string>, source: string) =>
    playerOf(libraries).program(source, owner);
  const source = `import "a"\n\n${start("x")}`;
  assert.notEqual(
    program({ a: says("x", "1") }, source).key,
    program({ a: says("x", "2") }, source).key,
  );
  assert.equal(
    program({}, start('log "x"')).key,
    createScriptPlayer(village).program(start('log "x"'), owner).key,
  );
});

test("turning a feature on takes what it needs, and a name there is", () => {
  assert.throws(() => createScriptPlayer(importing), /sources: the "import"/);
  assert.throws(
    () => createSplatScript(SPEC_GAME, { features: ["imports" as "import"] }),
    /no feature called "imports"\. It has: import, files, exit, window\./,
  );
  assert.deepEqual([...village.features], []);
});

test("a function told to someone is never a library's", () => {
  const parsed = importing.parse(`import "a"\n\n${start("{Baker} greet")}`, {
    owner,
    self: "Baker",
    ids: new Map([["baker", { id: "Baker", where: ["here"], owner }]]),
    sources: from({ a: says("greet", "x") }),
  });
  assert.ok(parsed.problems.some(({ severity }) => severity === "error"));
});

test("imports are laid out, colored and kept by blocks", () => {
  const source = `import "a"\nimport "b"\n\n${start('log "x"')}`;
  assert.equal(importing.format(source, owner).trim(), source);
  assert.equal(
    importing.blocks.write(importing.blocks.read(source, owner)),
    source,
  );
  const roles = importing.roles('import "a"')[0]!;
  assert.deepEqual([roles[0], roles[7]], ["learn", "text"]);
});
