import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  defineVocabulary,
  SCRIPT_ME_ID,
} from "../src/index";
import { createScriptPlayer, type ScriptPlayer } from "../src/player/index";
import { SPEC_GAME, SPEC_OWNERS } from "./fixtures/spec-game";
import {
  QUIET,
  type Village,
  villagePlayer,
  type VillageWorld,
} from "./support/village-player";

// Rules a script starts itself, with "do" and "parent": that they run, who
// their sender is and what their message brings, and who {Siblings} are.

const rule = (first: string, ...steps: string[]) =>
  [first, ...steps.map((step) => `  ${step}`), "end", ""].join("\n");

type Member = { source: string; family?: string };

/**
 * Plays a cast for some seconds, and gives what they wrote with `log`:
 * "Chief: hello". A member's `family` is the Goblins' script.
 */
function logged(
  cast: Record<string, Member | string>,
  seconds = 1,
  world: (second: number) => Partial<VillageWorld> = () => ({}),
  player: ScriptPlayer<Village> = villagePlayer,
): string[] {
  const said: string[] = [];
  const stop = player.log.listen(({ who, text }) =>
    said.push(`${who.replace(/[{}]/g, "")}: ${text}`),
  );
  try {
    const stage = player.stage(
      Object.entries(cast).map(([id, each]) => {
        const { source, family } =
          typeof each === "string" ? { source: each, family: undefined } : each;
        return {
          id,
          owner: SPEC_OWNERS.person,
          source,
          ...(family === undefined
            ? {}
            : { families: ["Goblins"], given: { family } }),
        };
      }),
      { random: () => 0.5 },
    );
    while (stage.tick < seconds * 20)
      stage.step(() => ({ ...QUIET, ...world(stage.tick / 20) }));
  } finally {
    stop();
  }
  return said;
}

test("do starts a rule at once, and the line waits for it to end", () => {
  assert.deepEqual(
    logged(
      {
        Baker:
          rule(
            "when I start",
            'log "one"',
            "do after 30 seconds",
            'log "three"',
          ) + rule("after 30 seconds", "wait 1 second", 'log "two"'),
      },
      3,
    ),
    ["Baker: one", "Baker: two", "Baker: three"],
  );
});

test("a rule that starts itself stops 16 deep", () => {
  const said = logged({
    Baker:
      "my @deep = 0\n" +
      rule("when I start", "@deep = @deep + 1", "do when I start") +
      rule("after 0.5 seconds", 'log "@deep deep"'),
  });
  assert.deepEqual(said, ["Baker: 17 deep"]);
});

test("a started rule has a sender and a message of its own", () => {
  assert.deepEqual(
    logged({
      Baker:
        rule(
          'when "alarm"',
          'log "alarm: message @floor, message 1st value, sender name"',
          "if {sender} == {me}",
          '  log "sent by me"',
          "end",
          'do when "fire" with 7, 8',
          'log "after: message @floor, sender name"',
        ) +
        rule(
          'when "fire"',
          'log "fire: message @floor, message 2nd value, sender name"',
        ),
      Miller: rule("when I start", 'broadcast "alarm" with @floor = 2'),
    }),
    [
      "Baker: alarm: 2, 2, Miller",
      "Baker: fire: , 8, Baker",
      "Baker: after: 2, Miller",
    ],
  );
});

test("the game sends a rule it starts by itself", () => {
  assert.deepEqual(
    logged({
      Baker: rule(
        "when I start",
        'log "from sender name, sender id"',
        "if {sender} == nothing",
        '  log "no thing"',
        "end",
        'log "brought message @floor."',
      ),
    }),
    [
      "Baker: from The village, The village",
      "Baker: no thing",
      "Baker: brought .",
    ],
  );
});

