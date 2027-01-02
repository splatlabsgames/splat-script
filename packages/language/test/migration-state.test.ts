import assert from "node:assert/strict";
import test from "node:test";
import { createScriptPlayer as previousPlayer } from "@splatlabsgames/splat-script-2/player";
import { createScriptPlayer as legacyPlayer } from "@splatlabsgames/splat-script-legacy/player";
import {
  createScriptPlayer,
  SCRIPT_COMPILER_VERSION,
} from "../src/player/index";
import { createSplatScript } from "../src/index";
import { SPEC_GAME, SPEC_OWNERS } from "./fixtures/spec-game";
import {
  legacyMigrationLanguage,
  previousMigrationLanguage,
} from "../src/migration/structure";
import { convertScript, migrateScriptState } from "../src/migration/index";

const owner = SPEC_OWNERS.person;
const current = createScriptPlayer(createSplatScript(SPEC_GAME));
const archived = legacyPlayer(legacyMigrationLanguage(SPEC_GAME));
const source =
  'my @visits is 0\nwhen "reward"\n  @coins goes up by 1\n  wait 2 seconds\n  @coins goes up by 1';
const converted = convertScript(source, {
  vocabulary: SPEC_GAME,
  reading: { owner },
  from: 1,
});
const before = archived.program(source, owner),
  after = current.program(converted.converted, owner);

test("save migration preserves a waiting frame and earned values without replaying setup", () => {
  assert.equal(converted.verified, true);
  let saved = archived.step(before, undefined, {
    tick: 0,
    ticksPerSecond: 20,
  }).state;
  saved = {
    ...saved,
    mine: { visits: 7 },
    heard: [
      {
        key: "reward",
        name: "Hero",
        id: "hero",
        token: "earned",
        values: [],
        sentBy: "hero",
        depth: 1,
      },
    ],
  };
  saved = archived.step(before, saved, {
    tick: 1,
    ticksPerSecond: 20,
    variables: { coins: 8 },
  }).state;
  assert.ok(saved.run, "the rule is still running");
  assert.equal(saved.waitUntilTick, 41);
  const input = structuredClone(saved);
  const upgraded = migrateScriptState(saved, before, after);
  assert.deepEqual(saved, input);
  assert.equal(upgraded.compilerVersion, SCRIPT_COMPILER_VERSION);
  assert.notEqual(upgraded.program, saved.program);
  assert.equal(upgraded.mine?.visits, 7);
  assert.deepEqual(upgraded.run, saved.run);
  assert.equal(upgraded.waitUntilTick, saved.waitUntilTick);
  assert.strictEqual(migrateScriptState(upgraded, before, after), upgraded);
  const resumed = current.step(after, upgraded, {
    tick: 2,
    ticksPerSecond: 20,
    variables: { coins: 9 },
  }).state;
  assert.equal(resumed.mine?.visits, 7);
  assert.deepEqual(resumed.run, upgraded.run);
  const finished = current.step(after, resumed, {
    tick: 41,
    ticksPerSecond: 20,
    variables: { coins: 9 },
  }).state;
  assert.equal(finished.mine?.visits, 7);
  assert.equal(finished.writes?.at(-1)?.[1], 10);
});

test("migration refuses a changed layout or wrong old identity without changing the save", () => {
  const saved = archived.step(before, undefined, {
    tick: 0,
    ticksPerSecond: 20,
  }).state;
  const other = current.program(
    converted.converted.replace("wait 2 seconds", "wait 5 seconds"),
    owner,
  );
  assert.throws(
    () => migrateScriptState(saved, before, other),
    /instruction positions/,
  );
  assert.throws(
    () => migrateScriptState({ ...saved, program: -2 }, before, after),
    /captured legacy/,
  );
  assert.throws(
    () => migrateScriptState({ ...saved, compilerVersion: 99 }, before, after),
    /not a legacy/,
  );
});

