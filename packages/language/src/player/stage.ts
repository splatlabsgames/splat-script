/**
 * A stage: a whole cast of scripts run together. It keeps each one's state
 * and the shared @variables, gives every script its turn in order, and hands
 * on what they do to each other (messages, tellings, `{Baker}'s @loaves`).
 * What they do to the game comes back from each step.
 *
 * A game that keeps its scripts' states itself steps them one by one with
 * ScriptPlayer.step instead.
 */
import type { ScriptEnding } from "../exits";
import { scriptIdKey } from "../ids";
import type { ScriptProblem } from "../problems";
import type { ScriptPointer } from "../values";
import { type ScriptOwner, scriptOwnerThing } from "../words";
import type { ScriptPlayer } from "./player";
import type { ScriptProgram, ScriptProgramWith } from "./program";
import { scriptAllToldStatus, scriptIsBusy, scriptIsIdle } from "./run";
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
  /** JSON files that couldn't be read, so nothing is written over them. */
  broken?: string[];
  /** Who is resting (ScriptStage.rest), by ID. */
  resting?: string[];
  /** How many ticks each has rested in all, by ID: its own clock is behind by these. */
  rested?: Record<string, number>;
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
  /**
   * How a script ended the game, with `exit`: `step` gives no script a
   * turn from then on. Undefined while it goes on.
   */
  readonly ended: ScriptEnding | undefined;
  /**
   * Nothing is under way, and no timer is still to come: nothing more
   * happens unless your game does something, like starting a rule for an
   * event. False before the first `step`. A game with no events of its own
   * is over then.
   */
  readonly idle: boolean;
  /**
   * Nothing is under way: only a timer, or your game, can start something
   * now. False before the first `step`. In a game that goes by turns it is
   * the player's go then.
   */
  readonly settled: boolean;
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
   * says something else. Throws a ScriptStopsGameError, and changes
   * nothing, when its script stops the game.
   */
  add(member: ScriptCastMember<Game>): void;
  /** Takes a script off the stage, and forgets it. */
  remove(id: string): void;
  /**
   * Stops a script where it is, for a part of the game the player has left.
   * It gets no turns, its waits and timers stand still, and it hears no
   * messages and nothing it is told. Its state and its place in the order
   * are kept, and other scripts can still read and set its @variables.
   */
  rest(id: string): void;
  /** A script that rests goes on from where it was. */
  wake(id: string): void;
  /** All there is to keep, for `saved`. */
  save(): ScriptStageSave<Game>;
};

/** A script of the game's that stops it all, and why. */
export type ScriptStopping = {
  /** Whose script it is, by ID. */
  id: string;
  problems: readonly ScriptProblem[];
};

/**
 * The game can't start: a script has a problem that stops it all, like an
 * import that isn't there. Its `scripts` say which, and what is wrong.
 */
export class ScriptStopsGameError extends Error {
  constructor(readonly scripts: readonly ScriptStopping[]) {
    super(
      "This game can't start:\n" +
        scripts
          .flatMap(({ id, problems }) =>
            problems.map(
              ({ line, message }) => `- {${id}}, line ${line}: ${message}`,
            ),
          )
          .join("\n"),
    );
    this.name = "ScriptStopsGameError";
  }
}

const TICKS_PER_SECOND = 20;

