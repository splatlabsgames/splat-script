import assert from "node:assert/strict";
import test from "node:test";
import { convertScript } from "@splatlabsgames/splat-script/migration";
import { createSplatScript } from "@splatlabsgames/splat-script";
import { SPLAT_LABS as SPLAT_LABS_2 } from "@splatlabsgames/splat-labs-vocabulary-2";
import { SPLAT_LABS, splatLabsOwner } from "../src/index";

// These scripts are of the first generation, and the vocabulary as the
// second had it is the released one.
const context = {
  from: 1 as const,
  vocabulary: SPLAT_LABS,
  previous: SPLAT_LABS_2,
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
      from: 1,
      vocabulary: SPLAT_LABS,
      previous: SPLAT_LABS_2,
      reading: { owner, ids, scopes: { lends: true } },
    });
    assert.equal(result.verified, true, JSON.stringify(result.notes));
    assert.equal(result.status, "converted");
    assert.ok(result.converted.includes(`the remaining {Dancers} ${symbol} 2`));
    assert.ok(result.converted.includes('"At least two Dancers"'));
  }
});

// Generation 2 to 3: the words about messages.

const second = { vocabulary: SPLAT_LABS, previous: SPLAT_LABS_2 };
const owned = (character: "enemy" | "block" | "villager" | "hero") => ({
  ...second,
  reading: {
    owner: splatLabsOwner({
      game: character === "block" ? "platformer" : "adventure",
      character,
      ...(character === "enemy" ? { family: "Goblins" } : {}),
    }),
  },
});

test("the games' checks on who sent a message get their new words", () => {
  const enemy = convertScript(
    'when "alarm"\n  if trigger is from a boss or not trigger is from me\n    say "Who?"\n  end\nend',
    owned("enemy"),
  );
  assert.equal(enemy.verified, true, JSON.stringify(enemy.notes));
  assert.equal(enemy.status, "converted");
  assert.match(
    enemy.converted,
    /if message is from a boss or not message is from me/,
  );
  const villager = convertScript(
    'when "shop"\n  if trigger is making deals\n    say "A deal!"\n  end\nend',
    owned("villager"),
  );
  assert.equal(villager.verified, true, JSON.stringify(villager.notes));
  assert.match(villager.converted, /if sender is making deals/);
});

test("the block a rule happened at is the message's target", () => {
  const block = convertScript(
    'when I get hit from below\n  {trigger id} hue = 90\n  trigger "bump" with @block = {trigger id}\nend',
    owned("block"),
  );
  assert.equal(block.verified, true, JSON.stringify(block.notes));
  assert.equal(
    block.converted,
    'when I get hit from below\n  {message target} hue = 90\n  broadcast "bump" with @block = {message target}\nend',
  );
  // In a rule a script started, it is who sent the message.
  const heard = convertScript(
    'when "bump"\n  {trigger id} hue = 90\nend',
    owned("block"),
  );
  assert.equal(heard.verified, true, JSON.stringify(heard.notes));
  assert.match(heard.converted, /\{sender\} hue = 90/);
});

test("what the game brings a rule is read from its message", () => {
  const hero = convertScript(
    'when I gain a skill\n  if trigger skill == \"dash\"\n    say "Now I can (trigger skill)!"\n  end\nend',
    owned("hero"),
  );
  assert.equal(hero.verified, true, JSON.stringify(hero.notes));
  assert.equal(
    hero.converted,
    'when I gain a skill\n  if message skill == \"dash\"\n    say "Now I can (message skill)!"\n  end\nend',
  );
  const enemy = convertScript(
    'when I start\n  trigger my family\n  say "Hi"\nend',
    owned("enemy"),
  );
  assert.equal(enemy.verified, true, JSON.stringify(enemy.notes));
  assert.equal(enemy.converted, 'when I start\n  parent\n  say "Hi"\nend');
});

test("a value said with no quotes is checked, though its words are kept with a capital", () => {
  const said = convertScript(
    'when "cheer"\n  say trigger @words\n  say trigger name\nend',
    owned("enemy"),
  );
  assert.equal(said.verified, true, JSON.stringify(said.notes));
  assert.equal(said.status, "converted");
  assert.equal(
    said.converted,
    'when "cheer"\n  say message @words\n  say sender name\nend',
  );
});

test("a script that has only today's words is left alone", () => {
  const source =
    'when "alarm"\n  if message is from a boss\n    broadcast "run" and go\n  end\nend';
  const result = convertScript(source, owned("enemy"));
  assert.equal(result.status, "current", JSON.stringify(result.notes));
  assert.equal(result.converted, source);
});
