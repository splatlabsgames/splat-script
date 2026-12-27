import assert from "node:assert/strict";
import test from "node:test";

import { createSplatScript, defineVocabulary } from "../src/index";
import {
  createScriptPlayer,
  type ScriptStage,
  type ScriptStageTurn,
  type ScriptState,
  type ScriptVariables,
  takeScriptWrites,
} from "../src/player/index";
import { SPEC_GAME, type SpecOwner } from "./fixtures/spec-game";
import {
  type Village,
  villageCast,
  villagePlayer,
  type VillageWorld,
} from "./support/village-player";

// What a game's side of the player gets: what scripts do to the game, a
// cast that reaches each other, saving, and what happens when a game's own
// code goes wrong. (player-spec.test.ts holds it to the language.)

const WORLD: VillageWorld = {
  health: 100,
  heroNear: false,
  heroTalks: false,
  open: new Set(),
};

const lines = (...text: string[]) => text.join("\n");

function cast(scripts: Record<string, string>, owner: SpecOwner = "person") {
  return villageCast(
    Object.entries(scripts).map(([who, source]) => ({ who, owner, source })),
  );
}

/** Steps a stage, and gives what the scripts did: "0 Baker say Hello". */
function play(
  stage: ScriptStage<Village>,
  ticks: number,
  world: Partial<VillageWorld> = {},
): string[] {
  const did: string[] = [];
  for (let left = ticks; left > 0; left -= 1) {
    const { tick } = stage;
    for (const { id, effects } of stage.step(() => ({ ...WORLD, ...world })))
      for (const { kind, ...rest } of effects)
        did.push([tick, id, kind, ...Object.values(rest)].join(" "));
  }
  return did;
}

test("what scripts do comes back from each step, by whose it is", () => {
  const stage = villagePlayer.stage(
    cast({
      Baker: lines("when I start", '  say "Hello"', "  wave"),
      Miller: lines("when I start", "  walk 2 steps", "  open the {Mill door}"),
    }),
  );
  assert.deepEqual(play(stage, 21), [
    "0 Baker say Hello",
    "0 Miller walk 2",
    "20 Baker wave",
    "20 Miller open Mill door",
  ]);
  assert.equal(stage.tick, 21);
});

test("the game's own events, checks, properties and settings", () => {
  const source = lines(
    "my color is red",
    "when the {Hero} talks to me",
    "  if the {Hero} is near and the {Mill door} is open",
    '    say "Come in, I am at @health"',
    "  end",
  );
  const stage = villagePlayer.stage(
    cast({
      Baker: source.replace("  if", "  @health is my health\n  if"),
    }),
  );
  assert.deepEqual(play(stage, 1), []);
  assert.equal(stage.state("baker")?.color, "red");
  assert.deepEqual(play(stage, 1, { heroTalks: true, heroNear: true }), []);
  assert.deepEqual(
    play(stage, 1, {
      heroTalks: true,
      heroNear: true,
      open: new Set(["Mill door"]),
      health: 40,
    }),
    ["2 Baker say Come in, I am at 40"],
  );
});

test("a whole family is told, and the teller goes on once all have done it", () => {
  const guard = (who: string, steps: number) => ({
    id: who,
    owner: { traits: { who: "person" } },
    families: ["Guards"],
    source: lines("learn to patrol", `  walk ${steps} steps`, "end"),
  });
  const stage = villagePlayer.stage([
    guard("Ann", 1),
    guard("Bo", 4),
    ...cast({
      Baker: lines("when I start", "  all {Guards} patrol", "  wave"),
    }),
  ]);
  assert.deepEqual(play(stage, 60), [
    "1 Ann walk 1",
    "1 Bo walk 4",
    "41 Baker wave",
  ]);
});

test("a cast finds each other by ID, in a @variable too", () => {
  const stage = villagePlayer.stage([
    ...cast({
      Baker: lines(
        "when I start",
        "  @friend is {Miller}",
        "  @friend wave",
        "  if @friend is {Miller}",
        '    say "Hello, @friend"',
        "  end",
        "  @nobody is {Smith}",
        "  if @nobody is nothing",
        "    wave",
        "  end",
      ),
      Miller: "",
    }),
  ]);
  assert.deepEqual(play(stage, 30), [
    "1 Miller wave",
    "2 Baker say Hello, Miller",
    "22 Baker wave",
  ]);
  assert.deepEqual(stage.variables.friend, {
    pointer: "person",
    ref: "Miller",
    name: "Miller",
  });
});

