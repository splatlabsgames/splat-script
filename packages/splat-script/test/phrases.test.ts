import assert from "node:assert/strict";
import test from "node:test";

import {
  amountText,
  createSplatScript,
  groupLines,
  readScriptPhrase,
  SCRIPT_TIMING_KEYWORDS,
  scriptCatalogEntry,
  scriptListOfNames,
  scriptPhraseTrace,
  vocabularyData,
  type ScriptOwner,
  type ScriptProblem,
  type ScriptWordKind,
  type SplatScript,
} from "../src/index";

import {
  DEPOT_LIFTER,
  DEPOT_ROLLER,
  FIXED_LIFTER,
  ROBOT_VOCABULARY,
  YARD_ROLLER,
} from "./fixtures/robot-vocabulary";

const robots = createSplatScript(ROBOT_VOCABULARY);
const BODY: ScriptWordKind[] = ["mode", "step", "look", "remember"];

/** One line read as its owner's: the call it makes and what was said about it. */
function read(
  text: string,
  owner: ScriptOwner,
  kinds: readonly ScriptWordKind[] = BODY,
  splat: SplatScript = robots,
) {
  const lexed = splat.lex(text);
  const [line] = groupLines(splat, lexed.tokens, lexed.lines);
  const problems: ScriptProblem[] = [];
  const call = readScriptPhrase(
    splat,
    line.tokens,
    { ...line.text, number: 1 },
    kinds,
    owner,
    problems,
  );
  return {
    call: call && { word: call.word, args: call.args },
    codes: problems.map((problem) => `${problem.severity} ${problem.code}`),
    problems,
  };
}

/** What a line reads as, when nothing is wrong with it. */
function reads(text: string, owner: ScriptOwner, kinds = BODY) {
  const { call, problems } = read(text, owner, kinds);
  assert.deepEqual(problems, [], text);
  return call;
}

test("a line reads as the game's word, with its slots filled in", () => {
  assert.deepEqual(reads("when I power on", DEPOT_ROLLER, ["event"]), {
    word: "powered_on",
    args: {},
  });
  assert.deepEqual(reads("lift 1 metre", DEPOT_LIFTER), {
    word: "lift",
    args: { metres: 1 },
  });
  // Another way of writing it, and the unit's short form.
  assert.deepEqual(reads("raise the fork 2 m", DEPOT_LIFTER), {
    word: "lift",
    args: { metres: 2 },
  });
  assert.deepEqual(reads("beep 3 times", DEPOT_ROLLER)?.args.count, 3);
  assert.deepEqual(reads("wait 2 seconds", DEPOT_ROLLER), {
    word: "wait",
    args: { seconds: 2 },
  });
});

test("the language's own words read in any game", () => {
  assert.deepEqual(reads("@count = 3", DEPOT_ROLLER), {
    word: "set_variable",
    args: { variable: "count", value: 3 },
  });
  const plain = createSplatScript({ name: "plain" });
  assert.deepEqual(
    read("@count = @count + 2", { traits: {} }, BODY, plain).call,
    {
      word: "set_variable",
      args: {
        variable: "count",
        value: { math: "+", left: { variable: "count" }, right: 2 },
      },
    },
  );
});

test("an entity in a pattern is read by its ID", () => {
  assert.equal(
    reads("roll toward the {Dock}", DEPOT_ROLLER)?.word,
    "roll_to_dock",
  );
  // A mode goes on "for" a while.
  assert.deepEqual(
    reads("roll toward the {Dock} for 3 seconds", DEPOT_ROLLER)?.args,
    { forSeconds: 3 },
  );
});

test("a word that is another owner's says whose it is", () => {
  const model = read("roll toward the {Dock}", DEPOT_LIFTER);
  assert.equal(model.call, null);
  assert.equal(
    model.problems[0].message,
    '"roll toward the {Dock}" is for rollers, not lifters.',
  );
  assert.equal(model.problems[0].code, "word.wrong-owner");
  // Only the owners this one could be are named: a crane is the yard's.
  assert.equal(
    read("lift 2 metres", DEPOT_ROLLER).problems[0].message,
    '"lift 2 metres" is for lifters, not rollers.',
  );
  assert.equal(
    read("lift 2 metres", YARD_ROLLER).problems[0].message,
    '"lift 2 metres" is for lifters and cranes, not rollers.',
  );
  // A trait can have its own message, in the game's words.
  const site = read("sound the horn", DEPOT_ROLLER).problems[0];
  assert.equal(site.code, "robots/wrong-site");
  assert.equal(site.message, '"sound the horn" only works in the Yard.');
  assert.equal(reads("sound the horn", FIXED_LIFTER)?.word, "horn");
});