test("parent runs the family's steps, with what the rule was given", () => {
  const family =
    rule("when I start", 'log "family start: message @by, sender name"') +
    rule('when "alarm"', 'log "family alarm: message @floor, sender name"') +
    rule("learn to cheer with @times", 'log "family cheers @times"');
  assert.deepEqual(
    logged({
      Chief: {
        family,
        source:
          rule(
            'when "alarm"',
            'log "chief alarm"',
            // The same rule: what this one got is passed on.
            "parent",
            // Another rule: it gets what the line gives, from the chief.
            "parent when I start with @by = 4",
            "parent cheer with 2",
            "cheer with 3",
          ) + rule("learn to cheer with @times", 'log "chief cheers @times"'),
      },
      Miller: rule("when I start", 'broadcast "alarm" with @floor = 2'),
    }),
    [
      "Chief: family start: , The village",
      "Chief: chief alarm",
      "Chief: family alarm: 2, Miller",
      "Chief: family start: 4, Chief",
      "Chief: family cheers 2",
      "Chief: chief cheers 3",
    ],
  );
});

test("do picks the rule an event would start, in the family's script too", () => {
  const family =
    rule("when I start", "do when the {Hero} talks to me", 'do when "alarm"') +
    rule("when the {Hero} talks to me", 'log "family talk"') +
    rule('when "alarm"', 'log "family alarm"');
  assert.deepEqual(
    logged({
      Chief: {
        family,
        source: rule("when the {Hero} talks to me", 'log "chief talk"'),
      },
    }),
    ["Chief: chief talk", "Chief: family alarm"],
  );
});

test("{Siblings} are the others, and {Family} has everyone", () => {
  const family = rule("learn to cheer", 'log "cheers"');
  const asks = rule(
    "when I start",
    "all {Siblings} cheer",
    "@others = {Siblings}",
    "@count = the number of @others",
    'log "@count others"',
    "if {me} is in {Family}",
    '  log "in the family"',
    "end",
    "if {me} is in {Siblings}",
    '  log "a sibling of myself"',
    "end",
    "if {Grunt} is in {Siblings}",
    '  log "Grunt is a sibling"',
    "end",
    "if {Baker} is not in {Family}",
    '  log "Baker is not"',
    "end",
  );
  assert.deepEqual(
    logged({
      Chief: { family, source: asks },
      Grunt: { family, source: "" },
      Scout: { family, source: "" },
      Baker: "",
    }),
    [
      "Grunt: cheers",
      "Scout: cheers",
      "Chief: 2 others",
      "Chief: in the family",
      "Chief: Grunt is a sibling",
      "Chief: Baker is not",
    ],
  );
  // With no family there is nobody.
  assert.deepEqual(
    logged({
      Baker: rule(
        "when I start",
        "@others = {Siblings}",
        "@count = the number of @others",
        'log "@count others"',
        "if {me} is in {Family}",
        '  log "in a family"',
        "end",
      ),
    }),
    ["Baker: 0 others"],
  );
});

test("the script's own thing is left out by the ref its game gives for me", () => {
  // A game that points at each thing with a ref of its own: "#Chief".
  const goblins = ["Chief", "Grunt"];
  const person = (id: string) =>
    ({ pointer: "person", ref: `#${id}`, name: id }) as const;
  const player = createScriptPlayer<Village>(createSplatScript(SPEC_GAME), {
    starts(turn) {
      if (turn.fresh) turn.fire("when_start");
    },
    things: {
      named: (turn, id, key) =>
        key === "me" || id === SCRIPT_ME_ID ? `#${turn.world.id}` : undefined,
      find: (_turn, ref) =>
        ref.startsWith("#") ? person(ref.slice(1)) : undefined,
      family: (_turn, name) =>
        name === "goblins" ? goblins.map(person) : undefined,
      familyOf: (_turn, ref) =>
        goblins.includes(ref.replace("#", "")) ? "Goblins" : undefined,
    },
  });
  assert.deepEqual(
    logged(
      {
        Chief: rule(
          "when I start",
          "@others = {Siblings}",
          "@count = the number of @others",
          'log "@count others"',
          "if {me} is in {Siblings}",
          '  log "a sibling of myself"',
          "end",
          "if {me} is in {Family}",
          '  log "in the family"',
          "end",
        ),
        Grunt: "",
      },
      1,
      undefined,
      player,
    ),
    ["Chief: 1 others", "Chief: in the family"],
  );
});