test("on a stage an ID is the thing's own, however a script writes it", () => {
  const stage = villagePlayer.stage(
    cast({
      Baker: lines(
        "when I start",
        "  open the {mill DOOR}",
        "  @door is {MILL door}",
        "  open @door",
        "  @door is 5",
        "  open @door",
        "  if the {mill door} is open",
        "    wave",
        "  end",
      ),
    }),
  );
  assert.deepEqual(play(stage, 5, { open: new Set(["Mill door"]) }), [
    "0 Baker open Mill door",
    "0 Baker open Mill door",
    "0 Baker wave",
  ]);
});

test("another's own @variable is read and set, a secret one is neither", () => {
  const stage = villagePlayer.stage(
    cast({
      Baker: lines("my @loaves is 2", "secret my @plan is 7"),
      Miller: lines(
        "after 1 second",
        "  @seen is {Baker}'s @loaves",
        "  {Baker}'s @loaves is 5",
        "  {Baker}'s @plan is 8",
        "  wait 0.1 seconds",
        "  @plan is {Baker}'s @plan",
      ),
    }),
  );
  play(stage, 24);
  assert.equal(stage.variables.seen, 2);
  assert.equal(stage.variables.plan, null);
  assert.deepEqual(stage.state("Baker")?.mine, { loaves: 5, plan: 7 });
});

test("a shared @variable the game sets is there for every script", () => {
  const stage = villagePlayer.stage(
    cast(
      { Village: lines("when @coins is at least 3", "  @rich is yes") },
      "village",
    ),
  );
  play(stage, 3);
  assert.equal(stage.variables.rich, undefined);
  stage.setVariable("coins", 3);
  play(stage, 1);
  assert.equal(stage.variables.rich, true);
});

const BUSY = {
  Baker: lines(
    "when I start",
    "  repeat 3 times",
    "    @roll is a random number from 1 to 100",
    '    say "Rolled @roll"',
    "    {Miller} bring sacks with @roll",
    "  end",
  ),
  Miller: lines(
    "learn to bring sacks with @count",
    "  walk 1 step",
    '  say "@count sacks"',
    "end",
  ),
};

test("a stage saved halfway goes on as one that never stopped", () => {
  const whole = villagePlayer.stage(cast(BUSY), { random: () => 0.25 });
  const all = play(whole, 200);
  assert.equal(all.length, 9);
  for (const at of [1, 13, 21, 40, 77]) {
    const first = villagePlayer.stage(cast(BUSY), { random: () => 0.25 });
    const did = play(first, at);
    const saved = JSON.parse(JSON.stringify(first.save())) as ReturnType<
      typeof first.save
    >;
    const next = villagePlayer.stage(cast(BUSY), { saved });
    assert.deepEqual([...did, ...play(next, 200 - at)], all, `at ${at}`);
  }
});

test("the same seed gives the same chances, another gives others", () => {
  const rolls = (seed: number) =>
    play(villagePlayer.stage(cast(BUSY), { random: () => seed }), 200);
  assert.deepEqual(rolls(0.1), rolls(0.1));
  assert.notDeepEqual(rolls(0.1), rolls(0.9));
});

test("scripts come and go, and a changed one starts afresh", () => {
  const stage = villagePlayer.stage(cast({ Baker: "every 1 second\n  wave" }));
  assert.deepEqual(play(stage, 21), ["20 Baker wave"]);
  stage.add(cast({ Miller: 'when I start\n  say "New"' })[0]!);
  stage.add(cast({ baker: 'when I start\n  say "Changed"' })[0]!);
  assert.deepEqual(play(stage, 1), [
    "21 baker say Changed",
    "21 Miller say New",
  ]);
  stage.remove("Baker");
  stage.remove("Nobody");
  assert.equal(stage.state("Baker"), undefined);
  assert.deepEqual(
    stage.step(() => WORLD).map(({ id }: ScriptStageTurn) => id),
    ["Miller"],
  );
});

test("two scripts can't have one ID, nor a stage no ticks", () => {
  assert.throws(
    () => villagePlayer.stage([...cast({ Baker: "" }), ...cast({ baker: "" })]),
    /Two scripts on the stage are \{baker\}/,
  );
  assert.throws(
    () => villagePlayer.stage([], { ticksPerSecond: 0 }),
    /can't have 0 ticks/,
  );
});

