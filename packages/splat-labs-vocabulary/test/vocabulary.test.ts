import assert from "node:assert/strict";
import test from "node:test";

import {
  blockSegments,
  createSplatScript,
  formatScript,
  groupLines,
  numberSlot,
  readScriptPhrase,
  scriptRoleRuns,
  scriptToBlocks,
  scriptWordFits,
  scriptWordOf,
  scriptWordsFor,
  vocabularyData,
  vocabularyProblems,
  type ScriptProblem,
  type ScriptWordKind,
} from "@splatlabsgames/splat-script";

import {
  ADVENTURE_ENEMY,
  ADVENTURE_LEVEL,
  ADVENTURE_VILLAGER,
  PLATFORMER_ENEMY,
  SCRIPT_READ_WORDS,
  SCRIPT_WORDS,
  scriptWeatherByName,
  SPLAT_LABS,
  splatLabsOwner,
  type SplatLabsOwner,
} from "../src/index";

const splat = createSplatScript(SPLAT_LABS);
const BODY: ScriptWordKind[] = ["mode", "step", "look", "remember"];

/** One line read as its owner's: the call it makes and what was said about it. */
function read(text: string, owner: SplatLabsOwner, kinds = BODY) {
  const lexed = splat.lex(text);
  const [line] = groupLines(splat, lexed.tokens, lexed.lines);
  const problems: ScriptProblem[] = [];
  const call = readScriptPhrase(
    splat,
    line.tokens,
    { ...line.text, number: 1 },
    kinds,
    splatLabsOwner(owner),
    problems,
  );
  return { call, problems };
}

test("the Splat Labs vocabulary has no problems", () => {
  assert.deepEqual(vocabularyProblems(SPLAT_LABS), []);
});

test("all of the Splat Labs vocabulary but its hooks is plain data", () => {
  const data = vocabularyData(SPLAT_LABS);
  assert.equal("hooks" in data, false);
  assert.deepEqual(JSON.parse(JSON.stringify(data)), data);
  assert.deepEqual(vocabularyProblems(data), []);
});

test("Splat Script can be made with it", () => {
  assert.equal(splat.vocabulary, SPLAT_LABS);
  assert.deepEqual(splat.limits, {
    lines: 500,
    characters: 20_000,
    value: 40_000,
  });
  // Every one of the language's own words is placed among the games'.
  assert.deepEqual(splat.words, SCRIPT_READ_WORDS);
});

test("a script with the rules for testing reads, and no word list has them", () => {
  const source = [
    "before testing\n  @a = 1\nend",
    "before test\n  @b = 1\nend",
    'when testing "counts"\n  test if @a == 1\nend',
    "after test\n  @b = 0\nend",
    "after testing\n  @a = 0\nend",
  ].join("\n");
  for (const owner of [ADVENTURE_ENEMY, ADVENTURE_VILLAGER, ADVENTURE_LEVEL]) {
    const { rules, problems } = splat.parse(source, {
      owner: splatLabsOwner(owner),
    });
    assert.deepEqual(problems, []);
    assert.deepEqual(
      rules.map(({ event }) => event.word),
      [
        "before_testing",
        "before_test",
        "testing",
        "after_test",
        "after_testing",
      ],
    );
    const listed = scriptWordsFor(splat, splatLabsOwner(owner)).map(
      ({ id }) => id,
    );
    assert.ok(!listed.some((id) => /test(?:ing)?$/.test(id) && id !== "test"));
  }
});

test("an owner as the games describe it is one Splat Script can read words by", () => {
  assert.deepEqual(splatLabsOwner(ADVENTURE_ENEMY), {
    traits: { character: "enemy", game: "adventure" },
    names: {},
  });
  const part: SplatLabsOwner = {
    game: "platformer",
    character: "enemy",
    attachedPart: true,
    bossParts: ["left head"],
    poses: ["windup"],
    physical: "swivel",
    ownWords: ["charge"],
  };
  assert.deepEqual(splatLabsOwner(part), {
    traits: { character: "enemy", game: "platformer" },
    tags: ["attached-part", "boss", "swivel"],
    names: { poses: ["windup"], bossParts: ["left head"] },
    grants: ["charge"],
  });
  // The same owner gives the same answer back, so its lines are read once.
  assert.equal(splatLabsOwner(part), splatLabsOwner(part));
  assert.deepEqual(
    splatLabsOwner({
      game: "platformer",
      character: "object",
      objectKind: "platform_spring",
    }).traits,
    { character: "object", objectKind: "platform_spring", game: "platformer" },
  );
});

test("each owner is offered its own words", () => {
  const offered = (owner: SplatLabsOwner) =>
    scriptWordsFor(splat, splatLabsOwner(owner)).map((word) => word.id);
  assert.ok(offered(ADVENTURE_VILLAGER).includes("say"));
  assert.ok(!offered(ADVENTURE_LEVEL).includes("chase"));
  // "my pose = …" only for art that has poses.
  assert.ok(!offered(PLATFORMER_ENEMY).includes("my_pose"));
  assert.ok(
    offered({ ...PLATFORMER_ENEMY, poses: ["windup"] }).includes("my_pose"),
  );
  // An attached part's root burrows for it.
  assert.ok(
    !scriptWordFits(
      splat,
      scriptWordOf(splat, "burrow"),
      splatLabsOwner({ ...PLATFORMER_ENEMY, attachedPart: true }),
    ),
  );
  // Nothing retired or unlisted is offered.
  assert.equal(
    SCRIPT_WORDS.length,
    SCRIPT_READ_WORDS.filter((word) => !word.retired && !word.unlisted).length,
  );
});