// Inside, a game's own types are only fields the stage hands on.
type OnStage = {
  member: ScriptCastMember;
  program: ScriptProgram;
  pointer: ScriptPointer;
  state: ScriptState | undefined;
  resting: boolean;
  /** The ticks it has rested: its own clock is the stage's without them. */
  rested: number;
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
  let idle = false;
  let settled = false;
  /** Something may start next tick that hadn't. */
  const stir = () => {
    idle = false;
    settled = false;
  };
  for (const name of saved?.broken ?? []) parts.broken.add(name);
  const before = new Map(
    Object.entries(saved?.states ?? {}).map(([id, state]) => [
      scriptIdKey(id),
      state,
    ]),
  );
  const restBefore = new Map(
    Object.entries(saved?.rested ?? {}).map(([id, ticks]) => [
      scriptIdKey(id),
      { rested: ticks, resting: false },
    ]),
  );
  for (const id of saved?.resting ?? [])
    restBefore.set(scriptIdKey(id), {
      rested: restBefore.get(scriptIdKey(id))?.rested ?? 0,
      resting: true,
    });

  /** Throws when some of a cast's scripts stop the game, naming them all. */
  const checked = (members: readonly ScriptCastMember[]) => {
    const stopping = members.flatMap(({ id, source, owner, given }) => {
      const { stops } = player.program(source, owner, given);
      return stops ? [{ id, problems: stops }] : [];
    });
    if (stopping.length) throw new ScriptStopsGameError(stopping);
  };
  const add = (member: ScriptCastMember) => {
    const { id, owner } = member;
    const key = scriptIdKey(id);
    const was = on.get(key) ?? restBefore.get(key);
    on.set(key, {
      member,
      program: player.program(member.source, owner, member.given),
      pointer: {
        pointer: member.kind ?? scriptOwnerThing(player.splat, owner) ?? "",
        ref: id,
        name: id,
      },
      state: on.get(key)?.state ?? before.get(key),
      resting: was?.resting ?? false,
      rested: was?.rested ?? 0,
    });
    before.delete(key);
    restBefore.delete(key);
  };
  checked(cast);
  for (const member of cast) {
    if (on.has(scriptIdKey(member.id)))
      throw new Error(`Two scripts on the stage are {${member.id}}.`);
    add(member);
  }

  const awake = () => [...on.values()].filter(({ resting }) => !resting);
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
    // One that rests isn't waited for.
    const status = ({ resting, state }: OnStage) =>
      resting ? undefined : scriptToldStatus(state);
    return one
      ? status(one)
      : scriptAllToldStatus(membersOf(id).map(status), token);
  };
  const theirs = (id: string, name: string) =>
    scriptVariableForOthers(on.get(id)?.state, name);
  const messageGoing = (token: string) =>
    awake().some(({ state }) => scriptHearing(state, token));

  /** What one script did to others, handed on. */
  const handOn = (effect: ScriptCoreEffect) => {
    if (effect.kind === "broadcast") {
      for (const one of awake())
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
        if (each.state && !each.resting)
          each.state = tellScript(each.state, effect);
    } else if (one)
      one.state =
        setScriptVariableFromOthers(one.state, effect.name, effect.value) ??
        one.state;
  };

  /** What a script ended the game with, if one has. */
  const ended = () => {
    for (const { state } of on.values()) if (state?.ended) return state.ended;
    return undefined;
  };

  return {
    get tick() {
      return tick;
    },
    get ended() {
      return ended();
    },
    get idle() {
      return idle;
    },
    get settled() {
      return settled;
    },
    get variables() {
      return variables;
    },
    setVariable(name, value) {
      variables = { ...variables, [name]: value };
      stir();
    },
    step(...[world]: [world?: (id: string) => object]) {
      const turns: ScriptStageTurn[] = [];
      // Its clock goes on, for a game that waits for a tick to come.
      if (ended()) {
        tick += 1;
        return turns;
      }
      const others: ScriptCoreEffect[] = [];
      const variablesBefore = variables;
      /** A script's own @variables did. */
      let changed = false;
      const outside = parts.cast;
      parts.cast = lookup;
      try {
        player.together(() => {
          for (const one of awake()) {
            const { id } = one.member;
            const { state, notes } = player.step(one.program, one.state, {
              ...world?.(id),
              tick: tick - one.rested,
              ticksPerSecond,
              who: `{${id}}`,
              id,
              variables,
              told,
              theirs,
              messageGoing,
            });
            const written = takeScriptWrites(state, variables);
            variables = written.variables;
            const done = takeScriptEffects(written.state);
            if (done.state.mine !== one.state?.mine) changed = true;
            one.state = done.state;
            const effects: ScriptStageTurn["effects"] = [];
            for (const effect of done.effects)
              if (isForOthers(effect)) others.push(effect);
              else effects.push(effect);
            turns.push({ id, state: done.state, effects, notes });
            // `exit`: no other script has another turn.
            if (done.state.ended) break;
          }
        });
      } finally {
        parts.cast = outside;
      }
      for (const effect of others) handOn(effect);
      const now = awake();
      // A @variable that changed may start a "when @count == 3" next.
      settled =
        others.length === 0 &&
        variables === variablesBefore &&
        !changed &&
        now.every(({ state }) => state && !scriptIsBusy(state));
      idle =
        settled &&
        now.every(({ program, state }) => scriptIsIdle(program, state!));
      for (const one of on.values()) if (one.resting) one.rested += 1;
      tick += 1;
      return turns;
    },
    state: (id) => on.get(scriptIdKey(id))?.state,
    add(member) {
      checked([member]);
      add(member);
      stir();
    },
    remove(id) {
      on.delete(scriptIdKey(id));
    },
    rest(id) {
      const one = on.get(scriptIdKey(id));
      if (one) one.resting = true;
    },
    wake(id) {
      const one = on.get(scriptIdKey(id));
      if (!one?.resting) return;
      one.resting = false;
      stir();
    },
    save: () => ({
      tick,
      variables,
      ...(parts.broken.size ? { broken: [...parts.broken] } : {}),
      ...restSave([...on.values()]),
      states: Object.fromEntries(
        [...on.values()].flatMap(({ member, state }) =>
          state ? [[member.id, state]] : [],
        ),
      ),
    }),
  };
}

/** What a save has about resting: nothing for a stage where nobody has. */
function restSave(
  all: readonly OnStage[],
): Pick<ScriptStageSave, "resting" | "rested"> {
  const resting = all.filter((one) => one.resting);
  const rested = all.filter((one) => one.rested > 0);
  return {
    ...(resting.length
      ? { resting: resting.map(({ member }) => member.id) }
      : {}),
    ...(rested.length
      ? {
          rested: Object.fromEntries(
            rested.map((one) => [one.member.id, one.rested]),
          ),
        }
      : {}),
  };
}

/** Whether something a script did is to other scripts, not to the game. */
function isForOthers(effect: ScriptEffect): effect is ScriptCoreEffect {
  const { kind } = effect;
  return kind === "broadcast" || kind === "tell" || kind === "their_variable";
}