test("starting a rule changes nothing about when the game starts it", () => {
  assert.deepEqual(
    logged(
      {
        Baker:
          "my @apples = 1\n" +
          rule("when I start", "do every 2 seconds", "do when @apples >= 3") +
          rule("every 2 seconds", 'log "tock"') +
          // The line is the rule's name: @apples is 1, and the rule runs.
          rule("when @apples >= 3", 'log "@apples apples"'),
      },
      5,
    ),
    ["Baker: tock", "Baker: 1 apples", "Baker: tock", "Baker: tock"],
  );
});

test("a started rule's local variables are its own", () => {
  assert.deepEqual(
    logged({
      Baker:
        rule(
          "when I start",
          "local @n = 1",
          "do when the {Hero} talks to me",
          'log "start @n"',
        ) +
        rule("when the {Hero} talks to me", 'log "talk (@n)"', "local @n = 5"),
    }),
    ["Baker: talk ", "Baker: start 1"],
  );
});

test("words in quotes are filled in from the message", () => {
  assert.deepEqual(
    logged({
      Baker: rule(
        'when "alarm"',
        "@code = 1",
        'log "Secret message @code"',
        'log "Secret \\message @code"',
        // Two backslashes are one that is said: the message is read.
        'log "Secret \\\\message @code"',
        'log "From sender name, \\sender name"',
      ),
      Miller: rule("when I start", 'broadcast "alarm" with @code = 42'),
    }),
    [
      "Baker: Secret 42",
      "Baker: Secret message 1",
      "Baker: Secret \\42",
      "Baker: From Miller, sender name",
    ],
  );
});

/** A village whose doors share a script: the game says which one was knocked on. */
const doors = createSplatScript(
  defineVocabulary({
    ...SPEC_GAME,
    words: [
      ...SPEC_GAME.words,
      {
        id: "when_knocked",
        kind: "event",
        patterns: ["when the {Hero} knocks on me"],
        example: "when the {Hero} knocks on me",
        help: "When the hero knocks on one of us.",
        target: true,
      },
    ],
  }),
);

test("{message target} is the thing the game says a rule happened at", () => {
  const player = createScriptPlayer<Village>(doors, {
    starts(turn) {
      if (turn.fresh) turn.fire("when_start");
    },
    events(turn) {
      if (turn.world.heroTalks)
        turn.fire("when_knocked", () => ({
          at: { name: "Mill door", id: "Mill door", ref: "Mill door" },
        }));
    },
    steps: {
      open_door: (turn, { id }) => turn.report(`opens ${turn.thing(id ?? "")}`),
    },
    things: {
      find: (_turn, ref) =>
        ref === "Mill door"
          ? { pointer: "door", ref: "Mill door", name: "Mill door" }
          : undefined,
    },
  });
  assert.deepEqual(
    logged(
      {
        Doors:
          rule(
            "when the {Hero} knocks on me",
            "open the {message target}",
            "@door = {message target}",
            'log "knocked: @door, sender name"',
          ) +
          // A rule a script starts happened at nothing.
          rule("when I start", "do when the {Hero} knocks on me"),
      },
      2,
      (second) => ({ heroTalks: second === 1 }),
      player,
    ),
    [
      // Once for the step, which is skipped, and once for the @variable.
      "Doors: A script started this rule, so it has no {message target}",
      "Doors: A script started this rule, so it has no {message target}",
      "Doors: knocked: , Doors",
      "Doors: opens Mill door",
      "Doors: knocked: Mill door, The game",
    ],
  );
});
