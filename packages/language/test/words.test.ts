import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  isScriptCoreWord,
  SCRIPT_CORE_WORD_LIST,
  SCRIPT_CORE_WORDS,
  SCRIPT_FEATURES,
  scriptArgLimits,
  scriptKindLimits,
  scriptListedWords,
  scriptOwnerIs,
  scriptOwnerKey,
  scriptWordFits,
  scriptWordOf,
  scriptWordReads,
  scriptWordsFor,
  scriptWordWrongTrait,
  vocabularyProblems,
  type Vocabulary,
} from "../src/index";

import {
  DEPOT_LIFTER,
  DEPOT_ROLLER,
  FIXED_LIFTER,
  ROBOT_VOCABULARY,
  YARD_ROLLER,
} from "./fixtures/robot-vocabulary";

const plain = createSplatScript({ name: "plain" });
const robots = createSplatScript(ROBOT_VOCABULARY);
const ids = (words: readonly { id: string }[]) => words.map((word) => word.id);

test("a game with no words of its own still has the language's", () => {
  // These two are only there where the game turned them on.
  const always = SCRIPT_CORE_WORD_LIST.filter(
    (word) => word.id !== "exit" && word.id !== "write_json",
  );
  assert.deepEqual(ids(plain.words), ids(always));
  assert.deepEqual(
    ids(
      createSplatScript(plain.vocabulary, { features: SCRIPT_FEATURES }).words,
    ),
    ids(SCRIPT_CORE_WORD_LIST),
  );
  assert.ok(isScriptCoreWord("wait"));
  assert.ok(!isScriptCoreWord("lift"));
  // With no way of telling owners apart, every word is everyone's.
  assert.deepEqual(
    ids(scriptWordsFor(plain, { traits: {} })),
    ids(always.filter((word) => !word.unlisted)),
  );
});

test("a game's words come after the language's, and a placed one keeps its place", () => {
  const words = ids(robots.words);
  // "wait" is placed among the robots' words, with their help.
  assert.equal(words.at(-1), "wait");
  assert.equal(words.filter((id) => id === "wait").length, 1);
  assert.equal(
    scriptWordOf(robots, "wait").help,
    "Stand still a while, humming.",
  );
  assert.deepEqual(
    scriptWordOf(robots, "wait").patterns,
    SCRIPT_CORE_WORDS.wait.patterns,
  );
  assert.ok(words.indexOf("heard") < words.indexOf("powered_on"));
  assert.throws(() => scriptWordOf(robots, "chase"), /Unknown script word/);
});

test("an old way of writing a word is read, but never listed", () => {
  assert.ok(ids(robots.words).includes("roll_home"));
  assert.ok(!ids(scriptListedWords(robots)).includes("roll_home"));
});

test("a word is its owner's by every trait it names", () => {
  const lift = scriptWordOf(robots, "lift");
  const horn = scriptWordOf(robots, "horn");
  assert.ok(scriptWordReads(robots, lift, DEPOT_LIFTER));
  assert.equal(scriptWordWrongTrait(robots, lift, DEPOT_ROLLER)?.key, "model");
  assert.equal(scriptWordWrongTrait(robots, horn, DEPOT_ROLLER)?.key, "site");
  assert.ok(scriptWordReads(robots, horn, YARD_ROLLER));
  // A trait the owner leaves out fits every word: a family's script.
  assert.ok(scriptWordReads(robots, lift, { traits: { site: "depot" } }));
});

test("a word an owner was granted is its, where the trait allows grants", () => {
  const horn = scriptWordOf(robots, "horn");
  assert.ok(scriptWordReads(robots, horn, FIXED_LIFTER));
  // "model" takes no grants: a roller granted "lift" still can't.
  const lift = scriptWordOf(robots, "lift");
  assert.ok(
    !scriptWordReads(robots, lift, { ...DEPOT_ROLLER, grants: ["lift"] }),
  );
});

