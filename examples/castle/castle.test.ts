import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { vocabularyData } from "@splatlabsgames/splat-script";

import {
  castleCast,
  castlePlayer,
  castleProblems,
  castleScript,
  type CastleNight,
  type CastleSave,
  startNight,
} from "./castle";

/** Plays on to the end, or until it is this many seconds in. */
function play(night: CastleNight, until = 120): string[] {
  const happened: string[] = [];
  while (!night.ending() && night.seconds < until)
    happened.push(...night.tick());
  return happened;
}

test("the castle's scripts read without a problem, and are laid out well", () => {
  assert.deepEqual(castleProblems(), []);
  for (const { source, owner } of castleCast())
    assert.equal(
      castleScript.format(source, owner).trimEnd(),
      source.trimEnd(),
    );
});

test("the castle does something for each of its words", () => {
  assert.deepEqual(castlePlayer.missing(), {
    steps: [],
    checks: [],
    properties: [],
  });
});

test("vocabulary.json has the castle's words, as write-vocabulary.ts writes them", () => {
  const file = new URL("vocabulary.json", import.meta.url);
  assert.deepEqual(
    JSON.parse(fs.readFileSync(file, "utf8")),
    JSON.parse(JSON.stringify(vocabularyData(castleScript.vocabulary))),
  );
});

test("a slip in a script is explained", () => {
  const [thief, ...others] = castleCast();
  assert.deepEqual(
    castleProblems([
      { ...thief!, source: "when the night starts\n  walk to the {Gait}\nend" },
      ...others,
    ]).slice(0, 1),
    [
      "Thief, line 2: Nothing in this game is called {Gait}. Did you mean {Gate}?",
    ],
  );
});

test("a night ends, and not always the same way", () => {
  const endings = new Set<string | undefined>();
  for (let seed = 0; seed < 1; seed += 0.05) {
    const night = startNight({ random: () => seed });
    play(night);
    endings.add(night.ending());
  }
  assert.deepEqual([...endings].sort(), [
    "The thief is away with 100 gold.",
    "The thief is caught.",
  ]);
});

test("a night saved halfway ends as it would have", () => {
  const random = () => 0.8;
  const whole = play(startNight({ random }));
  for (const at of [3, 6.5, 11, 14]) {
    const first = startNight({ random });
    const before = play(first, at);
    const saved = JSON.parse(JSON.stringify(first.save())) as CastleSave;
    assert.deepEqual([...before, ...play(startNight({ saved }))], whole);
  }
});
