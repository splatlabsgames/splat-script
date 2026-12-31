import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { ownersOf, splatFromJson } from "../src/language";
import { fileProblems } from "../src/problems";
import { EXAMPLES } from "./support/scripts.mts";
import {
  CHECKS,
  checkPlaced,
  splat,
  wordPlaced,
  WORDS,
} from "./support/words.mts";

const castle = (file: string) =>
  fs.readFileSync(
    new URL(`../../../examples/castle/${file}`, import.meta.url),
    "utf8",
  );

/** Each problem as "line:start-end severity code", counted from 0. */
const brief = (
  source: string,
  ...rest: [Parameters<typeof fileProblems>[2]?]
) =>
  fileProblems(splat, source, ...rest).map(
    ({ line, start, end, severity, code }) =>
      `${line}:${start}-${end} ${severity} ${code}`,
  );

test("the examples have no problems, whoever's they are", () => {
  assert.ok(EXAMPLES.length > 0);
  for (const script of EXAMPLES) assert.deepEqual(brief(script), [], script);
});

test("no word or check is a problem where it belongs", () => {
  for (const word of WORDS) {
    const script = wordPlaced(word.id, word.example);
    assert.deepEqual(brief(script), [], word.id);
  }
  for (const check of CHECKS)
    assert.deepEqual(brief(checkPlaced(check.example)), [], check.id);
});

test("a game's scripts are read as each kind of owner it has", () => {
  assert.equal(ownersOf(splat).length, 14);
  // "I see the {Hero}" is an enemy's, and having a bag is an Adventure's.
  assert.deepEqual(
    brief("when I start\n  @seen = whether I see the {Hero}\nend"),
    [],
  );
});

test("what nobody can say is a problem", () => {
  assert.deepEqual(brief("when I start\n  jump 900 blocks\nend"), [
    "1:2-17 error phrase.not-understood-meant",
  ]);
  assert.deepEqual(brief("when I start\n  juggle\nend"), [
    "1:2-8 error phrase.unknown-word",
  ]);
  assert.deepEqual(brief("when I start\n  jmp\nend"), [
    "1:2-5 warning phrase.read-as",
  ]);
  assert.deepEqual(brief("when I start\n  jump"), [
    "0:0-4 error strict.block.end",
  ]);
  const [check] = fileProblems(
    splat,
    'when I start\n  if my helth < 50\n    log "x"\n  end\nend',
  );
  assert.equal(check?.line, 1);
  assert.equal(check?.severity, "error");
});

test("Windows line endings and emoji don't move a problem", () => {
  const script = 'when I start\n  say "Hi 😀!"\n  juggle # 😀\nend\n';
  assert.deepEqual(brief(script), ["2:2-8 error phrase.unknown-word"]);
  assert.deepEqual(brief(script.replace(/\n/g, "\r\n")), brief(script));
});

test("every problem is on letters its line has", () => {
  for (const script of [
    "when",
    "if",
    'say "',
    "end",
    "when I start\n\n\n",
    "learn to\nend",
    '@x = """\nwords',
    "{",
    "x".repeat(30_000),
    "jump\n".repeat(600),
  ]) {
    const lines = script.split("\n");
    for (const { line, start, end } of fileProblems(splat, script))
      assert.ok(
        line >= 0 && start >= 0 && end >= start && end <= lines[line]!.length,
        script.slice(0, 40),
      );
  }
});

test("a library that isn't there is a problem, and one that is isn't", () => {
  const script = 'import "treasure"\n\nwhen I start\n  dig it up\nend';
  assert.ok(brief(script).includes("0:0-17 error import.not-found"));
  assert.deepEqual(
    brief(script, (name) =>
      name === "treasure" ? "learn to dig it up\n  jump\nend" : undefined,
    ),
    [],
  );
});

test("another game's scripts are read with its words", () => {
  const words = splatFromJson(castle("vocabulary.json"));
  for (const name of ["dog", "guard", "thief"]) {
    const script = castle(`scripts/${name}.splatscript`);
    assert.deepEqual(fileProblems(words, script), [], name);
    assert.notDeepEqual(fileProblems(splat, script), [], name);
  }
});

test("a vocabulary that isn't one says why", () => {
  assert.throws(() => splatFromJson("["));
  assert.throws(() => splatFromJson("[]"), /isn't a vocabulary/);
  assert.throws(() => splatFromJson('{"words":[{"id":"x"}]}'));
});