// A game of two words, for what the village has no use for.
const TOY = createSplatScript(
  defineVocabulary({
    name: "toy",
    words: [
      {
        id: "spin",
        kind: "step",
        patterns: ["spin"],
        example: "spin",
        help: "Spin round, for as long as the game likes.",
      },
      {
        id: "break",
        kind: "step",
        patterns: ["break"],
        example: "break",
        help: "Goes wrong.",
      },
    ],
  }),
);
const TOY_OWNER = { traits: {} };

test("a step can last until the game says it's over", () => {
  type Toy = {
    world: { still: boolean };
    waits: { spinning?: true };
  };
  const player = createScriptPlayer<Toy>(TOY, {
    waits: ["spinning"],
    steps: {
      spin(turn) {
        turn.state.spinning = true;
      },
    },
    settle(turn) {
      if (turn.world.still) turn.state.spinning = undefined;
    },
    busy: ({ state }) => state.spinning === true,
  });
  const stage = player.stage([
    {
      id: "Top",
      owner: TOY_OWNER,
      source: lines("after 0.5 seconds", "  spin", "  @done is yes"),
    },
  ]);
  for (let tick = 0; tick < 50; tick += 1) stage.step(() => ({ still: false }));
  assert.equal(stage.variables.done, undefined);
  stage.step(() => ({ still: true }));
  assert.equal(stage.variables.done, true);
});

/** A toy whose spin is over when the game says so. */
const spinner = () => {
  const said: string[] = [];
  const player = createScriptPlayer<{ world: { still: boolean } }>(TOY, {
    steps: {
      spin: {
        start: (turn) => said.push(`${turn.tick} starts`),
        going: (turn) => !turn.world.still,
      },
    },
  });
  const run = (source: string, tags?: string[]) =>
    player.stage([{ id: "Top", owner: { ...TOY_OWNER, tags }, source }]);
  const steps = (
    stage: ReturnType<typeof run>,
    ticks: number,
    still = false,
  ) => {
    for (; ticks > 0; ticks -= 1) stage.step(() => ({ still }));
  };
  return { player, said, run, steps };
};
const SPIN = lines("after 0.5 seconds", "  spin", "  @done is yes");

test("a step that lasts is in the state until the game says it's over", () => {
  const { said, run, steps } = spinner();
  const stage = run(SPIN);
  steps(stage, 40);
  assert.deepEqual(said, ["10 starts"]);
  assert.deepEqual(stage.state("Top")?.doing, { word: "spin", args: {} });
  assert.equal(stage.variables.done, undefined);
  steps(stage, 1, true);
  assert.equal(stage.state("Top")?.doing, undefined);
  assert.equal(stage.variables.done, true);
});

test("a step that lasts is saved, and goes on where it was", () => {
  const { player, said, run, steps } = spinner();
  const first = run(SPIN);
  steps(first, 20);
  const saved = JSON.parse(JSON.stringify(first.save())) as ReturnType<
    typeof first.save
  >;
  const next = player.stage([{ id: "Top", owner: TOY_OWNER, source: SPIN }], {
    saved,
  });
  steps(next, 20);
  assert.equal(next.variables.done, undefined);
  steps(next, 1, true);
  assert.equal(next.variables.done, true);
  assert.deepEqual(said, ["10 starts"]);
});

test("a trigger puts a step that lasts by, and another rule ends it", () => {
  const { said, run, steps } = spinner();
  const paused = run(
    lines(
      SPIN,
      "every 1 second and @go is yes",
      '  trigger "other"',
      'when "bell"',
      "  wait 0.5 seconds",
      "  @rung is yes",
    ),
  );
  steps(paused, 15);
  // (Heard from outside, as a script elsewhere would send it.)
  const other = 'after 0.5 seconds\n  trigger "bell"';
  paused.add({ id: "Ringer", owner: TOY_OWNER, source: other });
  steps(paused, 15);
  assert.equal(paused.state("Top")?.doing, undefined);
  assert.deepEqual(paused.state("Top")?.paused?.[0]?.doing, {
    word: "spin",
    args: {},
  });
  steps(paused, 15);
  assert.equal(paused.variables.rung, true);
  assert.deepEqual(paused.state("Top")?.doing, { word: "spin", args: {} });
  assert.deepEqual(said, ["10 starts"]);

  const ended = run(lines(SPIN, "after 1 second", "  @other is yes"));
  steps(ended, 30);
  assert.equal(ended.state("Top")?.doing, undefined);
  assert.equal(ended.variables.other, true);
  steps(ended, 5, true);
  assert.equal(ended.variables.done, undefined);
});