test("a line reads as the games' word", () => {
  const { call, problems } = read("run away 3 blocks", ADVENTURE_ENEMY);
  assert.deepEqual(problems, []);
  assert.equal(call?.word, "run_away");
  assert.deepEqual(call?.args, { blocks: 3 });
});

test("a word that is another owner's says whose, in the games' words", () => {
  const { call, problems } = read("chase the {Hero}", ADVENTURE_LEVEL);
  assert.equal(call, null);
  assert.equal(problems[0].code, "word.wrong-owner");
  assert.match(problems[0].message, /is for enemies/);
  assert.match(problems[0].message, /not level scripts\.$/);
});

test("a weather's name needs no quotes, and an everyday word names one", () => {
  assert.equal(scriptWeatherByName("Wind & Snow"), "wind_snow");
  assert.equal(scriptWeatherByName("raining"), "drizzle");
  assert.equal(scriptWeatherByName("banana"), undefined);
  const { call, problems } = read("my weather = raining", ADVENTURE_LEVEL);
  assert.deepEqual(problems, []);
  assert.equal(call?.word, "level_weather");
  const wrong = read("my weather = banana", ADVENTURE_LEVEL);
  assert.equal(wrong.problems[0].code, "splat-labs/weather-unknown");
});

test("every message the games' own rules can give has its words", () => {
  for (const code of Object.keys(SPLAT_LABS.messages))
    assert.equal(typeof splat.message(code, {}), "string", code);
});

// What an editor needs is data: the same from a file of JSON.
const data = createSplatScript(
  JSON.parse(JSON.stringify(vocabularyData(SPLAT_LABS))),
);

test("Format puts a blank line after a step that takes its time", () => {
  const source = `when I start
  say "Hi!"
  jump
  my column = 4
  my row = 2
  wait 1 second
  I burrow over 1 second and go
  say "Bye!"
end`;
  const formatted = `when I start
  say "Hi!"
  jump

  my column = 4
  my row = 2

  wait 1 second

  I burrow over 1 second and go

  say "Bye!"
end`;
  const owner = splatLabsOwner(PLATFORMER_ENEMY);
  assert.equal(formatScript(splat, source, owner), formatted);
  assert.equal(formatScript(data, source, owner), formatted);
});

test("the colors know the games' checks, units and properties from data", () => {
  const runs = (line: string) =>
    scriptRoleRuns(data, line)
      .filter((run) => run.role !== "plain")
      .map((run) => `${run.text}=${run.role}`);
  for (const line of [
    "near the {Door} and locked",
    `offer "Health egg" to {Hero} for 10 coins`,
    `@apples = the number of "Sack of apples" in the {Hero}'s bag`,
    "@far = my distance to the hero + my health",
    "if the number of {Ghosts} > 3",
    "{Game} give 5 coins to the {Hero}",
    "@coins = 10",
    "chase the hero",
  ])
    assert.deepEqual(
      runs(line),
      scriptRoleRuns(splat, line)
        .filter((run) => run.role !== "plain")
        .map((run) => `${run.text}=${run.role}`),
      line,
    );
  assert.deepEqual(runs(`offer "Health egg" to {Hero} for 10 coins`), [
    "offer=step",
    '"Health egg"=text',
    "to=option",
    "{Hero}=id",
    "for=option",
    "10=number",
    "coins=number",
  ]);
  assert.deepEqual(runs("{Game} give 5 coins to the {Hero}").slice(0, 2), [
    "{Game}=id",
    "give=step",
  ]);
  assert.deepEqual(runs("@coins = 10"), [
    "@coins=variable",
    "==set",
    "10=number",
  ]);
});

test("a block's numbers and names are told apart by the slots' data", () => {
  const owner = splatLabsOwner(PLATFORMER_ENEMY);
  const slots = (text: string) => {
    const [block] = scriptToBlocks(data, text, owner).blocks;
    assert.ok(block?.kind === "step");
    return blockSegments(data, block.line, block.word)
      .segments.filter((segment) => segment.type === "number")
      .map((segment) =>
        numberSlot(data, block.line, segment.start, block.word),
      );
  };
  // How far (within the jump's own limits), then how high: both in
  // blocks, told apart by "up".
  assert.deepEqual(slots("jump left 3 blocks, up 2 blocks"), [
    { min: 0.5, max: 12, step: 1 },
    { min: 0.5, max: 6, step: 1 },
  ]);
  // A number with no unit, on a word that turns, is degrees.
  assert.deepEqual(slots("my angle = 90"), [{ min: -180, max: 180, step: 1 }]);
  const [gift] = scriptToBlocks(
    data,
    '{Game} give "Health egg" to the {Hero}',
    splatLabsOwner(ADVENTURE_VILLAGER),
  ).blocks;
  assert.ok(gift?.kind === "step");
  assert.deepEqual(
    blockSegments(data, gift.line, gift.word).segments.find(
      (segment) => segment.type === "catalog",
    ),
    { type: "catalog", kind: "item", text: '"Health egg"', start: 12, end: 24 },
  );
});

test("a sign's own message is no check on who sent one", () => {
  const sign = splatLabsOwner({
    game: "adventure",
    character: "object",
    objectKind: "sign",
  });
  const read = (source: string) =>
    splat.parseStrict(source, { owner: sign }).problems.map((p) => p.code);
  assert.deepEqual(read('when I start\n  my message = "Go north"\nend'), []);
  assert.deepEqual(
    read(
      'when "alarm"\n  if message is from the game\n    my message = sender name\n  end\nend',
    ),
    [],
  );
  assert.deepEqual(read("when I start\n  if message is from me\n  end\nend"), [
    "splat-labs/message-from-outside-heard",
  ]);
});
