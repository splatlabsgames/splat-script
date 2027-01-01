/**
 * The order of a script's turn: what took time and is now over, its
 * settings when it has just started, then the rules that start, and last
 * the ones that were already going (the specification's "Running").
 */
import type { ScriptFileRead } from "../files";
import { NOTHING } from "../values";
import { conditionHolds, explainCondition } from "./conditions";
import { askToRead, settleAsking } from "./files";
import { settlePausedSpies, settleSpying } from "./spies";
import {
  isSameScriptFile,
  SCRIPT_COMPILER_VERSION,
  type ScriptProgram,
} from "./program";
import { ScriptStateUpgradeError } from "./state";
import { stillDoing } from "./steps";
import { scriptLogDuration } from "./reports";
import { checkRun, resumePaused, startHeard, startTold } from "./rules";
import { type PlayerParts, SCRIPT_TOLD_RULE, Turn } from "./turn";
import type {
  ScriptGame,
  ScriptNotesOf,
  ScriptRun,
  ScriptState,
  ScriptToldStatus,
  ScriptWorld,
} from "./types";

/** The longest a script waits on another it told, or on a message. */
const TELL_WAIT_SECONDS = 60;

/** The "rule" its settings' files are asked for by. */
const SETUP_RULE = -2;

/** One turn of a script: its state after it, and what the turn wrote down. */
export function runTurn(
  parts: PlayerParts,
  program: ScriptProgram,
  previous: ScriptState | undefined,
  world: ScriptWorld,
): { state: ScriptState; notes: ScriptNotesOf<ScriptGame> } {
  if (
    previous &&
    previous.program !== -1 &&
    previous.compilerVersion !== SCRIPT_COMPILER_VERSION
  )
    throw new ScriptStateUpgradeError(previous.compilerVersion);
  const notes = parts.game.notes?.(world) ?? {};
  const same = previous !== undefined && previous.program === program.key;
  const fresh = !same || previous.loading !== undefined;
  if (!fresh && isQuiet(parts, program, previous, world))
    return { state: previous, notes };
  const state = fresh ? beginState(parts, program, world) : copyState(previous);
  // What it was just told to do outlasts a script that starts afresh.
  if (fresh && previous?.told && !previous.told.started)
    state.told = previous.told;
  const turn = new Turn(parts, program, state, world, fresh, notes);
  if (fresh && program.files) {
    const { loading, heard } = (same && previous) || {};
    if (heard) state.heard = heard;
    state.loading = load(turn, program.files, loading);
    // Nothing of it starts before its settings have their values.
    if (state.loading.values.includes(undefined)) return { state, notes };
  }
  settle(turn);
  if (fresh) setUp(turn);
  parts.game.starts?.(turn.own);
  startTimers(turn);
  parts.game.events?.(turn.own);
  startChecks(turn);
  if (parts.game.only?.(turn.own) === undefined) {
    startTold(turn);
    startHeard(turn);
  }
  if (program.tracks) {
    for (const track of [...(state.tracks ?? [])])
      if (!turn.ran.has(track)) turn.runTrack(track);
  } else {
    turn.execute();
    resumePaused(turn);
  }
  if (state.tracks?.length === 0) state.tracks = undefined;
  // What it was told to do is done.
  const running = program.tracks
    ? state.tracks?.some((track) => track.run.rule === SCRIPT_TOLD_RULE)
    : state.run?.rule === SCRIPT_TOLD_RULE;
  if (state.told?.started && !running) {
    state.toldLast = { token: state.told.token };
    state.told = undefined;
  }
  parts.game.after?.(turn.own);
  return { state, notes };
}

/** A new script's state, with nothing going on yet. */
export function beginState(
  parts: PlayerParts,
  program: ScriptProgram,
  world: ScriptWorld,
): ScriptState {
  const state: ScriptState = {
    within: [],
    fired: [],
    ...parts.game.begin?.(world, program),
    program: program.key,
    compilerVersion: SCRIPT_COMPILER_VERSION,
    startTick: world.tick,
    every: [],
  };
  if (program.listens.has("every")) {
    const turn = new Turn(parts, program, state, world, true, {});
    program.rules.forEach((rule, index) => {
      if (rule.event === "every")
        state.every.push([index, world.tick + turn.everyTicks(index)]);
    });
  }
  return state;
}

function copyRun(run: ScriptRun): ScriptRun {
  return {
    ...run,
    counts: [...run.counts],
    ...(run.calls
      ? {
          calls: run.calls.map((call) => ({
            ...call,
            counts: [...call.counts],
          })),
        }
      : {}),
  };
}

