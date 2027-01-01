import assert from "node:assert/strict";
import test from "node:test";

import {
  addBranch,
  addWords,
  blockEndings,
  blockId,
  blockKind,
  blockSegments,
  blocksToScript,
  copyBlock,
  createSplatScript,
  dragKind,
  formatScript,
  groupLines,
  lexScript,
  moveBlock,
  movePlaces,
  numberSlot,
  readScriptPhrase,
  removeBlock,
  scriptEndsOf,
  scriptRoleRuns,
  scriptRoles,
  scriptToBlocks,
  scriptVariables,
  slotNumber,
  TOP,
  vocabularyData,
  vocabularyProblems,
  wordsKind,
  type ScriptBlock,
  type ScriptOwner,
  type ScriptProblem,
  type SplatScript,
} from "../src/index";

import {
  DEPOT_LIFTER,
  DEPOT_ROLLER,
  ROBOT_VOCABULARY,
} from "./fixtures/robot-vocabulary";

// What an editor does with a script, for a game that isn't Splat Labs:
// its colors, Format, and the script as blocks. All of it works from the
// vocabulary's data, with none of the game's own code.

const robots = createSplatScript(ROBOT_VOCABULARY);

/** A line's colored runs, "text=role", without its spaces. */
function runs(line: string, splat: SplatScript = robots): string[] {
  return scriptRoleRuns(splat, line)
    .filter((run) => run.role !== "plain")
    .map((run) => `${run.text}=${run.role}`);
}

/** The one block a line of script makes. */
function blockOf(text: string, owner: ScriptOwner = DEPOT_LIFTER): ScriptBlock {
  const [block] = scriptToBlocks(robots, text, owner).blocks;
  assert.ok(block);
  return block;
}

/** The step a line of script makes. */
function stepOf(text: string, owner?: ScriptOwner) {
  const block = blockOf(text, owner);
  assert.equal(block.kind, "step");
  return block as Extract<ScriptBlock, { kind: "step" }>;
}

const SCRIPT =
  '# my robot\nmy lamp = green\nwhen I power on\n  lift 1 metre\n  beep\n  my aisle = 3\n  my shelf = 2\n  beep 2 times\n  wait 2 seconds\n  if my battery < 20%\n    lift 2 metres\n  end\n  I duck and go\nend\nwhen "go"\n    fetch a "Small box"\nend';

test("a line's colors follow the game's words", () => {
  assert.deepEqual(runs("lift 3 metres"), [
    "lift=step",
    "3=number",
    "metres=number",
  ]);
  assert.deepEqual(runs("roll toward the {Dock} for 2 seconds"), [
    "roll=mode",
    "toward=mode",
    "the=id",
    "{Dock}=id",
    "for=option",
    "2=number",
    "seconds=number",
  ]);
  assert.deepEqual(runs("when I bump a shelf").at(0), "when=event");
  assert.deepEqual(runs("my lamp = green"), [
    "my=who",
    "lamp=property",
    "==set",
    "green=number",
  ]);
  assert.deepEqual(runs("if my battery < 20%"), [
    "if=block",
    "my=who",
    "battery=property",
    "<=comparison",
    "20%=number",
  ]);
  // The language's own words are every game's.
  assert.deepEqual(runs("wait 2 seconds"), [
    "wait=step",
    "2=number",
    "seconds=number",
  ]);
});

test("what sets a shared @variable is colored by the word that declares it", () => {
  // The robots write "begins as" where another game writes "starts at".
  assert.deepEqual(runs("@orders begins as 0"), [
    "@orders=variable",
    "begins=set",
    "as=set",
    "0=number",
  ]);
  assert.deepEqual(runs("begins as 5"), ["begins=set", "as=set", "5=number"]);
  // "starts" is no word of theirs: a function of the script's own.
  assert.deepEqual(runs("starts at 5").at(0), "starts=function");
});

test("a line led by an entity's ID is that word's own, not a telling", () => {
  // "{Warehouse} lock up" is a word; "{Rusty} beep" tells Rusty to beep.
  assert.deepEqual(runs("{Warehouse} lock up"), [
    "{Warehouse}=id",
    "lock=step",
    "up=step",
  ]);
  assert.deepEqual(runs("{Rusty} beep 2 times"), [
    "{Rusty}=id",
    "beep=step",
    "2=number",
    "times=number",
  ]);
});

