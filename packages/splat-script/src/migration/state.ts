/** Explicit save migration, kept out of normal parsing and play. */
import { SCRIPT_COMPILER_VERSION, type ScriptProgram } from "../player/program";
import type { ScriptGame, ScriptState } from "../player/types";
import { migrationExecutionMatches } from "./equivalence";

/** Compare the actual instruction layout, including function/rule indexes. */
function continuationLayout(program: ScriptProgram) {
  return {
    owner: program.owner,
    setup: program.setup,
    rules: program.rules,
    functions: program.functions,
    tracks: program.tracks,
    tellable: [...program.tellable].sort(([a], [b]) => a.localeCompare(b)),
  };
}

/** Validate the one-instruction continuation made by the player's toldCode. */
function validateToldContinuation<Game extends ScriptGame>(
  state: ScriptState<Game>,
  before: ScriptProgram,
  after: ScriptProgram,
): void {
  const told = state.told;
  if (!told?.code) return;
  const [instruction] = told.code;
  if (
    told.code.length === 1 &&
    instruction?.op === "call" &&
    told.name !== undefined
  ) {
    const old = before.tellable.get(told.name);
    const next = after.tellable.get(told.name);
    const values = told.values ?? [];
    const names = told.names;
    const validNames =
      !names ||
      (names.length === values.length &&
        new Set(names).size === names.length &&
        names.every((name) => old?.params.includes(name)));
    const ordered = names
      ? old?.params.map((name) => values[names.indexOf(name)])
      : values;
    if (
      old &&
      next &&
      validNames &&
      ordered?.length === old.params.length &&
      (!names || names.length === old.params.length) &&
      migrationExecutionMatches(old, next) &&
      migrationExecutionMatches(instruction, {
        op: "call",
        ...old,
        values: ordered,
      })
    )
      return;
  }
  if (
    told.code.length === 1 &&
    instruction?.op === "do" &&
    told.command &&
    before.allowed.has(told.command.word) &&
    after.allowed.has(told.command.word) &&
    migrationExecutionMatches(instruction, { op: "do", ...told.command })
  )
    return;
  throw new Error(
    "The saved script contains unverified embedded told instructions; migrate that continuation explicitly.",
  );
}

/**
 * Upgrade only a proven identical instruction layout. Preserve every host field,
 * pending effect, local, timer, trigger and wait; no initializer is run again.
 * Layout changes need a separately reviewed frame translation, never a reset.
 */
export function migrateScriptState<Game extends ScriptGame>(
  state: ScriptState<Game>,
  before: ScriptProgram,
  after: ScriptProgram,
): ScriptState<Game> {
  if (
    state.compilerVersion === SCRIPT_COMPILER_VERSION &&
    state.program === after.key
  )
    return state;
  if (state.compilerVersion !== undefined && state.compilerVersion !== 1)
    throw new Error(
      "The saved script is not a legacy state for this migration.",
    );
  if (state.program !== before.key)
    throw new Error(
      "The saved script does not match the captured legacy program.",
    );
  // The language may have gained words since, but not lost one.
  if (
    ![...before.allowed].every((word) => after.allowed.has(word)) ||
    !migrationExecutionMatches(
      continuationLayout(before),
      continuationLayout(after),
    )
  )
    throw new Error(
      "Compiled instruction positions changed; the saved script needs a reviewed frame translation.",
    );
  validateToldContinuation(state, before, after);
  return {
    ...state,
    program: after.key,
    programIdentity: state.programIdentity ?? before.key,
    compilerVersion: SCRIPT_COMPILER_VERSION,
  };
}
