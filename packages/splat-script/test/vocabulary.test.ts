import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  defineVocabulary,
  fillScriptMessage,
  vocabularyData,
  vocabularyProblems,
  type Vocabulary,
} from "../src/index";

import { ROBOT_VOCABULARY } from "./fixtures/robot-vocabulary";

test("a good vocabulary has no problems, and is given back as it came", () => {
  assert.deepEqual(vocabularyProblems(ROBOT_VOCABULARY), []);
  assert.equal(defineVocabulary(ROBOT_VOCABULARY), ROBOT_VOCABULARY);
});

test("a vocabulary is plain data: it survives being written out and read back", () => {
  const data = vocabularyData(ROBOT_VOCABULARY);
  assert.equal("hooks" in data, false);
  assert.deepEqual(JSON.parse(JSON.stringify(data)), data);
  // Without its hooks it is still a vocabulary a game can be made from.
  assert.deepEqual(vocabularyProblems(data), []);
});

test("a pattern can't end in the seconds the language reads itself", () => {
  const rest = (kind: "step" | "event", pattern: string) =>
    vocabularyProblems({
      name: "naps",
      words: [
        { id: "rest", kind, patterns: [pattern], example: "", help: "Rest." },
      ],
    });
  assert.deepEqual(rest("step", "rest for {seconds}"), [
    'The word "rest" has "for {seconds}" in "rest for {seconds}", which the language reads itself. Leave it out, and give the word "forIsSeconds".',
  ]);
  assert.deepEqual(rest("event", "when I rest for {seconds}"), []);
  assert.deepEqual(rest("step", "swap it for {text}"), []);
});

test("every slip in a vocabulary is named at once", () => {
  const broken: Vocabulary = {
    name: "My Game",
    limits: { lines: 0 },
    entities: [{ id: "Robot" }, { id: "robot" }, { id: "{Dock}" }],
    properties: [
      { key: "charge", words: ["Charge"] },
      { key: "charge", words: [] },
      { key: "fuel", words: ["fuel"], of: { entity: "Tanker" } },
    ],
    triggerValues: [{ key: "cargo", words: ["cargo bay"] }],
    messages: { "no.such.code": "Oops", "other-game/hello": "Hello" },
  };
  const problems = vocabularyProblems(broken);
  const says = (part: string) =>
    assert.ok(
      problems.some((problem) => problem.includes(part)),
      `nothing says "${part}" in:\n${problems.join("\n")}`,
    );
  says('The name "My Game"');
  says("The limit on lines");
  says('The entity "robot" is there twice');
  says('The entity "{Dock}" needs a name');
  says('has the word "Charge"');
  says('The property "charge" is there twice');
  says('The property "charge" has no words');
  says("is for {Tanker}, which isn't an entity");
  says('has the word "cargo bay"');
  says(`"no.such.code" isn't one of Splat Script's codes`);
  says('its code starts with "My Game/"');
  assert.throws(() => defineVocabulary(broken), /has \d+ problems:/);
  assert.throws(() => createSplatScript(broken), /has \d+ problems:/);
});

test("a function in a vocabulary is a problem: it is plain data", () => {
  const property = { key: "charge", words: ["charge"], read: () => 100 };
  const sneaky: Vocabulary = { name: "sneaky", properties: [property] };
  assert.deepEqual(vocabularyProblems(sneaky), [
    "vocabulary.properties[0].read is a function. A vocabulary is plain data.",
  ]);
});

test("a message is filled in from its data", () => {
  assert.equal(
    fillScriptMessage("Up to ${max} lines, not ${lines}.", {
      max: 500,
      lines: 612,
    }),
    "Up to 500 lines, not 612.",
  );
  // A name with nothing to fill it, and braces that aren't one, stay.
  assert.equal(
    fillScriptMessage("{Hero} has ${count} of ${other}.", { count: 3 }),
    "{Hero} has 3 of ${other}.",
  );
});

test("a game's own messages are its instance's, and no other's", () => {
  const robots = createSplatScript(ROBOT_VOCABULARY);
  assert.equal(
    robots.message("robots/low-battery", { percent: 4 }),
    "My battery is at 4%. Dock me!",
  );
  const plain = createSplatScript({ name: "plain" });
  assert.throws(
    () => plain.message("robots/low-battery"),
    /no message with the code "robots\/low-battery"/,
  );
});

test("an instance keeps what it works out, apart from other instances", () => {
  const one = createSplatScript(ROBOT_VOCABULARY);
  const two = createSplatScript(ROBOT_VOCABULARY);
  let made = 0;
  const make = () => ({ made: (made += 1) });
  assert.equal(one.kept("table", make), one.kept("table", make));
  assert.notEqual(one.kept("table", make), two.kept("table", make));
  assert.equal(made, 2);
});

test("limits are the vocabulary's, or the usual ones", () => {
  assert.deepEqual(createSplatScript({ name: "plain" }).limits, {
    lines: 500,
    characters: 20_000,
    value: 100_000,
  });
  assert.deepEqual(createSplatScript(ROBOT_VOCABULARY).limits, {
    lines: 40,
    characters: 20_000,
    value: 100_000,
  });
});
