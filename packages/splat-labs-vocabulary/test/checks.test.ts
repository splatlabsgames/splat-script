import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  createSplatScript,
  groupLines,
  phraseTokens,
  readScriptCondition,
  scriptChecksFor,
  vocabularyData,
  type ScriptProblem,
} from "@splatlabsgames/splat-script";

import {
  ADVENTURE_ENEMY,
  ADVENTURE_GAME,
  ADVENTURE_HERO,
  ADVENTURE_LEVEL,
  ADVENTURE_VILLAGER,
  PLATFORMER_ENEMY,
  PLATFORMER_GAME,
  PLATFORMER_HERO,
  PLATFORMER_LEVEL,
  SCRIPT_CONDITION_WORDS,
  SCRIPT_HERO_NEAR_BLOCKS,
  SPLAT_LABS,
  SPLAT_LABS_MESSAGES,
  splatLabsOwner,
  type SplatLabsOwner,
} from "../src/index";

const splat = createSplatScript(SPLAT_LABS);

const BLOCK: SplatLabsOwner = { game: "platformer", character: "block" };
const OBJECT: SplatLabsOwner = { game: "platformer", character: "object" };
const OWNERS: readonly SplatLabsOwner[] = [
  ADVENTURE_ENEMY,
  ADVENTURE_VILLAGER,
  ADVENTURE_GAME,
  ADVENTURE_LEVEL,
  ADVENTURE_HERO,
  PLATFORMER_ENEMY,
  PLATFORMER_GAME,
  PLATFORMER_LEVEL,
  PLATFORMER_HERO,
  BLOCK,
  OBJECT,
];

/** What the check after "if" reads as, and what was said about it. */
function check(text: string, owner: SplatLabsOwner, with_ = splat) {
  const lexed = with_.lex(text.startsWith("if ") ? text : `if ${text}`);
  const [line] = groupLines(with_, lexed.tokens, lexed.lines);
  const problems: ScriptProblem[] = [];
  const condition = readScriptCondition(
    with_,
    phraseTokens(with_, line.tokens.slice(1)),
    { ...line.text, number: 1 },
    splatLabsOwner(owner),
    problems,
  );
  return { condition, problems };
}

/** The one check a line asks, when nothing is wrong with it. */
function atom(text: string, owner: SplatLabsOwner) {
  const { condition, problems } = check(text, owner);
  assert.deepEqual(problems, [], text);
  assert.equal(condition?.atoms.length, 1, text);
  return condition?.atoms[0];
}

/** The one thing wrong with a check. */
function problem(text: string, owner: SplatLabsOwner) {
  const { condition, problems } = check(text, owner);
  assert.equal(condition, null, text);
  assert.equal(problems.length, 1, text);
  return problems[0];
}

test("every check's example reads for everyone it is listed for", () => {
  for (const word of SCRIPT_CONDITION_WORDS) {
    const owners = OWNERS.filter(
      (owner) =>
        word.characters.includes(owner.character) &&
        (!word.games || word.games.includes(owner.game)),
    );
    assert.ok(owners.length > 0, word.id);
    for (const owner of owners) {
      const { condition, problems } = check(word.example, owner);
      assert.deepEqual(
        problems.map((each) => each.message),
        [],
        `${word.id} for ${owner.game} ${owner.character}`,
      );
      assert.ok(condition, word.id);
    }
  }
});

test("the checks an owner is offered are its kind's, in its game", () => {
  const ids = (owner: SplatLabsOwner) =>
    scriptChecksFor(splat, splatLabsOwner(owner)).map((each) => each.id);
  assert.ok(ids(PLATFORMER_ENEMY).includes("tilting"));
  assert.ok(!ids(ADVENTURE_ENEMY).includes("tilting"));
  assert.ok(ids(ADVENTURE_ENEMY).includes("burrow_phase"));
  // An attached part's root burrows for it.
  assert.ok(
    !ids({ ...ADVENTURE_ENEMY, attachedPart: true }).includes("burrow_phase"),
  );
  assert.ok(ids(ADVENTURE_GAME).includes("thing_is"));
  assert.ok(!ids(ADVENTURE_VILLAGER).includes("thing_is"));
  assert.deepEqual(ids(BLOCK), ["switch_is"]);
});