test("an unmigrated saved state is reported and preserved rather than reinitialized", () => {
  const errors: unknown[] = [];
  const guarded = createScriptPlayer(createSplatScript(SPEC_GAME), {
    onError: (error) => errors.push(error),
  });
  const saved = {
    ...archived.step(before, undefined, { tick: 0, ticksPerSecond: 20 }).state,
    mine: { visits: 7 },
  };
  // (A state of the old player's, handed over as it is.)
  const result = guarded.step(
    after,
    saved as unknown as Parameters<typeof guarded.step>[1],
    { tick: 10, ticksPerSecond: 20 },
  );
  assert.strictEqual(result.state, saved);
  assert.equal(result.state.mine?.visits, 7);
  assert.equal(errors.length, 1);
});

/** A state as words, with the one name the old player had for a broadcast. */
const named = (state: object): unknown =>
  JSON.parse(
    JSON.stringify(state)
      .replaceAll('"kind":"trigger"', '"kind":"broadcast"')
      .replaceAll('|trigger"', '|broadcast"'),
  );

test("a migrated save retains future random choices, message tokens and sender identity", () => {
  const oldSource =
    'every 0.1 to 0.3 seconds\n  @roll is a random number from 1 to 99\n  trigger "echo" and go';
  const result = convertScript(oldSource, {
    vocabulary: SPEC_GAME,
    reading: { owner },
    from: 1,
  });
  assert.equal(result.verified, true, JSON.stringify(result.notes));
  const oldProgram = archived.program(oldSource, owner);
  const newProgram = current.program(result.converted, owner);
  const world = {
    tick: 0,
    ticksPerSecond: 20,
    variables: { "#seed": 173 },
    who: "Baker",
    id: "baker",
  };
  let oldState = archived.step(oldProgram, undefined, world).state;
  for (let tick = 1; tick < 8; tick++)
    oldState = archived.step(oldProgram, oldState, { ...world, tick }).state;
  let newState = migrateScriptState(oldState, oldProgram, newProgram);
  let broadcasts = 0;
  for (let tick = 8; tick < 80; tick++) {
    oldState = archived.step(oldProgram, oldState, { ...world, tick }).state;
    newState = current.step(newProgram, newState, { ...world, tick }).state;
    const { compilerVersion, programIdentity, ...rest } = newState;
    assert.equal(compilerVersion, SCRIPT_COMPILER_VERSION);
    assert.equal(programIdentity, oldProgram.key);
    assert.deepEqual(
      named({ ...rest, program: oldProgram.key }),
      named(oldState),
      `tick ${tick}`,
    );
    broadcasts +=
      newState.effects?.filter((effect) => effect.kind === "broadcast")
        .length ?? 0;
  }
  assert.ok(broadcasts > 0);
  const changed = current.program("when I start\n  @roll = 42\nend", owner);
  assert.equal(
    current.step(changed, newState, { ...world, tick: 80 }).state
      .programIdentity,
    undefined,
  );
});

test("an active told function resumes without repeating its completed work", () => {
  const oldSource =
    "learn to bake with @n\n  @made goes up by @n\n  wait 2 seconds\n  @made goes up by @n\nend";
  const result = convertScript(oldSource, {
    vocabulary: SPEC_GAME,
    reading: { owner },
    from: 1,
  });
  assert.equal(result.verified, true, JSON.stringify(result.notes));
  const oldProgram = archived.program(oldSource, owner);
  const newProgram = current.program(result.converted, owner);
  const world = { tick: 0, ticksPerSecond: 20, variables: { made: 0 } };
  const initial = archived.step(oldProgram, undefined, world).state;
  const saved = archived.step(
    oldProgram,
    {
      ...initial,
      told: {
        token: "order",
        from: "Miller",
        said: "bake with 3",
        name: "bake",
        values: [3],
      },
    },
    { ...world, tick: 1 },
  ).state;
  assert.equal(saved.waitUntilTick, 41);
  assert.equal(saved.told?.code?.[0]?.op, "call");
  const migrated = migrateScriptState(saved, oldProgram, newProgram);
  assert.deepEqual(migrated.told, saved.told);
  const resumed = current.step(newProgram, migrated, {
    ...world,
    variables: { made: 3 },
    tick: 41,
  }).state;
  assert.equal(resumed.writes?.at(-1)?.[1], 6);
  assert.throws(
    () =>
      migrateScriptState(
        {
          ...saved,
          told: {
            ...saved.told!,
            code: [{ op: "call", fn: 99, params: ["n"], values: [3] }],
          },
        },
        oldProgram,
        newProgram,
      ),
    /unverified embedded/,
  );
});