test("a word can read for an owner it is never offered to", () => {
  const lift = scriptWordOf(robots, "lift");
  assert.ok(scriptWordReads(robots, lift, FIXED_LIFTER));
  assert.ok(!scriptWordFits(robots, lift, FIXED_LIFTER));
  const offered = ids(scriptWordsFor(robots, FIXED_LIFTER));
  assert.ok(!offered.includes("lift"));
  assert.ok(offered.includes("horn"));
  // "my tune" is only for robots that know one.
  assert.ok(ids(scriptWordsFor(robots, DEPOT_LIFTER)).includes("my_tune"));
  assert.ok(!ids(scriptWordsFor(robots, DEPOT_ROLLER)).includes("my_tune"));
});

test("an owner test holds only when every part of it does", () => {
  assert.ok(scriptOwnerIs(FIXED_LIFTER, { tags: ["bolted"] }));
  assert.ok(!scriptOwnerIs(DEPOT_LIFTER, { tags: ["bolted"] }));
  assert.ok(scriptOwnerIs(DEPOT_LIFTER, { withoutTags: ["bolted"] }));
  assert.ok(scriptOwnerIs(DEPOT_ROLLER, { withoutNames: ["tunes"] }));
  assert.ok(!scriptOwnerIs(DEPOT_LIFTER, { withoutNames: ["tunes"] }));
  assert.ok(
    scriptOwnerIs(DEPOT_LIFTER, {
      traits: { model: ["lifter"], site: ["depot", "yard"] },
    }),
  );
  assert.ok(
    !scriptOwnerIs(DEPOT_LIFTER, {
      traits: { model: ["lifter"], site: ["yard"] },
    }),
  );
});

test("a number's limits are its word's, then its kind's", () => {
  const lift = scriptWordOf(robots, "lift");
  assert.deepEqual(scriptArgLimits(robots, lift, "metres"), { min: 0, max: 3 });
  assert.deepEqual(scriptKindLimits(robots, "metres"), { min: 0, max: 50 });
  assert.deepEqual(scriptKindLimits(robots, "seconds"), { min: 0, max: 30 });
  assert.deepEqual(scriptKindLimits(plain, "metres"), { min: 0, max: 0 });
});

test("an owner's key tells apart everything a reading depends on", () => {
  const keys = [DEPOT_ROLLER, YARD_ROLLER, DEPOT_LIFTER, FIXED_LIFTER].map(
    scriptOwnerKey,
  );
  assert.equal(new Set(keys).size, 4);
  assert.equal(
    scriptOwnerKey({ traits: { site: "depot", model: "roller" } }),
    scriptOwnerKey(DEPOT_ROLLER),
  );
});

test("a slip in a game's words is named when the vocabulary is defined", () => {
  const broken: Vocabulary = {
    name: "broken",
    ownerTraits: [{ key: "model", values: { roller: { name: "rollers" } } }],
    argKinds: {
      seconds: { type: "number", limits: { min: 0, max: 1 }, needs: "a time" },
      fare: {
        type: "number",
        limits: { min: 0, max: 1 },
        price: true,
        needs: "a fare",
      },
    },
    words: [
      {
        id: "spin",
        kind: "step",
        patterns: ["spin {turns}", "spin {choice}"],
        example: "spin",
        help: "Spin.",
        owners: { model: ["lifter"], wheels: ["two"] },
      },
      { id: "spin", kind: "step", patterns: [], example: "", help: "" },
      {
        ...SCRIPT_CORE_WORDS.wait,
        kind: "mode",
        patterns: ["hold on {seconds}"],
      },
    ],
  };
  const problems = vocabularyProblems(broken).join("\n");
  for (const part of [
    '"seconds"',
    '"fare"',
    "{turns}",
    "{choice}",
    '"lifter"',
    '"wheels"',
    '"spin" is there twice',
    '"wait"',
  ])
    assert.ok(problems.includes(part), `nothing says ${part} in:\n${problems}`);
});
