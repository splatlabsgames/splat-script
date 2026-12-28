import assert from "node:assert/strict";
import test from "node:test";
import { createScriptPlayer as legacyPlayer } from "@splatlabsgames/splat-script-legacy/player";
import {
  createScriptPlayer,
  SCRIPT_COMPILER_VERSION,
} from "../src/player/index";
import { createSplatScript } from "../src/index";
import { SPEC_GAME, SPEC_OWNERS } from "./fixtures/spec-game";
import { legacyMigrationLanguage } from "../src/migration/structure";
import { convertScript, migrateScriptState } from "../src/migration/index";

const owner = SPEC_OWNERS.person;
const current = createScriptPlayer(createSplatScript(SPEC_GAME));
const archived = legacyPlayer(legacyMigrationLanguage(SPEC_GAME));
const source =
  'my @visits is 0\nwhen "reward"\n  @coins goes up by 1\n  wait 2 seconds\n  @coins goes up by 1';
const converted = convertScript(source, {
  vocabulary: SPEC_GAME,
  reading: { owner },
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
  assert.ok(saved.run, "the trigger is still running");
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
  const result = guarded.step(after, saved, { tick: 10, ticksPerSecond: 20 });
  assert.strictEqual(result.state, saved);
  assert.equal(result.state.mine?.visits, 7);
  assert.equal(errors.length, 1);
});

test("a migrated save retains future random choices, trigger tokens and sender identity", () => {
  const oldSource =
    'every 0.1 to 0.3 seconds\n  @roll is a random number from 1 to 99\n  trigger "echo" and go';
  const result = convertScript(oldSource, {
    vocabulary: SPEC_GAME,
    reading: { owner },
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
  let triggers = 0;
  for (let tick = 8; tick < 80; tick++) {
    oldState = archived.step(oldProgram, oldState, { ...world, tick }).state;
    newState = current.step(newProgram, newState, { ...world, tick }).state;
    const { compilerVersion, programIdentity, ...rest } = newState;
    assert.equal(compilerVersion, SCRIPT_COMPILER_VERSION);
    assert.equal(programIdentity, oldProgram.key);
    assert.deepEqual(
      { ...rest, program: oldProgram.key },
      oldState,
      `tick ${tick}`,
    );
    triggers +=
      newState.effects?.filter((effect) => effect.kind === "trigger").length ??
      0;
  }
  assert.ok(triggers > 0);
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
