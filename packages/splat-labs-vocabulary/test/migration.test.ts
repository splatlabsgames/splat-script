import assert from "node:assert/strict";
import test from "node:test";
import { convertScript } from "@splatlabsgames/splat-script/migration";
import { createSplatScript } from "@splatlabsgames/splat-script";
import { SPLAT_LABS, splatLabsOwner } from "../src/index";

const context = {
  vocabulary: SPLAT_LABS,
  reading: {
    owner: splatLabsOwner({ game: "platformer", character: "enemy" }),
  },
};

test("migration distinguishes distance values from proximity predicates", () => {
  const source =
    'when I start\n  if the {Hero} is within 3 blocks\n    say "near"\n  end\n  if my distance to {Hero} is within 5\n    say "distance"\n  end\n  if my health is not under 3\n    say "healthy"';
  const result = convertScript(source, context);
  assert.equal(result.verified, true, JSON.stringify(result.notes));
  assert.match(result.converted, /if the \{Hero\} is within 3 blocks/);
  assert.match(result.converted, /if my distance to \{Hero\} <= 5/);
  assert.match(result.converted, /if not my health < 3/);
});

test("migration converts told settings without changing predicates", () => {
  const block = {
    ...context,
    reading: {
      owner: splatLabsOwner({ game: "platformer", character: "block" }),
    },
  };
  for (const command of [
    "{trigger id} hue is 90",
    "{trigger id} pass through is on",
  ]) {
    const result = convertScript('when "alarm"\n  ' + command, block);
    assert.equal(result.verified, true, JSON.stringify(result.notes));
    assert.match(result.converted, / = /);
  }
  const result = convertScript(
    "when I start\n  all {Blocks} opacity is 50",
    block,
  );
  assert.equal(result.verified, true, JSON.stringify(result.notes));
  assert.match(result.converted, /all \{Blocks\} opacity = 50/);
});

test("two-direction jumps use a comma and preserve their movement", () => {
  const current = createSplatScript(SPLAT_LABS);
  for (const line of [
    "jump toward the {Hero} up 3 blocks",
    "jump up 3 blocks toward the {Hero}",
    "jump away up 3 blocks",
    "jump up 3 blocks away",
    "jump left 2 blocks up 3 blocks",
    "jump up 3 blocks right 2 blocks",
  ]) {
    const result = convertScript("when I start\n  " + line, context);
    assert.equal(
      result.verified,
      true,
      line + ": " + JSON.stringify(result.notes),
    );
    assert.match(result.converted, /, /);
    assert.ok(
      current
        .parseStrict("when I start\n  " + line + "\nend", context.reading)
        .problems.some((p) => p.severity === "error"),
      line,
    );
  }
});

test("property increments are converted but a changed host command requires review", () => {
  for (const [property, direction, symbol] of [
    ["row", "up", "+"],
    ["column", "down", "-"],
  ] as const) {
    const result = convertScript(
      `when I start\n  my ${property} goes ${direction} by 2`,
      context,
    );
    // The legacy increment uses the core setter; the assignment uses the
    // host's my_row/my_column command. Generic AST equivalence cannot prove
    // that host behavior, so never silently mark this conversion verified.
    assert.equal(result.verified, false);
    assert.equal(result.status, "needs-review");
    assert.ok(
      result.notes.some((note) =>
        note.message.includes("execution tree differs"),
      ),
    );
    assert.ok(
      result.converted.includes(
        `my ${property} = my ${property} ${symbol} (2)`,
      ),
    );
  }
});

test("family counts in challenge tests keep their original meaning", () => {
  const owner = splatLabsOwner({ game: "platformer", character: "game" });
  const ids = new Map([
    [
      "dancers",
      {
        id: "Dancers",
        where: ["a family"],
        family: true as const,
        type: { list: "thing" as const },
        owner: context.reading.owner,
      },
    ],
  ]);
  for (const [old, symbol] of [
    ["is at least", ">="],
    ["is under", "<"],
  ]) {
    const source = `when "alarm"\n  test "At least two Dancers" if the remaining {Dancers} ${old} 2`;
    const result = convertScript(source, {
      vocabulary: SPLAT_LABS,
      reading: { owner, ids, scopes: { lends: true } },
    });
    assert.equal(result.verified, true, JSON.stringify(result.notes));
    assert.equal(result.status, "converted");
    assert.ok(result.converted.includes(`the remaining {Dancers} ${symbol} 2`));
    assert.ok(result.converted.includes('"At least two Dancers"'));
  }
});
