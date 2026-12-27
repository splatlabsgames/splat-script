/**
 * A stage: a whole cast of scripts run together. It keeps each one's state
 * and the shared @variables, gives every script its turn in order, and hands
 * on what they do to each other (triggers, tellings, `{Baker}'s @loaves`).
 * What they do to the game comes back from each step.
 *
 * A game that keeps its scripts' states itself steps them one by one with
 * ScriptPlayer.step instead.
 */
import { scriptIdKey } from "../ids";
import type { ScriptPointer } from "../values";
import { type ScriptOwner, scriptOwnerThing } from "../words";
import type { ScriptPlayer } from "./player";
import type { ScriptProgram, ScriptProgramWith } from "./program";
import { scriptAllToldStatus } from "./run";
import {
  newScriptVariables,
  scriptHearing,
  scriptToldStatus,
  scriptVariableForOthers,
  setScriptVariableFromOthers,
  takeScriptEffects,
  takeScriptWrites,
  tellScript,
} from "./state";
import type { PlayerCast, PlayerParts } from "./turn";
import type {
  ScriptCoreEffect,
  ScriptEffect,
  ScriptGame,
  ScriptGameEffect,
  ScriptGameWorld,
  ScriptKindOf,
  ScriptNotesOf,
  ScriptState,
  ScriptToldStatus,
  ScriptValueOf,
  ScriptVariables,
} from "./types";

/** One of a cast: whose script it is, and what it says. */
export type ScriptCastMember<Game extends ScriptGame = ScriptGame> = {
  /** Its ID, as scripts write it in braces: "Baker" for `{Baker}`. */
  id: string;
  source: string;
  owner: ScriptOwner;
  /** The families it is in, by name: "Guards" for `all {Guards}`. */
  families?: readonly string[];
  /** The scripts it shares functions with. */
  given?: ScriptProgramWith;
  /**
   * The kind of thing it is when a @variable holds it. Absent: what the
   * vocabulary says such an owner is (`thing` in its `ownerTraits`).
   */
  kind?: ScriptKindOf<Game>;
};

/** A stage as it was, to save and start again from: plain JSON. */
export type ScriptStageSave<Game extends ScriptGame = ScriptGame> = {
  tick: number;
  variables: ScriptVariables<Game>;
  /** Each script's state, by its ID. */
  states: Record<string, ScriptState<Game>>;
};

export type ScriptStageOptions<Game extends ScriptGame = ScriptGame> = {
  /** How many times a second the game calls `step`. Absent: 20. */
  ticksPerSecond?: number;
  /**
   * Picks the seed the scripts' chances go by, a number from 0 up to 1.
   * The same seed gives the same game. Absent: Math.random.
   */
  random?: () => number;
  /** Goes on from here (ScriptStage.save). */
  saved?: ScriptStageSave<Game>;
};

/** One script's turn, over: what is new for the game. */
export type ScriptStageTurn<Game extends ScriptGame = ScriptGame> = {
  id: string;
  state: ScriptState<Game>;
  /** What it did to the game, in order (ScriptTurn.effect). */
  effects: ScriptGameEffect<Game>[];
  notes: ScriptNotesOf<Game>;
};

/** What `step` is given: needed when the game's scripts see a world. */
export type ScriptStageSees<Game extends ScriptGame = ScriptGame> =
  Game extends { world: object }
    ? [world: (id: string) => ScriptGameWorld<Game>]
    : [];

export type ScriptStage<Game extends ScriptGame = ScriptGame> = {
  /** The tick the next `step` is, from 0. */
  readonly tick: number;
  /** The shared @variables now, by name without the "@". */
  readonly variables: Readonly<ScriptVariables<Game>>;
  /** Gives a shared @variable a value, for every script to read. */
  setVariable(name: string, value: ScriptValueOf<Game>): void;
  /**
   * One tick: every script has its turn, in order, and hears of the others'
   * in the next. `world` gives the one with this ID what it can see of the
   * game (the `world` of your ScriptGame).
   */
  step(...given: ScriptStageSees<Game>): ScriptStageTurn<Game>[];
  /** A script's state, or undefined when it hasn't had a turn yet. */
  state(id: string): ScriptState<Game> | undefined;
  /**
   * Puts a script on the stage, last in the order. For an ID that is there
   * already its script is changed, in its place, and starts afresh if it
   * says something else.
   */
  add(member: ScriptCastMember<Game>): void;
  /** Takes a script off the stage, and forgets it. */
  remove(id: string): void;
  /** All there is to keep, for `saved`. */
  save(): ScriptStageSave<Game>;
};

const TICKS_PER_SECOND = 20;

// Inside, a game's own types are only fields the stage hands on.
type OnStage = {
  member: ScriptCastMember;
  program: ScriptProgram;
  pointer: ScriptPointer;
  state: ScriptState | undefined;
};