test("a save of generation 2 is carried over with a message waiting and a thing a rule happened at", () => {
  const archived2 = previousPlayer(previousMigrationLanguage(SPEC_GAME));
  const oldSource =
    'when "reward"\n  trigger "paid" with trigger @coins\n  wait 2 seconds\n  say "trigger name"\nend';
  const result = convertScript(oldSource, {
    vocabulary: SPEC_GAME,
    reading: { owner },
  });
  assert.deepEqual([result.status, result.verified], ["converted", true]);
  const oldProgram = archived2.program(oldSource, owner);
  const newProgram = current.program(result.converted, owner);
  const world = { tick: 0, ticksPerSecond: 20, who: "Baker", id: "baker" };
  let saved = archived2.step(oldProgram, undefined, world).state;
  const heard = {
    key: "reward",
    name: "Hero",
    id: "hero",
    token: "earned",
    values: [3],
    names: ["coins"],
    sentBy: "hero",
    depth: 1,
  };
  saved = archived2.step(
    oldProgram,
    { ...saved, heard: [heard] },
    {
      ...world,
      tick: 1,
    },
  ).state;
  // It broadcast, and waits for whoever hears it.
  assert.ok(saved.triggering);
  assert.equal(saved.compilerVersion, 2);
  const upgraded = migrateScriptState(
    saved as unknown as Parameters<typeof migrateScriptState>[0],
    oldProgram as unknown as Parameters<typeof migrateScriptState>[1],
    newProgram,
  );
  assert.equal(upgraded.compilerVersion, SCRIPT_COMPILER_VERSION);
  assert.deepEqual(upgraded.broadcasting, saved.triggering);
  assert.equal("triggering" in upgraded, false);
  // The rule heard a message: who sent it is kept as it was.
  assert.deepEqual(upgraded.run?.event, heard);
  assert.deepEqual(
    upgraded.effects?.map((effect) => effect.kind),
    ["broadcast"],
  );
  // A rule the game started at one thing: the thing was its sender, and
  // is now what the rule happened at.
  const at = { name: "Mill door", id: "Mill door", ref: "door-1" };
  const moved = migrateScriptState(
    {
      ...saved,
      run: {
        ...saved.run!,
        rule: 7,
        event: { ...heard, ...at },
      },
    } as unknown as Parameters<typeof migrateScriptState>[0],
    oldProgram as unknown as Parameters<typeof migrateScriptState>[1],
    newProgram,
  );
  assert.equal(moved.run?.event, undefined);
  assert.deepEqual(moved.run?.at, at);
});

test("a save moves over a word the game renamed, and words that say the sender's ID", () => {
  // The game called its "wave" step "greet" in generation 2.
  const was = {
    ...SPEC_GAME,
    words: SPEC_GAME.words?.map((word) =>
      word.id === "wave" ? { ...word, id: "greet" } : word,
    ),
  };
  const archived2 = previousPlayer(previousMigrationLanguage(SPEC_GAME, was));
  const oldSource =
    'when "reward"\n  wait 2 seconds\n  say "trigger name, trigger id"\n  wave\nend';
  const newSource = oldSource.replace(
    "trigger name, trigger id",
    "sender name, sender id",
  );
  const oldProgram = archived2.program(
    oldSource,
    owner,
  ) as unknown as Parameters<typeof migrateScriptState>[1];
  const newProgram = current.program(newSource, owner);
  assert.ok(oldProgram.allowed.has("greet"));
  const saved = archived2.step(
    oldProgram as unknown as Parameters<typeof archived2.step>[0],
    undefined,
    { tick: 0, ticksPerSecond: 20 },
  ).state as unknown as Parameters<typeof migrateScriptState>[0];
  assert.throws(
    () => migrateScriptState(saved, oldProgram, newProgram),
    /instruction positions changed/,
  );
  const moved = migrateScriptState(saved, oldProgram, newProgram, {
    ids: { greet: "wave" },
  });
  assert.equal(moved.compilerVersion, SCRIPT_COMPILER_VERSION);
  assert.equal(moved.program, newProgram.key);
});