test("a number is kept within its word's limits, with a note", () => {
  const crane = { traits: { model: "crane", site: "yard" } };
  const { call, problems } = read("lift 9 metres", crane);
  assert.deepEqual(call?.args, { metres: 3 });
  assert.equal(problems[0].code, "amount.a-lot");
  assert.equal(problems[0].message, "9 metres is a lot. I'll use 3 metres.");
  assert.equal(
    read('sell "Long tube" for 2.5 credits', DEPOT_ROLLER).problems[0].code,
    "amount.not-whole",
  );
});

test("a thing from a catalog is read by its name, and a near miss is fixed", () => {
  assert.deepEqual(reads('fetch a "small  BOX"', DEPOT_ROLLER)?.args, {
    parcel: "small_box",
  });
  // "for 10 credits" is a price, not how long.
  assert.deepEqual(reads('sell "Long tube" for 10 credits', DEPOT_ROLLER), {
    word: "sell",
    args: { parcel: "long_tube", credits: 10 },
  });
  const near = read('fetch a "smal box"', DEPOT_ROLLER);
  assert.deepEqual(near.call?.args, { parcel: "small_box" });
  assert.deepEqual(near.codes, ["warning phrase.read-as"]);
  assert.equal(near.problems[0].suggestion, 'fetch a "Small box"');
  assert.equal(
    scriptCatalogEntry(robots, "parcel", "LONG tube")?.id,
    "long_tube",
  );
  assert.equal(scriptCatalogEntry(robots, "parcel", "anvil"), undefined);
});

test("a choice is one of the word's, and one of the owner's", () => {
  assert.deepEqual(reads("my lamp = green", DEPOT_ROLLER)?.args, {
    choice: "green",
  });
  assert.equal(reads("my lamp = amber", YARD_ROLLER)?.args.choice, "amber");
  assert.deepEqual(read("my lamp = amber", DEPOT_ROLLER).codes, [
    "error word.choice-wrong-owner",
  ]);
  const unknown = read("my lamp = blue", DEPOT_ROLLER).problems[0];
  assert.equal(unknown.code, "look.choices");
  assert.equal(unknown.suggestion, "my lamp = green");
  // Its choice can be a value, read when the line runs.
  assert.deepEqual(reads("my lamp = @old", DEPOT_ROLLER)?.args, {
    value: { variable: "old" },
  });
});

test("one of the owner's own names is read, or the names it has are listed", () => {
  assert.equal(reads("my tune = lullaby", DEPOT_LIFTER)?.args.tune, "lullaby");
  // A name every owner has.
  assert.equal(reads("my tune = silence", DEPOT_ROLLER)?.args.tune, "silence");
  const unknown = read("my tune = polka", DEPOT_LIFTER).problems[0];
  assert.equal(unknown.code, "robots/tune-unknown");
  assert.equal(
    unknown.message,
    'I don\'t know the tune "polka". I know reveille, lullaby or silence.',
  );
});

test("a change can take time, and a move a timing", () => {
  assert.deepEqual(reads("my glow = 50% slowly", DEPOT_ROLLER)?.args, {
    percent: 50,
    overSeconds: 2,
  });
  assert.deepEqual(
    reads("my glow = 50% over 2 to 4 seconds", DEPOT_ROLLER)?.args,
    { percent: 50, overSeconds: 2, overSecondsTo: 4 },
  );
  assert.deepEqual(
    reads("lift 2 metres over 3 seconds with ease-in", DEPOT_LIFTER)?.args,
    { metres: 2, overSeconds: 3, timing: SCRIPT_TIMING_KEYWORDS["ease-in"] },
  );
  // A step that happens at once takes neither.
  assert.deepEqual(read("beep over 2 seconds", DEPOT_ROLLER).codes, [
    "error ending.over-not-timed",
  ]);
  assert.deepEqual(read("beep for 2 seconds", DEPOT_ROLLER).codes, [
    "error ending.for-once",
  ]);
});