test("how near the hero is", () => {
  assert.deepEqual(atom("the {Hero} is near", ADVENTURE_ENEMY), {
    kind: "hero_within",
    blocks: SCRIPT_HERO_NEAR_BLOCKS,
  });
  assert.deepEqual(atom("the {Hero} is far away", ADVENTURE_ENEMY), {
    kind: "hero_within",
    blocks: SCRIPT_HERO_NEAR_BLOCKS,
    not: true,
  });
  assert.deepEqual(atom("the {Hero} is not within 5 blocks", ADVENTURE_ENEMY), {
    kind: "hero_within",
    blocks: 5,
    not: true,
  });
  assert.deepEqual(atom("I am near the {Hero}", ADVENTURE_VILLAGER), {
    kind: "hero_within",
    blocks: SCRIPT_HERO_NEAR_BLOCKS,
  });
  // The plain word reads as the ID does.
  assert.deepEqual(
    atom("the hero is near", ADVENTURE_ENEMY),
    atom("the {Hero} is near", ADVENTURE_ENEMY),
  );
});

test("how near two things are", () => {
  assert.deepEqual(
    atom("the {Door} is within 5 blocks of me", ADVENTURE_ENEMY),
    { kind: "within", who: { id: "Door" }, to: "me", blocks: 5 },
  );
  assert.deepEqual(atom("{Goblin} is far from the {Door}", ADVENTURE_GAME), {
    kind: "within",
    who: { id: "Goblin" },
    to: { id: "Door" },
    blocks: SCRIPT_HERO_NEAR_BLOCKS,
    not: true,
  });
  assert.deepEqual(atom("the {Hero} is near the {Old well}", ADVENTURE_LEVEL), {
    kind: "within",
    who: "hero",
    to: { id: "Old well" },
    blocks: SCRIPT_HERO_NEAR_BLOCKS,
  });
  assert.deepEqual(
    atom("all {Heroes} are within 5 blocks of the {Gate}", ADVENTURE_GAME),
    { kind: "near_thing", id: "Gate", blocks: 5, every: true },
  );
  // A game or a level has no place of its own.
  assert.equal(
    problem("the {Hero} is near", ADVENTURE_GAME).message,
    'In the game script, say what the {Hero} is near with its ID, like "the {Hero} is near the {Old well}".',
  );
  assert.equal(
    problem("{Door} is near me", ADVENTURE_LEVEL).message,
    'A level script has no place of its own. Say what {Door} is near, like "{Door} is near the {Hero}".',
  );
  assert.equal(
    problem("{Door} is near {door}", ADVENTURE_ENEMY).code,
    "splat-labs/check-near-itself",
  );
});

test("doors, chests and switches", () => {
  assert.deepEqual(atom("the {North door} is locked", ADVENTURE_GAME), {
    kind: "thing_is",
    id: "North door",
    what: "locked",
  });
  assert.deepEqual(atom("the {Chest} is not closed", ADVENTURE_LEVEL), {
    kind: "thing_is",
    id: "Chest",
    what: "open",
  });
  assert.deepEqual(atom("{Switch 1} is off", BLOCK), {
    kind: "switch_is",
    id: "Switch 1",
    not: true,
  });
  assert.equal(
    problem("{Door} is locked", ADVENTURE_ENEMY).code,
    "splat-labs/check-locked-place-only",
  );
  assert.equal(
    problem("{Door} is purple", ADVENTURE_GAME).code,
    "splat-labs/check-thing-states",
  );
  // A @variable that points at a thing is checked as the thing is.
  const doors = atom("all @doors are locked", ADVENTURE_GAME);
  assert.equal(doors?.kind, "thing_is");
  assert.equal(doors?.each, "all");
});

