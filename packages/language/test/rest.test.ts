import assert from "node:assert/strict";
import test from "node:test";

import { SPEC_OWNERS } from "./fixtures/spec-game";
import { QUIET, villagePlayer } from "./support/village-player";

const owner = SPEC_OWNERS.person;
const cast = (scripts: Record<string, string>) =>
  Object.entries(scripts).map(([id, source]) => ({ id, owner, source }));
const stageOf = (scripts: Record<string, string>) =>
  villagePlayer.stage(cast(scripts), { random: () => 0.5 });

type Stage = ReturnType<typeof stageOf>;
const go = (stage: Stage, ticks: number) => {
  for (let tick = 0; tick < ticks; tick += 1) stage.step(() => QUIET);
};

const WAITS = `every 30 seconds
  log "Still here"
end

when I start
  wait 1 second
  @done = yes
end`;

test("a script that rests stops where it is, and its waits stand still", () => {
  const stage = stageOf({ Baker: WAITS });
  go(stage, 10);
  stage.rest("baker");
  go(stage, 500);
  assert.equal(stage.variables.done, undefined);
  stage.wake("Baker");
  go(stage, 10);
  assert.equal(stage.variables.done, undefined);
  go(stage, 1);
  assert.equal(stage.variables.done, true);
});

test("its timers don't catch up when it wakes", () => {
  const counts = `my @rounds = 0

every 1 second
  my @rounds = my @rounds + 1
  @count = my @rounds
end`;
  const stage = stageOf({ Baker: counts });
  go(stage, 21);
  assert.equal(stage.variables.count, 1);
  stage.rest("Baker");
  go(stage, 200);
  stage.wake("Baker");
  go(stage, 19);
  assert.equal(stage.variables.count, 1);
  go(stage, 1);
  assert.equal(stage.variables.count, 2);
});

test("it hears no trigger and isn't waited for, and is read and set as ever", () => {
  const stage = stageOf({
    Baker: `my @loaves = 3

when "alarm"
  @heard = yes
end

learn bake
  @baked = yes
end`,
    Miller: `when I start
  wait 1 second
  broadcast "alarm"
  {Baker} bake
  @loaves = {Baker}'s @loaves
  {Baker}'s @loaves = 8
end`,
  });
  go(stage, 1);
  stage.rest("Baker");
  go(stage, 30);
  assert.equal(stage.variables.loaves, 3);
  stage.wake("Baker");
  go(stage, 5);
  assert.equal(stage.variables.heard, undefined);
  assert.equal(stage.variables.baked, undefined);
  assert.equal(stage.state("Baker")?.mine?.loaves, 8);
});

test("a save keeps who rests, and for how long", () => {
  const scripts = { Baker: WAITS, Miller: "when I start\n  @here = yes\nend" };
  const stage = stageOf(scripts);
  go(stage, 10);
  stage.rest("Baker");
  go(stage, 100);
  const saved = JSON.parse(JSON.stringify(stage.save()));
  assert.deepEqual(saved.resting, ["Baker"]);
  assert.deepEqual(saved.rested, { Baker: 100 });
  const again = villagePlayer.stage(cast(scripts), { saved });
  go(again, 100);
  assert.equal(again.variables.done, undefined);
  again.wake("Baker");
  go(again, 11);
  assert.equal(again.variables.done, true);
  assert.deepEqual(Object.keys(again.save()).includes("resting"), false);
});

test("a stage where nobody rests saves nothing about it", () => {
  const stage = stageOf({ Baker: WAITS });
  go(stage, 3);
  assert.deepEqual(Object.keys(stage.save()), ["tick", "variables", "states"]);
});

test("one that rests is no reason to go on", () => {
  const stage = stageOf({ Baker: WAITS });
  go(stage, 5);
  assert.equal(stage.idle, false);
  stage.rest("Baker");
  go(stage, 1);
  assert.equal(stage.idle, true);
  stage.wake("Baker");
  assert.equal(stage.idle, false);
});

test("a stage is settled when only a timer is still to come", () => {
  const stage = stageOf({ Baker: WAITS });
  assert.equal(stage.settled, false, "nothing has had its turn yet");
  go(stage, 10);
  assert.equal(stage.settled, false, "a rule is waiting");
  go(stage, 13);
  assert.equal(stage.settled, true);
  assert.equal(stage.idle, false);
  stage.setVariable("count", 1);
  assert.equal(stage.settled, false, "a rule may start for it");
  go(stage, 1);
  assert.equal(stage.settled, true);
});