/** The turn's own copy of a state: a turn never changes the one before it. */
function copyState(state: ScriptState): ScriptState {
  return {
    ...state,
    run: state.run && copyRun(state.run),
    ...(state.tracks
      ? {
          tracks: state.tracks.map((track) => ({
            ...track,
            run: copyRun(track.run),
          })),
        }
      : {}),
    within: [...state.within],
    fired: [...state.fired],
    every: state.every.map(([rule, tick]) => [rule, tick]),
    ...(state.writes ? { writes: [...state.writes] } : {}),
    ...(state.effects ? { effects: [...state.effects] } : {}),
  };
}

/**
 * A turn with nothing to do: no rule running or waiting, no timer due, no
 * "after" still to come, and nothing its rules listen for has changed. The
 * script's state stays just as it was, so the turn costs next to nothing
 * (most scripts, most ticks).
 */
function isQuiet(
  parts: PlayerParts,
  program: ScriptProgram,
  state: ScriptState,
  world: ScriptWorld,
): boolean {
  if (
    !parts.game.quiet ||
    program.tracks ||
    scriptIsBusy(state) ||
    program.listens.has("becomes_true")
  )
    return false;
  const { tick } = world;
  for (const [, dueAt] of state.every) if (tick >= dueAt) return false;
  if (hasAfterToCome(program, state)) return false;
  return parts.game.quiet(program, state, world);
}

/** Whether a rule is running or waiting, or has something to start for. */
export function scriptIsBusy(state: ScriptState): boolean {
  return Boolean(
    state.run ||
    state.tracks ||
    state.waitUntilTick !== undefined ||
    state.modeFor ||
    state.told ||
    state.telling ||
    state.heard ||
    state.paused ||
    state.broadcasting ||
    state.spying ||
    state.asking ||
    state.loading,
  );
}

/** An "after 3 seconds" that hasn't happened yet. */
function hasAfterToCome(program: ScriptProgram, state: ScriptState): boolean {
  return (
    program.listens.has("after") &&
    program.rules.some(
      (rule, index) => rule.event === "after" && !state.fired.includes(index),
    )
  );
}

/**
 * Whether a script has nothing under way and no timer still to come: it
 * does nothing more unless something happens to it.
 */
export function scriptIsIdle(
  program: ScriptProgram,
  state: ScriptState,
): boolean {
  return (
    !scriptIsBusy(state) &&
    state.every.length === 0 &&
    !hasAfterToCome(program, state)
  );
}

/** Asks for the files its settings read that aren't there yet. */
function load(
  turn: Turn,
  files: readonly ScriptFileRead[],
  before: ScriptState["loading"],
): NonNullable<ScriptState["loading"]> {
  const token =
    before?.token ?? turn.token({ rule: SETUP_RULE, step: 0, counts: [] });
  return {
    token,
    values: files.map(({ as, name }, index) => {
      const value = before?.values[index];
      return value === undefined
        ? askToRead(turn, as, name, `${token}|${index}`)?.value
        : value;
    }),
  };
}

/** What took time and is now over. */
function settle(turn: Turn): void {
  const { state, program, parts } = turn;
  if (!program.tracks) settlePausedSpies(turn);
  settleWaits(turn);
  if (state.modeFor && turn.tick >= state.modeFor.untilTick) {
    state.mode = state.modeFor.then;
    state.modeFor = undefined;
  }
  parts.game.settle?.(turn.own);
  if (!program.tracks) {
    if (state.run) parts.game.settleRun?.(turn.own);
    return;
  }
  for (const track of [...(state.tracks ?? [])])
    turn.onTrack(track, () => {
      settleWaits(turn);
      parts.game.settleRun?.(turn.own);
    });
}

function settleWaits(turn: Turn): void {
  settleTelling(turn);
  settleBroadcasting(turn);
  settleSpying(turn);
  settleAsking(turn);
  const { state } = turn;
  if (state.waitUntilTick !== undefined && turn.tick >= state.waitUntilTick)
    state.waitUntilTick = undefined;
  if (state.doing && !stillDoing(turn, state.doing)) state.doing = undefined;
}

/**
 * "{Baker} say hello", waited on: over once the Baker has done it, was cut
 * short, or isn't there with it any more.
 */
