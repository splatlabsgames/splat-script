/**
 * What a script keeps, and handing on what it did: for a game that steps its
 * scripts one by one. A stage does all of this itself (stage.ts).
 */
import {
  SCRIPT_SEED,
  SCRIPT_SHARED_VARIABLES_MOST,
  storedVariable,
  variableCount,
} from "./turn";
import type {
  ScriptEffect,
  ScriptGame,
  ScriptState,
  ScriptTellEffect,
  ScriptToldStatus,
  ScriptVariables,
} from "./types";

/** Old continuation positions must be migrated before this player can resume them. */
export class ScriptStateUpgradeError extends Error {
  constructor(readonly version: number | undefined) {
    super(
      `This saved script uses compiler generation ${version ?? 1}; migrate the save before resuming it.`,
    );
    this.name = "ScriptStateUpgradeError";
  }
}

/** A new game's shared @variables: none yet, and a new seed for its chances. */
export function newScriptVariables(
  random = Math.random,
): Record<string, number> {
  return { [SCRIPT_SEED]: Math.floor(random() * 0x7fff_ffff) };
}

/** How the telling a script last had is going; undefined: it had none. */
export function scriptToldStatus(
  state: Pick<ScriptState, "told" | "toldLast"> | undefined,
): ScriptToldStatus | undefined {
  if (state?.told) return { token: state.told.token };
  if (state?.toldLast) return { ...state.toldLast, done: true };
  return undefined;
}

/**
 * A script told to do something by another: it starts on its next turn,
 * taking over from whatever it was doing.
 */
export function tellScript<State extends object>(
  state: State,
  effect: Omit<ScriptTellEffect, "kind">,
): State {
  const { token, from, said, name, values, names, command } = effect;
  return {
    ...state,
    told: {
      token,
      from,
      said,
      ...(name === undefined ? {} : { name, values: values ?? [] }),
      ...(names ? { names } : {}),
      ...(command ? { command } : {}),
    },
  };
}

/** Whether a script still has this message to start or is running its "when". */
export function scriptHearing(
  state: Pick<ScriptState, "heard" | "run" | "paused" | "tracks"> | undefined,
  token: string,
): boolean {
  if (!state) return false;
  if (state.heard?.some((event) => event.token === token)) return true;
  return [
    state.run,
    ...(state.paused ?? []).map((paused) => paused.run),
    ...(state.tracks ?? []).map((track) => track.run),
  ].some((run) => run?.event?.token === token);
}

/**
 * A script's own @variable as another script reads it ("{Guard}'s
 * @blocks"): undefined when it has none by that name, or it's secret.
 */
export function scriptVariableForOthers<
  State extends Pick<ScriptState, "mine" | "secret">,
>(
  state: State | undefined,
  name: string,
): NonNullable<State["mine"]>[string] | undefined {
  if (!state?.mine || !Object.hasOwn(state.mine, name)) return undefined;
  if (state.secret?.includes(name)) return undefined;
  return state.mine[name] as NonNullable<State["mine"]>[string];
}

/**
 * A script's state with its own @variable set by another ("{Guard}'s
 * @blocks is 6"), or undefined when it can't be: it has none by that name,
 * or it's secret.
 */
export function setScriptVariableFromOthers<
  State extends Pick<ScriptState, "mine" | "secret">,
>(
  state: State | undefined,
  name: string,
  value: NonNullable<State["mine"]>[string],
): State | undefined {
  if (scriptVariableForOthers(state, name) === undefined) return undefined;
  return { ...state!, mine: { ...state!.mine, [name]: value } };
}

/**
 * The shared @variables a script set, put in the game's store, and its
 * state without them. Both come back the same when it set none.
 */
export function takeScriptWrites<
  State extends Pick<ScriptState, "writes">,
  Store extends Readonly<ScriptVariables> | undefined,
>(state: State, variables: Store): { state: State; variables: Store } {
  if (!state.writes?.length) return { state, variables };
  const store: ScriptVariables = { ...variables };
  for (const [name, value] of state.writes) {
    // A game keeps so many; a new one past that is forgotten.
    if (
      storedVariable(store, name) === undefined &&
      variableCount(store) >= SCRIPT_SHARED_VARIABLES_MOST
    )
      continue;
    store[name] = value;
  }
  const left = { ...state };
  delete left.writes;
  return { state: left, variables: store as Store };
}

/** What a script did to the game, oldest first, and its state without it. */
export function takeScriptEffects<Game extends ScriptGame = ScriptGame>(
  state: ScriptState<Game>,
): { state: ScriptState<Game>; effects: ScriptEffect<Game>[] } {
  if (!state.effects?.length) return { state, effects: [] };
  const left = { ...state };
  delete left.effects;
  return { state: left, effects: state.effects };
}