test("what the hero carries", () => {
  assert.deepEqual(atom("the {Hero} has at least 10 coins", ADVENTURE_GAME), {
    kind: "hero_has",
    what: "coins",
    count: 10,
  });
  assert.deepEqual(atom('the {Hero} has "health egg"', ADVENTURE_VILLAGER), {
    kind: "hero_has",
    what: "item",
    count: 1,
    item: "health_egg",
  });
  assert.deepEqual(atom("the {Hero} has not the {Gold key}", ADVENTURE_LEVEL), {
    kind: "hero_has",
    what: "id",
    count: 1,
    id: "Gold key",
    not: true,
  });
  const none = problem('the {Hero} has "anvil"', ADVENTURE_GAME);
  assert.equal(none.code, "splat-labs/check-hero-has-item");
  assert.deepEqual(none.data, { name: "anvil" });
  assert.equal(
    problem("the {Hero} has 1 coins", ADVENTURE_GAME).message,
    'Write "at least" before the number, like "the {Hero} has at least 1 coin".',
  );
  assert.equal(
    problem("the {Hero} has at least 10 coins", PLATFORMER_ENEMY).code,
    "splat-labs/check-hero-has-owner",
  );
  // Once the hero is named, a later check can say "they".
  const { condition, problems } = check(
    "the {Hero} is near the {Well} and they have 5 coins",
    ADVENTURE_GAME,
  );
  assert.equal(condition, null);
  assert.equal(problems[0].code, "splat-labs/check-hero-has-at-least");
  assert.equal(
    check(
      "the {Hero} is near the {Well} and they have at least 5 coins",
      ADVENTURE_GAME,
    ).condition?.atoms[1].kind,
    "hero_has",
  );
});

test("families, messages and playing online", () => {
  assert.deepEqual(atom("the remaining {Ghosts} is under 3", ADVENTURE_GAME), {
    kind: "family_left",
    id: "Ghosts",
    op: "lt",
    value: 3,
  });
  assert.deepEqual(atom("the number of {Heroes} is 2", PLATFORMER_HERO), {
    kind: "family_left",
    id: "Heroes",
    op: "eq",
    value: 2,
    every: true,
  });
  assert.equal(
    problem("the number of {Ghosts} is 2", ADVENTURE_GAME).code,
    "splat-labs/check-number-of-heroes-only",
  );
  assert.deepEqual(atom("message is from a boss", ADVENTURE_ENEMY), {
    kind: "message_from",
    from: "boss",
  });
  assert.deepEqual(atom("sender is making deals", ADVENTURE_VILLAGER), {
    kind: "message_from",
    from: "deals",
  });
  // A message is from someone, and it is its sender who makes deals.
  for (const mixed of ["message is making deals", "sender is from a boss"]) {
    assert.equal(
      problem(mixed, ADVENTURE_VILLAGER).code,
      "splat-labs/check-message-from",
    );
  }
  assert.equal(
    problem("message is not from me", ADVENTURE_ENEMY).code,
    "splat-labs/check-message-not",
  );
  assert.deepEqual(atom("the game is offline", PLATFORMER_GAME), {
    kind: "online",
    not: true,
  });
  assert.equal(
    problem("the game is online", PLATFORMER_ENEMY).code,
    "splat-labs/check-online-owner",
  );
});

test("what I am", () => {
  assert.deepEqual(atom("I am underground", ADVENTURE_ENEMY), {
    kind: "burrow_phase",
    phase: "underground",
  });
  assert.equal(
    problem("I am underground", { ...ADVENTURE_ENEMY, attachedPart: true })
      .code,
    "splat-labs/check-burrow-owner",
  );
  assert.deepEqual(atom("I am not tilting", PLATFORMER_ENEMY), {
    kind: "tilting",
    not: true,
  });
  assert.equal(
    problem("I am tilting", ADVENTURE_ENEMY).code,
    "splat-labs/check-tilting-owner",
  );
  assert.deepEqual(atom("I am below the map", BLOCK), { kind: "below_map" });
  assert.deepEqual(atom("I am spinning", ADVENTURE_VILLAGER), {
    kind: "spinning",
  });
  assert.deepEqual(atom("I see the {Hero}", ADVENTURE_ENEMY), {
    kind: "see_hero",
  });
  assert.deepEqual(atom("the {Hero} is out of sight", ADVENTURE_ENEMY), {
    kind: "see_hero",
    not: true,
  });
  assert.deepEqual(atom("I see the {Hero} within 5 blocks", PLATFORMER_ENEMY), {
    kind: "hero_within",
    blocks: 5,
  });
});