function settleTelling(turn: Turn): void {
  const { state, world, tick } = turn;
  const { telling } = state;
  if (!telling || tick <= telling.startTick) return;
  const status = telling.ids
    ? scriptAllToldStatus(
        telling.ids.map((id) => world.told?.(id, telling.token)),
        telling.token,
      )
    : world.told?.(telling.id, telling.token);
  const same = status?.token === telling.token;
  // One that never gets to it (stunned, far away) isn't waited on for ever.
  const stuck = tick - telling.startTick > turn.ticks(TELL_WAIT_SECONDS);
  if (same && !status.done && !stuck) {
    if (!telling.seen) state.telling = { ...telling, seen: true };
    return;
  }
  state.telling = undefined;
  if (telling.log === undefined || !turn.logging) return;
  const took = turn.since(telling.startTick);
  turn.report(
    same && status.cut === undefined
      ? `${telling.log}: done after ${took}`
      : same
        ? `${telling.log}: cut short after ${took}, ${telling.shown}'s ${status.cut} took over`
        : telling.seen
          ? `${telling.log}: cut short after ${took}, ${telling.shown} stopped`
          : `${telling.log}: skipped, ${telling.shown} isn't here`,
  );
}

/** Waiting on a message: over when no script is still on it. */
function settleBroadcasting(turn: Turn): void {
  const { state, world, tick } = turn;
  const { broadcasting } = state;
  if (!broadcasting || tick <= broadcasting.startTick) return;
  const going = world.messageGoing?.(broadcasting.token) ?? false;
  const stuck = tick - broadcasting.startTick > turn.ticks(TELL_WAIT_SECONDS);
  if (going && !stuck) return;
  state.broadcasting = undefined;
  if (broadcasting.log !== undefined)
    turn.report(
      `${broadcasting.log}: ${going ? "stopped waiting" : "all done"} after ${turn.since(broadcasting.startTick)}`,
    );
}

/**
 * How a telling of several at once (`all {Ghosts} attack`, its `token`) is
 * going, from each one's (scriptToldStatus): still going while any it
 * reached is at it, done once every one of them is. Undefined when it
 * reached none of them.
 */
export function scriptAllToldStatus<Status extends ScriptToldStatus>(
  statuses: readonly (Status | undefined)[],
  token: string | undefined,
): Status | undefined {
  let done: Status | undefined;
  for (const status of statuses) {
    if (!status || status.token !== token) continue;
    if (!status.done) return status;
    done ??= status;
  }
  return done;
}

/** Its settings, the lines outside any rule: first, each time it starts. */
function setUp(turn: Turn): void {
  const { state, program } = turn;
  const loaded = state.loading?.values;
  state.loading = undefined;
  for (const instruction of program.setup)
    if (instruction.op === "do") {
      const { file } = instruction.args;
      const at = file
        ? program.files!.findIndex((other) => isSameScriptFile(file, other))
        : -1;
      turn.apply(
        instruction.word,
        file
          ? { ...instruction.args, value: loaded?.[at] ?? NOTHING }
          : instruction.args,
      );
      if (instruction.log !== undefined)
        turn.report(`${instruction.log}: done`);
    }
  // "every @nap seconds": its first wait, now its own @variables are set.
  if (state.mine)
    state.every = state.every.map(([index]) => [
      index,
      turn.tick + turn.everyTicks(index, turn.ruleArgs(index)),
    ]);
}

/** `after 3 seconds`, then `every 3 seconds`. */
function startTimers(turn: Turn): void {
  const { state, program, tick } = turn;
  turn.fire("after", (index) => {
    const due = turn.ticks(turn.ruleArgs(index).seconds ?? 1);
    if (state.fired.includes(index) || tick - state.startTick < due)
      return false;
    state.fired.push(index);
    return true;
  });
  for (const entry of state.every) {
    const [index, dueAt] = entry;
    if (tick < dueAt) continue;
    const next = turn.everyTicks(index, turn.ruleArgs(index));
    entry[1] = tick + next;
    const nextIn = `next in ${scriptLogDuration(next, turn.world.ticksPerSecond)}`;
    // "every 3 seconds and @count is 3": a turn its check fails is skipped,
    // and whatever was running goes on.
    const { args, log, written } = program.rules[index]!;
    if (!args.condition) {
      turn.start(index, {}, nextIn);
      continue;
    }
    const run = checkRun(index);
    const holds = conditionHolds(turn, args.condition, run);
    const why = log ? `${explainCondition(turn, args.condition, run)}, ` : "";
    if (holds) turn.start(index, {}, `${why}${nextIn}`);
    else if (log && turn.parts.game.only?.(turn.own) === undefined)
      turn.report(`${written}: ${why}so skipped, ${nextIn}`);
  }
}

/** "when" and a check: each time it comes true. */
function startChecks(turn: Turn): void {
  const { state, program } = turn;
  turn.fire("becomes_true", (index) => {
    const { condition } = program.rules[index]!.args;
    if (!condition) return false;
    const holds = conditionHolds(turn, condition, checkRun(index));
    const was = state.within.includes(index);
    if (holds && !was) state.within.push(index);
    if (!holds && was)
      state.within = state.within.filter((rule) => rule !== index);
    return holds && !was;
  });
}