test("a step the game's own code reads is colored by its example", () => {
  assert.deepEqual(runs('barter "Small box" for 3 credits'), [
    "barter=step",
    '"Small box"=text',
    "for=option",
    "3=number",
    "credits=number",
  ]);
});

test("the colors' own lists come from the vocabulary", () => {
  // A unit of the game's besides its slots': "deep".
  assert.deepEqual(runs("lift 3 metres deep").at(-1), "deep=number");
  assert.deepEqual(runs("lift 3 metres wide").at(-1), "wide=option");
  // What works a value out in a check: "the parcels on".
  assert.deepEqual(runs("if the parcels on the {Shelf 3} > 3"), [
    "if=block",
    "the=function",
    "parcels=function",
    "on=function",
    "the=id",
    "{Shelf 3}=id",
    ">=comparison",
    "3=number",
  ]);
  // A check written in passing starts with a word only a check has.
  assert.deepEqual(runs("busy or full"), ["or=join"]);
  assert.deepEqual(runs("wibble or full").at(0), "wibble=function");
  // Where a value is from, after it.
  assert.deepEqual(
    runs("@stock is the parcels on the {Shelf 3} aboard").at(-1),
    "aboard=option",
  );
});

test("a property's words are colored in math, worked out from the properties", () => {
  assert.deepEqual(runs("@x = my battery + my gap to the dock * 2"), [
    "@x=variable",
    "==set",
    "my=who",
    "battery=property",
    "my=who",
    "gap=property",
    "to=property",
    "the=function",
    "dock=function",
    "2=number",
  ]);
  assert.ok(runs("@x = the dock's aisle + 1").includes("dock's=property"));
  // A vocabulary can list the words itself instead.
  const listed = createSplatScript({
    ...ROBOT_VOCABULARY,
    colors: { properties: ["battery"] },
  });
  assert.deepEqual(runs("@x = my battery + my aisle", listed).slice(2), [
    "my=who",
    "battery=property",
    "my=who",
    "aisle=function",
  ]);
});

test("a whole script's colors know what each end closes, and which calls it can make", () => {
  const source = `learn to hum
  beep
end
when I power on
  repeat 2 times
    hum
    whistle
  end
end`;
  assert.deepEqual(scriptEndsOf(robots, source), [
    undefined,
    undefined,
    "learn",
    undefined,
    undefined,
    undefined,
    undefined,
    "repeat",
    "rule",
  ]);
  const roles = scriptRoles(robots, source, []);
  assert.equal(roles[5]!.at(-1), "function");
  assert.equal(roles[6]!.at(-1), "unknown");
  assert.equal(roles[7]!.at(-1), "loop");
  assert.equal(roles[8]!.at(-1), "event");
});

test("Format lays a script out, with a blank line after a step that ends a beat", () => {
  assert.equal(
    formatScript(robots, SCRIPT, DEPOT_LIFTER),
    '# my robot\nmy lamp = green\n\nwhen I power on\n  lift 1 metre\n\n  beep\n  my aisle = 3\n  my shelf = 2\n\n  beep 2 times\n  wait 2 seconds\n\n  if my battery < 20%\n    lift 2 metres\n  end\n  I duck and go\nend\n\nwhen "go"\n  fetch a "Small box"\nend',
  );
  // A formatted script formats to itself.
  const formatted = formatScript(robots, SCRIPT, DEPOT_LIFTER);
  assert.equal(formatScript(robots, formatted, DEPOT_LIFTER), formatted);
});

test("a vocabulary with no beats gets no blank lines inside a rule", () => {
  const plain = createSplatScript({
    name: "plain",
    words: [
      {
        id: "hop",
        kind: "step",
        patterns: ["hop"],
        example: "hop",
        help: "Hop.",
      },
    ],
  });
  assert.equal(
    formatScript(plain, 'when "go"\n    hop\n  hop', { traits: {} }),
    'when "go"\n  hop\n  hop',
  );
});