test("my settings are values, checked as their steps set them", () => {
  assert.equal(atom("my health < 50%", ADVENTURE_ENEMY)?.kind, "variable");
  assert.equal(atom("my look == dark", ADVENTURE_ENEMY)?.kind, "value");
  // A weapon only a Platformer has can't be checked in an Adventure.
  assert.equal(
    atom("my weapon == lobbed shot", PLATFORMER_ENEMY)?.kind,
    "value",
  );
  const weapon = problem("my weapon == lobbed shot", ADVENTURE_ENEMY);
  assert.equal(weapon.code, "splat-labs/check-weapon-choices");
  assert.match(
    weapon.message,
    /, or a weapon of your own by its name in quotes\.$/,
  );
  assert.doesNotMatch(weapon.message, /lobbed shot/);
  // A character's speed is a word; a block's, a number.
  assert.equal(atom("my speed == fast", ADVENTURE_ENEMY)?.kind, "value");
  assert.equal(atom("my speed > 2", BLOCK)?.kind, "variable");
  assert.equal(
    problem("my health ==", ADVENTURE_ENEMY).message,
    'Check "my health" against a number, like "my health < 50".',
  );
  // A "my" that names nothing of mine is a slip.
  assert.equal(
    problem("my rows == 2", ADVENTURE_ENEMY).message,
    'I can\'t check "my rows". Did you mean "my row"?',
  );
  assert.equal(
    problem("my mood == 2", ADVENTURE_GAME).message,
    'In the game script, "my" is the game itself, and it has no "mood" to check.',
  );
});

test("the games' examples are in Splat Script's own messages", () => {
  assert.equal(
    problem("", ADVENTURE_ENEMY).message,
    '"if" needs something to check, like "if the {Hero} is near".',
  );
  assert.equal(
    problem("I am lost", ADVENTURE_ENEMY).message,
    'I don\'t understand that check. Try one like "my health < 50", "the {Hero} is near" or "a 1 in 3 chance".',
  );
});

test("every message the check code names exists, and each is used", () => {
  const source = readFileSync(
    new URL("../src/check-hooks.ts", import.meta.url),
    "utf8",
  );
  const named = new Set([
    ...[...source.matchAll(/"(check-[a-z-]+)"/g)].map(
      ([, code]) => `splat-labs/${code}`,
    ),
    ...[...source.matchAll(/"(splat-labs\/check-[a-z-]+)"/g)].map(
      ([, code]) => code,
    ),
  ]);
  const written = Object.keys(SPLAT_LABS_MESSAGES).filter((code) =>
    code.startsWith("splat-labs/check-"),
  );
  for (const code of named)
    assert.ok(Object.hasOwn(SPLAT_LABS_MESSAGES, code), code);
  for (const code of written)
    // A weapon's choices are named by its property, as data.
    assert.ok(
      named.has(code) || code === "splat-labs/check-weapon-choices",
      code,
    );
});

test("the vocabulary's data alone reads the language's checks", () => {
  const data = createSplatScript(
    JSON.parse(JSON.stringify(vocabularyData(SPLAT_LABS))),
  );
  assert.deepEqual(
    check("my health < 50", ADVENTURE_ENEMY, data).condition?.atoms,
    check("my health < 50", ADVENTURE_ENEMY).condition?.atoms,
  );
  // The games' own checks are read by their code, so not without it.
  assert.equal(
    check("the {Hero} is near", ADVENTURE_ENEMY, data).problems[0].code,
    "check.not-understood",
  );
});
