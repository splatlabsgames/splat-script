import assert from "node:assert/strict";
import test from "node:test";

import { SPEC_OWNERS } from "./fixtures/spec-game";
import { QUIET, villagePlayer } from "./support/village-player";

const owner = SPEC_OWNERS.person;

/** The tick after which a cast has nothing left to do, or null in 10 seconds. */
function idleAfter(...sources: string[]): number | null {
  const stage = villagePlayer.stage(
    sources.map((source, index) => ({ id: `Script ${index}`, owner, source })),
    { random: () => 0.5 },
  );
  assert.equal(stage.idle, false, "nothing has had its turn yet");
  for (let tick = 0; tick < 200; tick += 1) {
    stage.step(() => QUIET);
    if (stage.idle) return stage.tick;
  }
  return null;
}

test("a cast is idle once its rules are done", () => {
  assert.equal(idleAfter("when I start\n  log 1\nend"), 1);
  assert.equal(idleAfter("when I start\n  wait 1 second\nend"), 21);
});

test("a timer still to come keeps it going", () => {
  assert.equal(idleAfter("every 1 second\n  @n = 1\nend"), null);
  assert.ok(idleAfter("after 2 seconds\n  log 1\nend")! >= 40);
  assert.equal(
    idleAfter("when I start\n  repeat forever\n    @n = 1\n  end\nend"),
    null,
  );
});

test("what one script sets off in another is waited for", () => {
  const waits = (event: string) => `${event}\n  wait 1 second\nend`;
  const after = (set: string, event: string) =>
    idleAfter(waits(event), `when I start\n  ${set}\nend`)!;
  assert.ok(after('broadcast "alarm"', 'when "alarm"') > 20);
  assert.ok(after("@count = 3", "when @count == 3") > 20);
  assert.ok(
    idleAfter(
      `my @count = 0\n\n${waits("when my @count == 3")}\n\nwhen I start\n  my @count = 3\nend`,
    )! > 20,
  );
});