test("a script reads into blocks and writes back as it was", () => {
  const script = scriptToBlocks(robots, SCRIPT, DEPOT_LIFTER);
  assert.equal(blocksToScript(script), SCRIPT);
  assert.deepEqual(
    script.blocks.map((block) => [
      block.kind,
      "word" in block ? block.word : undefined,
      blockKind(robots, block),
      dragKind(robots, block),
    ]),
    [
      ["note", undefined, "note", "note"],
      ["step", "my_lamp", "look", "setup"],
      ["rule", "powered_on", "event", "rule"],
      ["rule", "heard", "event", "rule"],
    ],
  );
  // A line that doesn't read is still a block, holding its words.
  const unread = blockOf("wibble wobble");
  assert.equal(blockKind(robots, unread), "unread");
  // A word that isn't the owner's doesn't read as it.
  assert.equal(
    blockKind(robots, blockOf("lift 1 metre", DEPOT_ROLLER)),
    "unread",
  );
});

test("a block shows its line's slots by what they are", () => {
  const slots = (text: string, owner?: ScriptOwner) => {
    const step = stepOf(text, owner);
    return blockSegments(robots, step.line, step.word).segments.filter(
      (segment) => segment.type !== "words",
    );
  };
  // Words in quotes on a word that takes one of a catalog's things.
  assert.deepEqual(slots('fetch a "Small box"'), [
    { type: "catalog", kind: "parcel", text: '"Small box"', start: 8, end: 19 },
  ]);
  assert.deepEqual(slots("my lamp = green"), [
    { type: "choice", text: "green", start: 10, end: 15 },
  ]);
  assert.deepEqual(slots("@n is my battery"), [
    { type: "variable", text: "@n", start: 0, end: 2 },
    { type: "property", text: "my battery", start: 6, end: 16 },
  ]);
  assert.deepEqual(slots("{Rusty} beep 2 times"), [
    { type: "who", text: "{Rusty}", start: 0, end: 7 },
    { type: "number", text: "2", start: 13, end: 14 },
  ]);
  assert.deepEqual(slots("lift 1 metre slowly"), [
    { type: "number", text: "1", start: 5, end: 6 },
    { type: "adverb", text: "slowly", start: 13, end: 19 },
  ]);
});

test("a number's limits come from its slot, its word and where it is written", () => {
  const slotsOf = (text: string) => {
    const block = blockOf(text);
    const line =
      "line" in block
        ? block.line
        : block.kind !== "if"
          ? block.head
          : block.branches[0]!.head;
    const word = "word" in block ? block.word : undefined;
    return blockSegments(robots, line, word)
      .segments.filter((segment) => segment.type === "number")
      .map((segment) => numberSlot(robots, line, segment.start, word));
  };
  // The word's own limits on metres, moved half a metre at a time.
  assert.deepEqual(slotsOf("lift 2 metres"), [{ min: 0, max: 3, step: 0.5 }]);
  // Headroom is metres too: it is the number after "under".
  assert.deepEqual(slotsOf("lift 2 metres under 1 metre"), [
    { min: 0, max: 3, step: 0.5 },
    { min: 0, max: 1, step: 1 },
  ]);
  // "swing 45" is degrees, though it doesn't say so.
  assert.deepEqual(slotsOf("swing 45"), [{ min: -90, max: 90, step: 1 }]);
  // The language's own: seconds, a share, how many times.
  assert.deepEqual(slotsOf("wait 2 seconds"), [{ min: 0, max: 30, step: 0.5 }]);
  assert.deepEqual(slotsOf("my glow = 50%"), [{ min: 1, max: 99, step: 1 }]);
  assert.deepEqual(slotsOf("repeat 3 times"), [{ min: 1, max: 20, step: 1 }]);
  assert.equal(slotNumber(7, { min: 0, max: 3, step: 0.5 }), "3");
  assert.equal(slotNumber(1.5, { min: 0, max: 3, step: 0.5 }), "1.5");
});