export function createScriptStage(
  player: ScriptPlayer,
  parts: PlayerParts,
  cast: readonly ScriptCastMember[],
  { ticksPerSecond = TICKS_PER_SECOND, random, saved }: ScriptStageOptions = {},
): ScriptStage {
  if (!(ticksPerSecond > 0))
    throw new Error(`A stage can't have ${ticksPerSecond} ticks in a second.`);
  /** Who is on, by scriptIdKey, in the order they have their turns. */
  const on = new Map<string, OnStage>();
  let variables: ScriptVariables =
    saved?.variables ?? newScriptVariables(random);
  let tick = saved?.tick ?? 0;
  const before = new Map(
    Object.entries(saved?.states ?? {}).map(([id, state]) => [
      scriptIdKey(id),
      state,
    ]),
  );

  const add = (member: ScriptCastMember) => {
    const { id, owner } = member;
    const key = scriptIdKey(id);
    on.set(key, {
      member,
      program: player.program(member.source, owner, member.given),
      pointer: {
        pointer: member.kind ?? scriptOwnerThing(player.splat, owner) ?? "",
        ref: id,
        name: id,
      },
      state: on.get(key)?.state ?? before.get(key),
    });
    before.delete(key);
  };
  for (const member of cast) {
    if (on.has(scriptIdKey(member.id)))
      throw new Error(`Two scripts on the stage are {${member.id}}.`);
    add(member);
  }

  /** The members of a family, by its name (scriptIdKey). */
  const membersOf = (name: string) =>
    [...on.values()].filter(({ member }) =>
      member.families?.some((family) => scriptIdKey(family) === name),
    );
  const lookup: PlayerCast = {
    find: (ref) => on.get(scriptIdKey(ref))?.pointer,
    family(name) {
      const members = membersOf(name);
      return members.length ? members.map(({ pointer }) => pointer) : undefined;
    },
    familyOf: (ref) => on.get(scriptIdKey(ref))?.member.families?.[0],
  };

  // What a turn asks about the other scripts.
  const told = (id: string, token?: string): ScriptToldStatus | undefined => {
    const one = on.get(id);
    return one
      ? scriptToldStatus(one.state)
      : scriptAllToldStatus(
          membersOf(id).map(({ state }) => scriptToldStatus(state)),
          token,
        );
  };
  const theirs = (id: string, name: string) =>
    scriptVariableForOthers(on.get(id)?.state, name);
  const triggerGoing = (token: string) =>
    [...on.values()].some(({ state }) => scriptHearing(state, token));

  /** What one script did to others, handed on. */
  const handOn = (effect: ScriptCoreEffect) => {
    if (effect.kind === "trigger") {
      for (const one of on.values())
        if (one.state && one.program.heard.has(effect.event.key))
          one.state = {
            ...one.state,
            heard: [...(one.state.heard ?? []), effect.event],
          };
      return;
    }
    const key = scriptIdKey(effect.id);
    const one = on.get(key);
    if (effect.kind === "tell") {
      for (const each of one ? [one] : membersOf(key))
        if (each.state) each.state = tellScript(each.state, effect);
    } else if (one)
      one.state =
        setScriptVariableFromOthers(one.state, effect.name, effect.value) ??
        one.state;
  };

  return {
    get tick() {
      return tick;
    },
    get variables() {
      return variables;
    },
    setVariable(name, value) {
      variables = { ...variables, [name]: value };
    },
    step(...[world]: [world?: (id: string) => object]) {
      const turns: ScriptStageTurn[] = [];
      const others: ScriptCoreEffect[] = [];
      const outside = parts.cast;
      parts.cast = lookup;
      try {
        player.together(() => {
          for (const one of on.values()) {
            const { id } = one.member;
            const { state, notes } = player.step(one.program, one.state, {
              ...world?.(id),
              tick,
              ticksPerSecond,
              who: `{${id}}`,
              id,
              variables,
              told,
              theirs,
              triggerGoing,
            });
            const written = takeScriptWrites(state, variables);
            variables = written.variables;
            const done = takeScriptEffects(written.state);
            one.state = done.state;
            const effects: ScriptStageTurn["effects"] = [];
            for (const effect of done.effects)
              if (isForOthers(effect)) others.push(effect);
              else effects.push(effect);
            turns.push({ id, state: done.state, effects, notes });
          }
        });
      } finally {
        parts.cast = outside;
      }
      for (const effect of others) handOn(effect);
      tick += 1;
      return turns;
    },
    state: (id) => on.get(scriptIdKey(id))?.state,
    add,
    remove(id) {
      on.delete(scriptIdKey(id));
    },
    save: () => ({
      tick,
      variables,
      states: Object.fromEntries(
        [...on.values()].flatMap(({ member, state }) =>
          state ? [[member.id, state]] : [],
        ),
      ),
    }),
  };
}

/** Whether something a script did is to other scripts, not to the game. */
function isForOthers(effect: ScriptEffect): effect is ScriptCoreEffect {
  const { kind } = effect;
  return kind === "trigger" || kind === "tell" || kind === "their_variable";
}