test("an empty list can be written to hold the game's kinds of thing", () => {
  assert.deepEqual(
    [...scriptListOfNames(robots).keys()],
    ["words", "numbers", "things", "records", "robots", "shelves"],
  );
  assert.deepEqual(reads("@crew = a list of shelves", DEPOT_ROLLER)?.args, {
    variable: "crew",
    value: [],
    listOf: "shelf",
  });
  assert.deepEqual(read("@crew = a list of apples", DEPOT_ROLLER).codes, [
    "error list.unknown-kind",
  ]);
});

test("a line that reads as nothing says what was most likely meant", () => {
  const typo = read("rol toward the {Dock}", DEPOT_ROLLER);
  assert.equal(typo.call?.word, "roll_to_dock");
  assert.equal(typo.problems[0].suggestion, "roll toward the {Dock}");
  const short = read("lift", DEPOT_LIFTER).problems[0];
  assert.equal(short.code, "phrase.needs");
  assert.equal(
    short.message,
    '"lift" needs how many metres, like "lift 1 metre".',
  );
  // Another game's words mean nothing here.
  assert.deepEqual(read("chase the {Hero}", DEPOT_ROLLER).codes, [
    "error phrase.unknown-word",
  ]);
});

test("a game's hooks can stop a line, rename its word, and add to what it read", () => {
  const low = read("lift 2.5 m", DEPOT_LIFTER);
  assert.equal(low.call, null);
  assert.equal(low.problems[0].code, "robots/ceiling");
  assert.equal(
    low.problems[0].message,
    "The depot's ceiling is too low to lift 2.5 metres.",
  );
  assert.equal(low.problems[0].suggestion, "lift 2 metres");
  assert.deepEqual(low.problems[0].data, { metres: 2.5 });
  // Where the number is written, not the whole line.
  assert.deepEqual([low.problems[0].start, low.problems[0].end], [5, 10]);
  assert.equal(reads("roll home", DEPOT_ROLLER)?.word, "roll_to_dock");
  assert.deepEqual(reads("beep", DEPOT_ROLLER)?.args, { loud: true });
  assert.deepEqual(read("fly to the moon", DEPOT_ROLLER).codes, [
    "error robots/no-flying",
  ]);
});

test("without its hooks a game's words still read: hooks only add rules", () => {
  const data = createSplatScript(vocabularyData(ROBOT_VOCABULARY));
  assert.deepEqual(read("lift 2.5 m", DEPOT_LIFTER, BODY, data).call, {
    word: "lift",
    args: { metres: 2.5 },
  });
  assert.equal(
    read("roll home", DEPOT_ROLLER, BODY, data).call?.word,
    "roll_home",
  );
});

test("two games in one process keep their words apart", () => {
  const plain = createSplatScript({ name: "plain" });
  assert.deepEqual(read("lift 1 metre", { traits: {} }, BODY, plain).codes, [
    "error phrase.unknown-word",
  ]);
  assert.equal(reads("lift 1 metre", DEPOT_LIFTER)?.word, "lift");
});

test("a line's parts are traced, for coloring it", () => {
  const lexed = robots.lex("lift 2 metres");
  const [line] = groupLines(robots, lexed.tokens, lexed.lines);
  const trace = scriptPhraseTrace(robots, line.tokens);
  assert.equal(trace?.word.id, "lift");
  assert.deepEqual(trace?.parts, [
    { want: { type: "word", value: "lift" }, from: 0, to: 1 },
    { want: { type: "slot", kind: "metres" }, from: 1, to: 3 },
  ]);
});

test("a number is written with its unit, one or many", () => {
  assert.equal(amountText(robots, "metres", 1), "1 metre");
  assert.equal(amountText(robots, "metres", 2), "2 metres");
  assert.equal(amountText(robots, "seconds", 1), "1 second");
  assert.equal(amountText(robots, "percent", 5), "5%");
  assert.equal(amountText(robots, "count", 3), "3");
});
