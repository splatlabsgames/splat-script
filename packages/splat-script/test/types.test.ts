import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  isScriptListType,
  isThingListType,
  joinScriptTypes,
  scriptItemType,
  scriptListOfNames,
  scriptListTypeOf,
  scriptThingKindName,
  scriptTypeFits,
  scriptTypeName,
  scriptTypePointer,
  vocabularyProblems,
  type ScriptType,
} from "../src/index";

import { ROBOT_VOCABULARY } from "./fixtures/robot-vocabulary";

const robots = createSplatScript(ROBOT_VOCABULARY);

const ROBOT: ScriptType = { pointer: "robot" };
const SHELF: ScriptType = { pointer: "shelf" };
const AISLE: ScriptType = { pointer: "aisle" };
const BAY: ScriptType = { pointer: "bay" };
const ZONE: ScriptType = { pointer: "zone" };
const THING: ScriptType = { pointer: "thing" };

test("a type is named as the game names its kinds of thing", () => {
  assert.equal(scriptTypeName(robots, "number"), "a number");
  assert.equal(scriptTypeName(robots, "words"), "words");
  assert.equal(scriptTypeName(robots, "yes_no"), "yes or no");
  assert.equal(scriptTypeName(robots, "mixed"), "anything");
  assert.equal(scriptTypeName(robots, ROBOT), "a robot");
  assert.equal(scriptTypeName(robots, BAY), "a loading bay");
  assert.equal(scriptTypeName(robots, THING), "a thing");
  assert.equal(scriptTypeName(robots, { list: "words" }), "a list of words");
  assert.equal(scriptTypeName(robots, { list: "number" }), "a list of numbers");
  assert.equal(scriptTypeName(robots, { list: "shelf" }), "a list of shelves");
  assert.equal(scriptTypeName(robots, { list: "thing" }), "a list of things");
  // A kind the vocabulary doesn't name is still named somehow.
  assert.deepEqual(scriptThingKindName(robots, "crate"), ["a crate", "crates"]);
});

test("a kind of thing fits where its wider kind is wanted", () => {
  assert.ok(scriptTypeFits(robots, ROBOT, ROBOT));
  assert.ok(scriptTypeFits(robots, ROBOT, THING));
  assert.ok(scriptTypeFits(robots, AISLE, ZONE));
  assert.ok(!scriptTypeFits(robots, THING, ROBOT));
  assert.ok(!scriptTypeFits(robots, ROBOT, SHELF));
  // An aisle is a zone, and a zone is no thing.
  assert.ok(!scriptTypeFits(robots, AISLE, THING));
  assert.ok(!scriptTypeFits(robots, ZONE, THING));
  assert.ok(scriptTypeFits(robots, "number", "mixed"));
  assert.ok(scriptTypeFits(robots, ROBOT, "mixed"));
  assert.ok(!scriptTypeFits(robots, "number", "words"));
  assert.ok(!scriptTypeFits(robots, ROBOT, "words"));
});

test("lists fit as what they hold does", () => {
  assert.ok(scriptTypeFits(robots, { list: "robot" }, { list: "thing" }));
  assert.ok(!scriptTypeFits(robots, { list: "thing" }, { list: "robot" }));
  assert.ok(scriptTypeFits(robots, { list: "words" }, { list: "words" }));
  assert.ok(!scriptTypeFits(robots, { list: "words" }, { list: "number" }));
  assert.ok(!scriptTypeFits(robots, { list: "words" }, { list: "thing" }));
  assert.ok(!scriptTypeFits(robots, { list: "robot" }, ROBOT));
});

test("two types join as the wider of them, when there is one", () => {
  assert.deepEqual(joinScriptTypes(robots, ROBOT, THING), THING);
  assert.deepEqual(joinScriptTypes(robots, THING, ROBOT), THING);
  // A robot and a shelf are both things; an aisle and a bay, both zones.
  assert.deepEqual(joinScriptTypes(robots, ROBOT, SHELF), THING);
  assert.deepEqual(joinScriptTypes(robots, AISLE, BAY), ZONE);
  assert.deepEqual(
    joinScriptTypes(robots, { list: "robot" }, { list: "shelf" }),
    { list: "thing" },
  );
  assert.equal(joinScriptTypes(robots, ROBOT, AISLE), undefined);
  assert.equal(joinScriptTypes(robots, "number", "words"), undefined);
  assert.equal(joinScriptTypes(robots, { list: "words" }, ROBOT), undefined);
  assert.equal(joinScriptTypes(robots, "number", "number"), "number");
});

test("a list's type and what it holds are worked out from each other", () => {
  assert.equal(scriptItemType({ list: "words" }), "words");
  assert.deepEqual(scriptItemType({ list: "robot" }), ROBOT);
  assert.equal(scriptItemType("number"), undefined);
  assert.deepEqual(scriptListTypeOf("number"), { list: "number" });
  assert.deepEqual(scriptListTypeOf(ROBOT), { list: "robot" });
  assert.deepEqual(scriptListTypeOf({ list: "robot" }), { list: "robot" });
  assert.equal(scriptListTypeOf("yes_no"), undefined);
  assert.equal(scriptTypePointer(ROBOT), "robot");
  assert.equal(scriptTypePointer({ list: "shelf" }), "shelf");
  assert.equal(scriptTypePointer({ list: "words" }), undefined);
  assert.equal(scriptTypePointer("number"), undefined);
  assert.ok(isScriptListType({ list: "words" }));
  assert.ok(!isScriptListType(ROBOT));
  assert.ok(isThingListType({ list: "robot" }));
  assert.ok(!isThingListType({ list: "words" }));
});

test("an empty list can be written of the kinds the game lists", () => {
  const names = scriptListOfNames(robots);
  assert.equal(names.get("words"), "words");
  assert.equal(names.get("things"), "thing");
  assert.equal(names.get("robots"), "robot");
  assert.equal(names.get("shelves"), "shelf");
  // An aisle isn't listed.
  assert.equal(names.get("aisles"), undefined);
});

test("a slip in the kinds of thing is named when the vocabulary is defined", () => {
  const problems = vocabularyProblems({
    ...ROBOT_VOCABULARY,
    thingKinds: [
      { id: "thing", name: ["a thing", "things"] },
      { id: "crate", name: ["a crate", "crates"], parent: "box" },
      { id: "loop", name: ["a loop", "loops"], parent: "loop" },
    ],
  });
  for (const part of [
    'The kind of thing "thing" has a name the language uses.',
    'is a kind of "box", which isn\'t a kind.',
    'The kind of thing "loop" is a kind of itself.',
  ])
    assert.ok(
      problems.some((problem) => problem.includes(part)),
      `${part}\n${problems.join("\n")}`,
    );
});