test("a block offers the endings its line can take, and takes them off again", () => {
  const endings = (text: string, owner: ScriptOwner = DEPOT_LIFTER) => {
    const block = blockOf(text, owner);
    assert.ok(block.kind === "step" && block.word);
    const { add, remove } = blockEndings(robots, block.line, block.word, owner);
    return {
      add: add.map((ending) => ending.label),
      remove: remove.map((ending) => ending.label),
    };
  };
  // A word's own longer pattern, filled in with its slot's example.
  assert.deepEqual(endings("swing 45 degrees").add, ["out 3 metres"]);
  assert.deepEqual(endings("lift 1 metre"), {
    add: [
      "slowly",
      "quickly",
      "over 2 seconds",
      "with ease-in",
      "with ease-out",
    ],
    remove: [],
  });
  assert.deepEqual(endings("roll toward the {Dock}", DEPOT_ROLLER), {
    add: ["for 2 seconds"],
    remove: [],
  });
  // An entity's ID is the word's own words: it never comes off.
  assert.deepEqual(
    endings("roll toward the {Dock} for 2 seconds", DEPOT_ROLLER),
    {
      add: [],
      remove: ["for 2 seconds"],
    },
  );
  assert.ok(endings("lift 1 metre slowly").remove.includes("slowly"));
});

test("blocks move, copy and go, and only their own lines change", () => {
  const source =
    'when I power on\n  beep\n  wait 2 seconds\nend\nwhen "go"\n  lift 1 metre\nend';
  const script = scriptToBlocks(robots, source, DEPOT_LIFTER);
  const beep = blockId(
    (script.blocks[0] as Extract<ScriptBlock, { kind: "rule" }>).body[0]!,
  );
  const places = movePlaces(robots, script, beep);
  assert.ok(places);
  // A step can go in either rule, never at the top.
  assert.ok(places.list.every((place) => place.container !== TOP));
  assert.equal(
    moveBlock(robots, source, DEPOT_LIFTER, beep, { container: "L5", index: 1 })
      ?.source,
    'when I power on\n  wait 2 seconds\nend\nwhen "go"\n  lift 1 metre\n  beep\nend',
  );
  assert.equal(
    removeBlock(robots, source, DEPOT_LIFTER, beep),
    'when I power on\n  wait 2 seconds\nend\nwhen "go"\n  lift 1 metre\nend',
  );
  assert.equal(
    copyBlock(robots, source, DEPOT_LIFTER, beep)?.source,
    'when I power on\n  beep\n  beep\n  wait 2 seconds\nend\nwhen "go"\n  lift 1 metre\nend',
  );
});

test("a word dropped in goes where its kind can go", () => {
  assert.equal(wordsKind(robots, "beep", DEPOT_LIFTER), "step");
  assert.equal(wordsKind(robots, "my lamp = red", DEPOT_LIFTER), "setup");
  assert.equal(wordsKind(robots, "when I power on", DEPOT_LIFTER), "rule");
  // A step with no rule to go in gets the vocabulary's example of one.
  assert.equal(
    addWords(robots, "", DEPOT_LIFTER, "beep")?.source,
    "when I power on\n  beep\nend\n",
  );
  // A game that gives no example gets one every game can read.
  const bare = createSplatScript({ ...ROBOT_VOCABULARY, examples: {} });
  assert.equal(
    addWords(bare, "", DEPOT_LIFTER, "beep")?.source,
    'when "go"\n  beep\nend\n',
  );
  // A setting can be a step; without a selection it joins the last rule.
  assert.equal(
    addWords(
      robots,
      "when I power on\n  beep\nend",
      DEPOT_LIFTER,
      "my lamp = red",
    )?.source,
    "when I power on\n  beep\n  my lamp = red\nend",
  );
  assert.equal(
    addBranch(
      robots,
      "when I power on\n  if I am docked\n    beep\n  end\nend",
      DEPOT_ROLLER,
      "L2",
      "else if",
    ),
    "when I power on\n  if I am docked\n    beep\n  else if a 1 in 2 chance\n  end\nend",
  );
});

test("a script's own @variables are listed, not others' or what a property works out", () => {
  assert.deepEqual(
    scriptVariables(
      robots,
      "@a is my battery + @b\n{Rusty} @load is 3\nshared @c is 1",
    ),
    ["a", "b", "c"],
  );
});

