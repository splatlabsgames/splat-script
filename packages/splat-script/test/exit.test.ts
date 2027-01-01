import assert from "node:assert/strict";
import test from "node:test";

import { createSplatScript, type ScriptEnding } from "../src/index";
import { createScriptPlayer } from "../src/player/index";
import { SPEC_GAME, SPEC_OWNERS } from "./fixtures/spec-game";
import { village } from "./support/village-player";

const exiting = createSplatScript(SPEC_GAME, { features: ["exit"] });
const owner = SPEC_OWNERS.person;
const start = (...steps: string[]) =>
  `when I start\n${steps.map((step) => `  ${step}`).join("\n")}\nend`;
const problems = (source: string, splat = exiting) =>
  splat
    .parse(source, { owner })
    .problems.map(
      ({ code, severity, stops }) => `${severity} ${code}${stops ? "!" : ""}`,
    );

/** Plays some scripts, and gives what they logged and how they ended. */
function play(...sources: string[]) {
  const endings: ScriptEnding[] = [];
  const lines: string[] = [];
  const player = createScriptPlayer(exiting, {
    exit: (ending) => endings.push(ending),
    starts(turn) {
      if (turn.fresh) turn.fire("when_start");
    },
  });
  player.log.listen(({ text }) => lines.push(text));
  const stage = player.stage(
    sources.map((source, index) => ({ id: `Script ${index}`, owner, source })),
    { random: () => 0.5 },
  );
  for (let tick = 0; tick < 40; tick += 1) stage.step();
  assert.equal(stage.tick, 40, "the clock goes on");
  return { endings, lines, ended: stage.ended };
}

test("every way to write it reads, and ends the game with its words and code", () => {
  const ends = (line: string) => {
    assert.deepEqual(problems(start("@n = 3", line)), [], line);
    return play(start("@n = 3", line)).endings;
  };
  assert.deepEqual(ends("exit"), [{ code: 0 }]);
  assert.deepEqual(ends('exit "Goodbye!"'), [{ words: "Goodbye!", code: 0 }]);
  assert.deepEqual(ends('exit "It broke", 1'), [
    { words: "It broke", code: 1 },
  ]);
  assert.deepEqual(ends("exit 1"), [{ code: 1 }]);
  assert.deepEqual(ends("exit -1"), [{ code: -1 }]);
  assert.deepEqual(ends("exit @n"), [{ code: 3 }]);
  assert.deepEqual(ends('exit "Bye (@n)", @n'), [{ words: "Bye 3", code: 3 }]);
});

test("its words can be a variable, before the code", () => {
  const ends = (line: string) => {
    const source = start(
      '@why = "It broke"',
      "@n = 3",
      '@to.say = "Bye"',
      line,
    );
    assert.deepEqual(problems(source), [], line);
    return play(source).endings;
  };
  assert.deepEqual(ends("exit @why, 1"), [{ words: "It broke", code: 1 }]);
  assert.deepEqual(ends("exit @why, @n"), [{ words: "It broke", code: 3 }]);
  assert.deepEqual(ends("exit @to.say, @n"), [{ words: "Bye", code: 3 }]);
  // Without a code after it, a variable is the code.
  assert.deepEqual(ends("exit @n"), [{ code: 3 }]);
  assert.deepEqual(problems(start("exit @why 1")), ["error text.needs-quotes"]);
});

test("a code past the limits is brought back to them", () => {
  assert.deepEqual(problems(start("exit 300")), ["warning amount.a-lot"]);
  assert.deepEqual(play(start("@n = 999", "exit @n")).endings, [{ code: 255 }]);
  assert.deepEqual(play(start("@n = -9", "exit @n")).endings, [{ code: -1 }]);
});

test("it ends at once: no line after it runs, and no other script", () => {
  const { lines, ended, endings } = play(
    start('log "one"'),
    `${start('log "two"', "leave", 'log "never"')}\n\nlearn to leave\n  exit "Bye", 2\nend`,
    start('log "never"'),
  );
  assert.deepEqual(lines, ["one", "two"]);
  assert.deepEqual(ended, { words: "Bye", code: 2 });
  assert.equal(endings.length, 1);
});

test("a rule that starts in the same turn does nothing after it", () => {
  const { lines } = play(
    `${start("exit")}\n\nwhen "alarm"\n  log "never"\nend`,
    start('broadcast "alarm"'),
  );
  assert.deepEqual(lines, []);
});

test("it is a step: outside a rule it is an error, and it needs a comma", () => {
  assert.notDeepEqual(problems("exit"), []);
  assert.notDeepEqual(problems(start('exit "It broke" 1')), []);
  assert.notDeepEqual(problems(start("exit now please")), []);
  assert.deepEqual(problems("learn to exit\n  wait 1 second\nend"), [
    "error learn.name-like-word",
  ]);
});

test("turned off, every exit stops the game, and the rest reads", () => {
  for (const line of ["exit", 'exit "Bye"', 'exit "Bye", 1', "exit 1"])
    assert.deepEqual(problems(start(line), village), ["error feature.off!"]);
  assert.deepEqual(
    village.stops(start("wait 1 second", "exit")).map((one) => one.line),
    [3],
  );
  assert.equal(
    village.stops(start("exit"))[0]!.message,
    "This game has exit turned off.",
  );
});

test("turned off, a function's name can still have it", () => {
  const cave = `learn to exit the cave\n  wait 1 second\nend\n${start("exit the cave")}`;
  const plain = `learn to exit\n  wait 1 second\nend\n${start("exit")}`;
  for (const source of [cave, plain]) {
    assert.deepEqual(problems(source, village), []);
    assert.deepEqual(village.stops(source), []);
  }
});

test("a player for a game with it on must say how a script ends the game", () => {
  assert.throws(() => createScriptPlayer(exiting), /say how a script ends/);
});