test("side by side, each rule has a step of its own that lasts", () => {
  const player = createScriptPlayer<{ world: { open: boolean } }>(
    createSplatScript(SPEC_GAME),
    {
      steps: {
        open_door: { going: (turn) => !turn.world.open },
      },
    },
  );
  const stage = player.stage(
    villageCast([
      {
        who: "Village",
        owner: "village",
        source: lines(
          "after 1 second",
          "  open the {Mill door}",
          "  @one is yes",
          "after 1 second",
          "  wait 0.5 seconds",
          "  @two is yes",
        ),
      },
    ]),
  );
  for (let tick = 0; tick < 40; tick += 1) stage.step(() => ({ open: false }));
  assert.equal(stage.variables.one, undefined);
  assert.equal(stage.variables.two, true);
  assert.equal(stage.state("Village")?.tracks?.[0]?.doing?.word, "open_door");
  stage.step(() => ({ open: true }));
  assert.equal(stage.variables.one, true);
});

test("the player names the words a game has left out", () => {
  assert.deepEqual(villagePlayer.missing(), {
    steps: ["ask"],
    checks: [],
    properties: ["distance"],
  });
  assert.deepEqual(createScriptPlayer(TOY).missing(), {
    steps: ["spin", "break"],
    checks: [],
    properties: [],
  });
});

test("a step of the game's that goes wrong stops only its own script", () => {
  const wrong: string[] = [];
  const player = createScriptPlayer(TOY, {
    steps: {
      break() {
        throw new Error("Snap");
      },
    },
    onError: (error, { who }) =>
      wrong.push(`${who} ${error instanceof Error ? error.message : ""}`),
  });
  const stage = player.stage([
    { id: "Bad", owner: TOY_OWNER, source: "after 0.5 seconds\n  break" },
    { id: "Good", owner: TOY_OWNER, source: "after 1 second\n  @fine is yes" },
  ]);
  for (let tick = 0; tick < 21; tick += 1) stage.step();
  assert.equal(stage.variables.fine, true);
  assert.equal(wrong[0], "{Bad} Snap");
});

test("a word the game doesn't run does nothing, and the script goes on", () => {
  const stage = createScriptPlayer(TOY).stage([
    {
      id: "Top",
      owner: TOY_OWNER,
      source: lines("after 0.5 seconds", "  spin", "  @done is yes"),
    },
  ]);
  // (Half a second is the least an "after" can be.)
  for (let tick = 0; tick <= 10; tick += 1) stage.step();
  assert.equal(stage.variables.done, true);
});

test("a name the vocabulary doesn't have is found as the player is made", () => {
  const nothing = () => {};
  assert.throws(
    () =>
      createScriptPlayer(createSplatScript(SPEC_GAME), {
        steps: { wvae: nothing, follow: nothing, wait: nothing, say: nothing },
        checks: { far: { holds: () => true } },
        properties: { healt: { get: () => 1 } },
      }),
    {
      message: [
        'The Splat Script player for "village" has 5 problems:',
        '- steps: no word has the id "wvae".',
        `- steps: "follow" is a mode. It is kept in the state's mode.`,
        '- steps: the language does "wait" itself.',
        '- checks: no check has the id "far".',
        '- properties: no property has the key "healt".',
      ].join("\n"),
    },
  );
});

test("a game with a loop of its own steps one script at a time", () => {
  const player = createScriptPlayer(TOY);
  const program = player.program(
    "every 1 second\n  @n goes up by 1",
    TOY_OWNER,
  );
  let state: ScriptState | undefined;
  let variables: ScriptVariables = {};
  for (let tick = 0; tick <= 60; tick += 1) {
    const before = JSON.stringify(state);
    const turn = player.step(program, state, {
      tick,
      ticksPerSecond: 20,
      who: "Top",
      variables,
    });
    // A turn never changes the state it was given.
    assert.equal(JSON.stringify(state), before);
    ({ state, variables } = takeScriptWrites(turn.state, variables));
  }
  assert.deepEqual(variables, { n: 3 });
});