test('a word that can end "and go" says so in its call', () => {
  const read = (text: string) => {
    const lexed = lexScript(robots, text);
    const [line] = groupLines(robots, lexed.tokens, lexed.lines);
    assert.ok(line);
    const problems: ScriptProblem[] = [];
    const call = readScriptPhrase(
      robots,
      line.tokens,
      { ...line.text, number: 1 },
      ["step"],
      DEPOT_LIFTER,
      problems,
    );
    return { call, problems: problems.map((problem) => problem.code) };
  };
  assert.deepEqual(read("I duck over 2 seconds and go"), {
    call: { word: "duck", args: { overSeconds: 2, go: true }, line: 1 },
    problems: [],
  });
  assert.deepEqual(read("I duck").call, { word: "duck", args: {}, line: 1 });
  // A word that can't end so doesn't read with it.
  assert.equal(read("beep and go").call, null);
});

test("a tool that holds only the vocabulary's data colors, formats and reads blocks the same", () => {
  const data = createSplatScript(
    JSON.parse(JSON.stringify(vocabularyData(ROBOT_VOCABULARY))),
  );
  const scripts = [
    SCRIPT,
    "@orders begins as 0\nwhen I bump a shelf\n  roll toward the {Dock}\n  beep\nend",
    'when "go"\n  barter "Small box" for 3 credits\n  {Warehouse} lock up\n  swing 45',
    "when I power on\n  if the parcels on the {Shelf 3} > 3\n    lift 2 metres under 1 metre slowly\n  end",
  ];
  for (const source of scripts)
    for (const owner of [DEPOT_LIFTER, DEPOT_ROLLER]) {
      assert.deepEqual(scriptRoles(data, source), scriptRoles(robots, source));
      assert.equal(
        formatScript(data, source, owner),
        formatScript(robots, source, owner),
      );
      assert.deepEqual(
        scriptToBlocks(data, source, owner),
        scriptToBlocks(robots, source, owner),
      );
    }
});

test("a vocabulary's colors and slot hints are checked", () => {
  const problems = vocabularyProblems({
    name: "slips",
    colors: { units: ["Deep"], checkFunctions: ["Parcels On"] },
    argKinds: {
      metres: {
        type: "number",
        limits: { min: 0, max: 5 },
        needs: "how many metres",
        step: 0,
      },
    },
  });
  assert.deepEqual(problems, [
    'The slot "metres" has a step that should be above 0.',
    'The colors\' units word "Deep" should be one word in small letters.',
    'The colors\' check function "Parcels On" should be in small letters.',
  ]);
});

test("symbolic operators keep their full role, including named argument bindings", () => {
  for (const operator of ["==", "!=", "<", "<=", ">", ">="]) {
    const source = `if @count ${operator} 3`;
    const roles = robots.roles(source)[0]!;
    const start = source.indexOf(operator);
    assert.deepEqual(
      roles.slice(start, start + operator.length),
      Array(operator.length).fill("comparison"),
    );
  }
  const source = 'broadcast "alarm" with @count = 3, @name = "is under 5"';
  const roles = robots.roles(source)[0]!;
  for (const match of source.matchAll(/=/g))
    assert.equal(roles[match.index], "set");
  assert.equal(roles[source.indexOf("is under")], "text");
});

test("a @variable in quotes has its color, unless it's escaped", () => {
  for (const [line, colored] of [
    ['log "Hi @name."', ["@name"]],
    [String.raw`log "\@name is @name, \\@name"`, ["@name", "@name"]],
    // Only code reads the names after a dot.
    ['log "I met @baker.hello (@baker.hello)"', ["@baker", "@baker.hello"]],
    [
      String.raw`log "shared @coins, \shared @coins"`,
      ["shared @coins", "@coins"],
    ],
    ['log "{Guard} has {Guard}\'s @blocks"', ["{Guard}'s", "@blocks"]],
    [
      String.raw`log "(@doors.\"Mill door\".open) \(@a.b)"`,
      ["@doors", ".open", "@a"],
    ],
    ['log "(@rows.(@n + 1).seen).b"', ["@rows", "@n", ".seen"]],
    ['log "slowly" # "@name"', []],
  ] as const)
    assert.deepEqual(
      scriptRoleRuns(robots, line)
        .filter((run) => run.role === "variable" || run.role === "id")
        .map((run) => run.text),
      colored,
      line,
    );
});
