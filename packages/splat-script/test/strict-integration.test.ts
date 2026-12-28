import assert from "node:assert/strict";
import test from "node:test";

import { createSplatScript } from "../src/index";
import { SPEC_GAME, SPEC_OWNERS } from "./fixtures/spec-game";
import { playVillage } from "./support/village-player";

const language = createSplatScript(SPEC_GAME);
function run(source: string, seconds = 2) {
  const parsed = language.parseStrict(source, { owner: SPEC_OWNERS.person });
  assert.deepEqual(
    parsed.problems.filter((problem) => problem.severity === "error"),
    [],
  );
  return playVillage([{ who: "Baker", owner: "person", source }], seconds);
}

test("the real parser and player use comparison, not, and, or precedence", () => {
  const result = run(`when I start
  @x = 3
  if 2 <= @x and not ("a" == "b" or nothing != nothing)
    log "values"
  end
  if @x == 3 or @x == 1 and @x == 9
    log "precedence"
  end
  if (@x == 3 or @x == 1) and @x == 9
    log "wrong"
  end
  if (1 + 2) == @x and 50% < my health
    log "math"
  end
end`);
  assert.deepEqual(
    result.map((line) => line.text),
    ["values", "precedence", "math"],
  );
});

test("grouped conditions skip suspended and side-effecting calls", () => {
  const result = run(
    `learn to touch
  @calls = @calls + 1
  wait 1 second
  give back yes
end
when I start
  @calls = 0
  if 1 == 1 or (touch == yes and 2 == 2)
    log "skip @calls"
  end
  if 1 == 2 and (touch == yes or 2 == 2)
    log "wrong"
  end
  if not (1 == 2 or touch == no)
    log "called @calls"
  end
end`,
    3,
  );
  assert.deepEqual(
    result.map(({ text }) => text),
    ["skip 0", "called 1"],
  );
  assert.equal(result[0]!.seconds, 0);
  assert.ok(result[1]!.seconds >= 1);
});

test("repeat until preserves short circuiting across suspended functions", () => {
  const result = run(
    `learn to ready
  @calls = @calls + 1
  wait 0.5 seconds
  give back yes
end
when I start
  @calls = 0
  @round = 0
  repeat until @round == 1 and (ready == yes or @round == 3)
    @round = @round + 1
  end
  log "@round @calls"
end`,
    2,
  );
  assert.deepEqual(
    result.map(({ text }) => text),
    ["1 1"],
  );
  assert.ok(result[0]!.seconds >= 0.5);
});

test("invalid strict headers never expose their guarded bodies as executable steps", () => {
  for (const source of [
    'when I start\n  if @x = 1\n    log "unsafe"\n  end\nend',
    'when I start\n  if @x === 1\n    log "unsafe"\n  end\nend',
    'when I start\n  if @x is 1\n    log "unsafe"\n  end\nend',
    'when I start\n  if @x == 1\n    log "unsafe"',
  ]) {
    const parsed = language.parseStrict(source, { owner: SPEC_OWNERS.person });
    assert.ok(parsed.problems.some((problem) => problem.severity === "error"));
    assert.deepEqual(parsed.rules, []);
    assert.deepEqual(parsed.setup, []);
  }
});

test("commas delimit parameter, argument, list, and builtin values", () => {
  const result = run(`learn to combine with @a, @b
  give back @a + @b
end
when I start
  @answer = combine with 3, 4
  @other = combine with @b = 5, @a = 2
  @small = the smaller of 3, 7
  @names = "Jan", "Feb", "Mar"
  log "@answer @other @small @names"
end`);
  assert.deepEqual(
    result.map(({ text }) => text),
    ["7 7 3 Jan, Feb and Mar"],
  );
  for (const call of [
    "combine 3, 4",
    "combine with 3 4",
    "combine with 3 and 4",
    "combine with 3,",
  ]) {
    const parsed = language.parseStrict(
      `learn to combine with @a, @b\n  give back @a + @b\nend\nwhen I start\n  @x = ${call}\nend`,
      { owner: SPEC_OWNERS.person },
    );
    assert.ok(
      parsed.problems.some((p) => p.severity === "error"),
      call,
    );
  }
});

test("a comparison cannot borrow English words after its symbol", () => {
  for (const check of ["@x == over 3", "@x != under 3", "@x == at least 3"]) {
    assert.ok(
      language
        .parseStrict(
          `when I start\n  if ${check}\n    log \"wrong\"\n  end\nend`,
          { owner: SPEC_OWNERS.person },
        )
        .problems.some((problem) => problem.severity === "error"),
      check,
    );
  }
});

test("one setting per line prevents partial execution of a compact setting", () => {
  const parsed = language.parseStrict(
    "when I start\n  my opacity = 20, opacity = 40\nend",
    { owner: SPEC_OWNERS.person },
  );
  assert.ok(
    parsed.problems.some(
      (problem) => problem.code === "strict.setting.compact",
    ),
  );
  assert.deepEqual(parsed.rules, []);
});

test("oversized strict scripts cannot execute a truncated prefix", () => {
  const tiny = createSplatScript({
    name: "tiny",
    limits: { characters: 40, lines: 3 },
  });
  for (const source of [
    'when "go"\n  log "' + "x".repeat(41) + '"\nend',
    'when "go"\n  log "ok"\nend\n# extra',
  ]) {
    const parsed = tiny.parseStrict(source, { owner: { traits: {} } });
    assert.deepEqual(parsed.rules, []);
    assert.ok(
      parsed.problems.some((problem) =>
        problem.code?.startsWith("lex.too-many"),
      ),
    );
  }
});

test("percent operands require a percent-capable property on either side", () => {
  for (const condition of ["my health < 50%", "50% > my health"])
    run(`when I start\n  if ${condition}\n    log "low"\n  end\nend`);
  for (const condition of ["@x < 50%", "50% > @x", "50% == 50"]) {
    assert.ok(
      language
        .parseStrict(
          `when I start\n  if ${condition}\n    log "wrong"\n  end\nend`,
          { owner: SPEC_OWNERS.person },
        )
        .problems.some((problem) => problem.severity === "error"),
      condition,
    );
  }
});
