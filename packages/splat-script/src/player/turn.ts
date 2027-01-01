/**
 * One script's turn in one tick: what it can read, and the ways it has to
 * change things. The steps, the checks and the rules are in files of their
 * own (steps.ts, conditions.ts, rules.ts), and all work on this.
 */
import { SCRIPT_TEST_RULES } from "../core-words";
import { SCRIPT_ME_ID, scriptIdKey, variableOfScriptId } from "../ids";
import type { SplatScript } from "../language";
import {
  readPropertyVariable,
  readTheirVariable,
  readMessageVariable,
  type ScriptWho,
  SCRIPT_PLAIN_AT,
  SCRIPT_RESULT_MARK,
  scriptPropertyShown,
  scriptMessageValues,
  scriptVariableShown,
  scriptWords,
  SHARED_VARIABLE,
  THEIR_VARIABLE_IN_WORDS,
  theirVariable,
  SENDER_ID_KEY,
  FAMILY_ID_KEY,
  MESSAGE_TARGET_KEY,
  SIBLINGS_ID_KEY,
  messageOwnOf,
  messageWrittenRead,
  messageWrittenSource,
} from "../lexer";
import { isScriptMath, scriptMathValue } from "../math";
import { readPathVariable, type ScriptPath } from "../paths";
import {
  isScriptValueAsIs,
  type ScriptArgs,
  type ScriptNumberRef,
  type ScriptValueArg,
} from "../phrases";
import {
  scriptInside,
  type ScriptKey,
  scriptKeyOf,
  scriptWith,
  scriptWithout,
} from "../records";
import {
  isScriptList,
  isScriptPointer,
  isScriptRecord,
  NOTHING,
  SCRIPT_LIST_MOST,
  type ScriptList,
  type ScriptListItem,
  scriptListThings,
  scriptNumber,
  type ScriptPointer,
  type ScriptRecord,
  scriptValueSize,
  scriptValueText,
  type ScriptValue,
  scriptValueWritten,
} from "../values";
import type { ScriptCondition } from "../conditions";
import {
  SCRIPT_VALUE_MAX_LETTERS,
  scriptArgLimits,
  type ScriptArgLimits,
  scriptWordOf,
} from "../words";
import { conditionHolds } from "./conditions";
import { runSteps } from "./execute";
import type { ScriptLog, ScriptTests } from "./log";
import type {
  ScriptCheckHandler,
  ScriptPlayerOptions,
  ScriptPropertyHandler,
  ScriptStart,
  ScriptThings,
  ScriptTurn,
} from "./options";
import {
  hashText,
  type ScriptInstruction,
  type ScriptProgram,
} from "./program";
import { scriptLogDuration, scriptLogValue } from "./reports";
import { startRule } from "./rules";
import { doStep } from "./steps";
import type {
  ScriptEffect,
  ScriptFrame,
  ScriptRun,
  ScriptSender,
  ScriptState,
  ScriptTrack,
  ScriptVariables,
  ScriptWorld,
} from "./types";

/** Steps one script can run in a tick, so nothing can stall the game. */
const STEPS_PER_TICK = 500;

/** The fewest steps a rule gets where they run side by side, however many run. */
const STEPS_PER_TRACK = 20;

/**
 * The most a script does to the game in one tick: past this, the rest of
 * its steps wait for the next tick.
 */
const EFFECTS_PER_TICK = 20;

/** The most shared @variables a game keeps. */
export const SCRIPT_SHARED_VARIABLES_MOST = 100;

/**
 * The game's seed, kept with its shared @variables so it goes wherever they
 * go: from level to level, into a save, to everyone playing together. A
 * script can't name it ("#" isn't in a @variable's name), and it isn't
 * counted among them.
 */
export const SCRIPT_SEED = "#seed";

/** The "rule" a run is on while it does what another script told it to. */
export const SCRIPT_TOLD_RULE = -1;

/** The "rule" a run is on while it runs a function for a spy on it. */
export const SCRIPT_SPIED_RULE = -3;

/** An ID that names nothing: a step given it finds nothing to act on. */
export const SCRIPT_NO_THING = "\uE010";

/** The name and id of who sends a rule, when the game doesn't say who. */
const GAME_SENDER = "The game";

/** A run for what is read outside any rule (`my @x is my health`). */
const NO_RUN: ScriptRun = { rule: -1, step: -1, counts: [] };

/** What a player holds for all its turns. */
export type PlayerParts = {
  readonly splat: SplatScript;
  readonly game: ScriptPlayerOptions;
  readonly checks: Readonly<Record<string, ScriptCheckHandler>>;
  readonly properties: Readonly<Record<string, ScriptPropertyHandler>>;
  readonly things: ScriptThings;
  readonly waits: readonly string[];
  readonly marks: readonly string[];
  readonly log: ScriptLog;
  readonly tests: ScriptTests;
  /**
   * JSON files that couldn't be read, by name in lower case: nothing is
   * written over them.
   */
  readonly broken: Set<string>;
  /** The IDs that stand for the one a "repeat all" is on: "this one". */
  readonly eachKeys: ReadonlySet<string>;
  readonly modes: ReadonlySet<string>;
  readonly numberLimits: ScriptArgLimits;
  /** The most letters one @variable's value has, written as JSON. */
  readonly valueMost: number;
  readonly messageInWords: RegExp;
  /** The things only the game's events bring: `message power-up`. */
  readonly brought: ReadonlySet<string>;
  /**
   * Shared by every script stepped together (ScriptPlayer.together): the
   * steps they have left, and the messages one of them stopped.
   */
  together: { left: number; stopped: Set<string> } | undefined;
  /** The scripts on the stage having its tick now, for what the game's own
   * `things` doesn't know. */
  cast: PlayerCast | undefined;
};

/** Finds the scripts of a stage by their IDs, and by their families. */
export type PlayerCast = {
  find(ref: string): ScriptPointer | undefined;
  family(name: string): readonly ScriptPointer[] | undefined;
  /** The name of the first family a script is in. */
  familyOf(ref: string): string | undefined;
};

/** The parts of a player that come from its vocabulary. */
export function vocabularyParts(splat: SplatScript) {
  const brought = scriptMessageValues(splat);
  const each = (splat.vocabulary.entities ?? []).filter(
    (entity) => entity.each,
  );
  return {
    eachKeys: new Set(each.map((entity) => scriptIdKey(entity.id))),
    modes: new Set(
      splat.words.filter((word) => word.kind === "mode").map((word) => word.id),
    ),
    numberLimits: scriptArgLimits(
      splat,
      scriptWordOf(splat, "set_variable"),
      "value",
    ),
    valueMost: splat.limits.value,
    // "message @count", "message 2nd value", "sender name", "message
    // power-up" in words in quotes.
    messageInWords: new RegExp(messageWrittenSource(splat), "gi"),
    brought: new Set(
      brought.filter((value) => value.choices).map((value) => value.key),
    ),
  };
}

/** A function's answer in quoted words: its mark, and its place. */
const RESULT_IN_WORDS = new RegExp(
  `${SCRIPT_RESULT_MARK}(\\d+)${SCRIPT_RESULT_MARK}`,
  "g",
);

/** The slots read as seconds. */
const SECONDS_SLOTS = new Set(["secondsTo", "overSeconds", "overSecondsTo"]);

/** What a message holds that isn't a thing `message …` reads. */
const EVENT_PARTS = new Set([
  "key",
  "token",
  "values",
  "names",
  "ref",
  "sentBy",
  "depth",
]);

/**
 * A "repeat for" keeps its @variable on `locals`, in a frame of its own,
 * like a function's @values, so it's the repeat's alone. The frame also
 * holds where the count is up to (so changing the @variable inside lasts
 * one round), how much it goes by, and how many rounds there are, under
 * names no @variable can have. A "repeat all" also keeps its members as
 * the loop started, so "this one" is the one the count is up to.
 */
export const COUNT_AT = " at";
export const COUNT_BY = " by";
export const COUNT_OF = " of";
export const EACH_MEMBERS = " members";

export function isCountFrame(frame: ScriptFrame | undefined): boolean {
  return frame?.some(([name]) => name === COUNT_BY) === true;
}

/**
 * A `local @line`'s entry in its function's frame, under a name no
 * @variable can have: only the function it's in finds it there, not the
 * ones it calls, which see its @values. A rule's is kept the same way, in
 * a frame of the rule's own at the bottom, which the functions it calls
 * don't look into either.
 */
const localName = (name: string) => ` local ${name}`;

/**
 * Where a function's name is kept: the innermost frame that has it, and
 * the name of its entry there. Undefined when no function has it.
 */
function framePlace(
  frames: readonly ScriptFrame[],
  name: string,
): { at: number; entry: string } | undefined {
  const local = localName(name);
  /** Still in the function running, or a repeat in it. */
  let inside = true;
  for (let at = frames.length - 1; at >= 0; at -= 1) {
    const frame = frames[at]!;
    if (inside && frame.some((entry) => entry[0] === local))
      return { at, entry: local };
    if (frame.some((entry) => entry[0] === name)) return { at, entry: name };
    if (!isCountFrame(frame)) inside = false;
  }
  return undefined;
}

export function countPart(frame: ScriptFrame, part: string): number {
  const value = frame.find(([name]) => name === part)?.[1];
  return typeof value === "number" ? value : 0;
}

/** The member the innermost "repeat all" is on now. */
function thisOneOf(
  locals: readonly ScriptFrame[] | undefined,
): ScriptListItem | undefined {
  for (let index = (locals?.length ?? 0) - 1; index >= 0; index -= 1) {
    const frame = locals![index]!;
    const members = frame.find(([name]) => name === EACH_MEMBERS)?.[1];
    if (members === undefined || !isScriptList(members)) continue;
    return members[countPart(frame, COUNT_AT)];
  }
  return undefined;
}

/**
 * What a store holds under a name, or undefined: only what was put there,
 * never what every JavaScript object has ("constructor", "__proto__").
 */
export function storedVariable(
  store: Readonly<ScriptVariables> | undefined,
  name: string,
): ScriptValue | undefined {
  return store && Object.hasOwn(store, name) ? store[name] : undefined;
}

/** How many of the game's own @variables a store holds (not its seed). */
export function variableCount(
  store: Readonly<ScriptVariables> | undefined,
): number {
  if (!store) return 0;
  const count = Object.keys(store).length;
  return store[SCRIPT_SEED] === undefined ? count : count - 1;
}

/** An ID from who a script is in the log: "Guard" from "{Guard}". */
export function idOfWho(who: string | undefined): string {
  const named = /^\{([^}]*)\}/.exec(who ?? "");
  return named ? named[1]! : (who ?? "");
}

type Fields = Record<string, unknown>;

export class Turn {
  readonly tick: number;
  readonly notes: Record<string, unknown>;
  /** The steps it can still run this tick. */
  budget = STEPS_PER_TICK;
  /** It has done all a script may do to the game in one tick. */
  full = false;
  /** A step ended the script's go: the next one is for the next tick. */
  yielded = false;
  /** The line the step being done is on, where the step has one to say. */
  line: number | undefined;
  /** The rule whose go it is, in a script whose rules run side by side. */
  track: ScriptTrack | undefined;
  /** Tracks that have had their go this tick. */
  readonly ran = new Set<ScriptTrack>();
  /**
   * The repeats without a set number that have started a round this tick.
   * One that comes round again with nothing having taken time waits for the
   * next tick, so a loop with no "wait" goes round once a tick, not
   * hundreds of times.
   */
  readonly rounds = new Set<ScriptInstruction>();

  /**
   * What this script has set and the game hasn't stored yet, by name (the
   * last value each was given), and how many of those names are new to the
   * game: kept as it goes, so a line that sets or reads a variable doesn't
   * walk `state.writes` each time.
   */
  private written:
    { values: Map<string, ScriptValue>; added: number } | undefined;
  /** "{Guard} @x" values this script set this tick, by "key\nname". */
  private theirWrites: Map<string, ScriptValue> | undefined;
  /** The game's variables at the start of this tick, counted once. */
  private stored: number | undefined;

  constructor(
    readonly parts: PlayerParts,
    readonly program: ScriptProgram,
    readonly state: ScriptState,
    readonly world: ScriptWorld,
    readonly fresh: boolean,
    notes: object,
  ) {
    this.tick = world.tick;
    this.notes = notes as Record<string, unknown>;
  }

  /** This turn as the game's parts are given it. */
  get own(): ScriptTurn {
    return this;
  }

  // The script log.

  get logging(): boolean {
    return this.parts.log.on();
  }

  report(text: string, said = false): void {
    if (!this.parts.log.on()) return;
    this.parts.log.write({
      who: this.world.who ?? "Script",
      text,
      seconds: this.tick / this.world.ticksPerSecond,
      ...(said ? { said } : {}),
    });
  }

  since(startTick: number): string {
    return scriptLogDuration(this.tick - startTick, this.world.ticksPerSecond);
  }

  /** A @variable as kids write it: "@x", "{Guard} @x", "my row". */
  shown(name: string): string {
    return scriptVariableShown(this.parts.splat, name);
  }

  /** A @variable for the log: "my @x" when it's the script's own. */
  shownVariable(name: string): string {
    return !name.startsWith(SHARED_VARIABLE) &&
      this.state.mine &&
      Object.hasOwn(this.state.mine, name)
      ? `my @${name}`
      : this.shown(name);
  }

  /** A value as `log @x` shows it: a thing or a list in full. */
  loggedValue(value: ScriptValue): string {
    const thing = (pointer: ScriptPointer) =>
      this.parts.things.shown?.(this.own, pointer) ??
      scriptValueWritten(pointer);
    if (isScriptPointer(value)) return thing(value);
    if (!isScriptList(value)) return scriptLogValue(value);
    if (value.length === 0) return "a list with nothing in it";
    const most = 10;
    const shown = value
      .slice(0, most)
      .map((one) => (isScriptPointer(one) ? thing(one) : scriptLogValue(one)));
    return `a list of ${value.length}: ${shown.join("; ")}${value.length > most ? `; and ${value.length - most} more` : ""}`;
  }

  // Time and chance.

  ticks(seconds: number): number {
    return Math.round(seconds * this.world.ticksPerSecond);
  }

  wait(seconds: number): void {
    this.state.waitUntilTick = this.tick + this.ticks(seconds);
  }

  nextTick(): void {
    this.yielded = true;
  }

  /** What makes this script's chances its own: the seed, the script, and whose. */
  private chanceOf(): string {
    return `${this.world.variables?.[SCRIPT_SEED] ?? ""}|${this.state.programIdentity ?? this.program.key}|${this.mark()}|${this.tick}`;
  }

  /**
   * Whose script it is, in a chance's or a message's mark: two with one
   * script, starting from one place, still roll their own.
   */
  mark(): string {
    const { id } = this.world;
    return `${this.startedAt()}${id === undefined ? "" : `#${id}`}`;
  }

  private startedAt(): string {
    return this.parts.game.startedAt?.(this.world) ?? "";
  }

  /**
   * A time from a range ("2 to 4 seconds"), or `from` itself without one.
   * The same on every machine: `part` names the use (the rule, the step).
   */
  range(from: number, to: number | undefined, part: string): number {
    if (to === undefined) return from;
    const roll = hashText(`${this.chanceOf()}|range|${part}`) / 0x1_0000_0000;
    return from + (to - from) * roll;
  }

  picked(from: number, to: number | undefined, part: string): number {
    const { run } = this.state;
    return this.range(
      from,
      to,
      `${run?.rule ?? ""}|${run?.fn ?? ""}|${run?.step ?? ""}|${part}`,
    );
  }

  roll(part: string | number, run = this.state.run): number {
    return (
      hashText(
        `${this.chanceOf()}|${run?.rule ?? ""}|${run?.fn ?? ""}|${run?.step ?? ""}|${run?.counts.join(",") ?? ""}|${part}`,
      ) / 0x1_0000_0000
    );
  }

  overTicks(args: ScriptArgs): number {
    return this.ticks(
      args.overSeconds === undefined
        ? 0
        : this.picked(args.overSeconds, args.overSecondsTo, "over"),
    );
  }

  /** How long until an "every" rule is next due. */
  everyTicks(rule: number, args = this.program.rules[rule]!.args): number {
    return this.ticks(
      this.range(args.seconds ?? 1, args.secondsTo, `every|${rule}`),
    );
  }

  /** What a message, a telling or a file being read is told apart by. */
  token(run: ScriptRun): string {
    return `${this.world.who ?? ""}|${this.state.programIdentity ?? this.program.key}|${this.mark()}|${this.tick}|${run.rule}|${run.fn ?? ""}|${run.step}`;
  }

  /** This script, as "message is from me" tells it from another. */
  sentBy(): string {
    const { who, id } = this.world;
    return `${this.state.programIdentity ?? this.program.key}|${who ?? ""}|${id ?? ""}|${this.startedAt()}`;
  }

  // Things.

  /** Whether a thing is where this script can reach it. */
  private isHere(thing: ScriptPointer): boolean {
    return this.parts.things.here?.(this.own, thing) ?? true;
  }

  private isGone(thing: ScriptPointer): boolean {
    return this.parts.things.gone?.(this.own, thing) ?? false;
  }

  thing(id: string): string {
    // "open @door": the thing the @variable points at. Anything else in it
    // points at nothing, so the step does nothing.
    const held = variableOfScriptId(id);
    if (held !== undefined) {
      const value = this.variable(held);
      if (isScriptPointer(value)) {
        if (this.isHere(value)) return value.ref;
        if (this.logging)
          this.report(
            `${this.shown(held)} is ${scriptValueWritten(value)}, which isn't in this level, so it was skipped`,
          );
        return SCRIPT_NO_THING;
      }
      if (this.logging)
        this.report(
          isScriptList(value) && value.some(isScriptPointer)
            ? `${this.shown(held)} holds a list of things, so write "all" before it`
            : `${this.shown(held)} holds ${scriptValueWritten(value)}, not a thing, so it was skipped`,
        );
      return SCRIPT_NO_THING;
    }
    const key = scriptIdKey(id);
    const { run } = this.state;
    // `{sender}`: the thing that sent the rule running now, when a thing
    // did.
    if (key === SENDER_ID_KEY && run)
      return this.sender().ref ?? SCRIPT_NO_THING;
    // `{message target}`: the one thing the rule happened at.
    if (key === MESSAGE_TARGET_KEY && run) {
      if (run.at?.ref === undefined && this.logging)
        this.report(
          "A script started this rule, so it has no {message target}",
        );
      return run.at?.ref ?? SCRIPT_NO_THING;
    }
    if (this.parts.eachKeys.has(key)) {
      const one = thisOneOf(this.state.locals);
      if (one === undefined) return id;
      return isScriptPointer(one) ? one.ref : SCRIPT_NO_THING;
    }
    const named = this.parts.things.named?.(this.own, id, key);
    if (named !== undefined) return named;
    // "me" as a word, and `{me}` in braces.
    if (id === SCRIPT_ME_ID || key === "me")
      return this.world.id ?? SCRIPT_NO_THING;
    // On a stage, however a script writes an ID, the game gets its own.
    return this.parts.cast ? (this.found(id, id)?.ref ?? id) : id;
  }

  /**
   * Who sent the rule running now: the script whose line started it, or
   * for a rule the game started by itself, whoever the game says.
   */
  private sender(): ScriptSender {
    return (
      this.state.run?.event ??
      this.parts.game.starter?.(this.own) ?? {
        name: GAME_SENDER,
        id: GAME_SENDER,
      }
    );
  }

  /**
   * The ref of the thing whose script this is, as the game gives it for
   * "me", which may be another than `world.id`.
   */
  private mine(): string | undefined {
    const ref = this.thing(SCRIPT_ME_ID);
    return ref === SCRIPT_NO_THING ? undefined : ref;
  }

  /** Whether an ID names the thing whose script this is. */
  isMe(id: string): boolean {
    const mine = this.mine();
    return (
      mine !== undefined && this.refKey(this.thing(id)) === this.refKey(mine)
    );
  }

  /** The thing with a ref here: one the game knows, or one of the cast. */
  private found(ref: string, written: string): ScriptPointer | undefined {
    const { things, cast } = this.parts;
    return things.find?.(this.own, ref, written) ?? cast?.find(ref);
  }

  whose(who: ScriptWho): string | undefined {
    if (who === "me") return this.world.id;
    if (typeof who === "object") return this.thing(who.id);
    const entity = this.parts.splat.vocabulary.entities?.find(
      ({ word }) => word === who,
    );
    return entity?.id ?? who;
  }

  /**
   * An ID as a value: `{Baker}` is a pointer to it, a family's name its
   * members here now (a list), "this one" the one a "repeat all" is on. A
   * @variable in braces' place is what it holds.
   */
  private pointer(id: string): ScriptValue {
    const held = variableOfScriptId(id);
    if (held !== undefined) return this.variable(held);
    const key = scriptIdKey(id);
    if (this.parts.eachKeys.has(key))
      return thisOneOf(this.state.locals) ?? NOTHING;
    // `{Family}` is asked about, never held. `{Siblings}`: the others in
    // the family of the script whose turn it is, as they are now.
    if (key === FAMILY_ID_KEY) return NOTHING;
    if (key === SIBLINGS_ID_KEY) {
      const family = this.familyOf(SCRIPT_ME_ID);
      const mine = this.mine();
      if (family === undefined) return [];
      const { things, cast } = this.parts;
      const name = scriptIdKey(family);
      const members = things.family?.(this.own, name) ?? cast?.family(name);
      return (members ?? [])
        .filter(
          (one) =>
            mine === undefined ||
            !isScriptPointer(one) ||
            this.refKey(one.ref) !== this.refKey(mine),
        )
        .slice(0, SCRIPT_LIST_MOST);
    }
    const ref = this.thing(id);
    if (ref === SCRIPT_NO_THING) return NOTHING;
    const { things, cast } = this.parts;
    const one = this.found(ref, id);
    if (one || id === SCRIPT_ME_ID) return one ?? NOTHING;
    const name = scriptIdKey(ref);
    const members = things.family?.(this.own, name) ?? cast?.family(name);
    return members ? members.slice(0, SCRIPT_LIST_MOST) : NOTHING;
  }

  things(id: string): ScriptPointer[] {
    const value = this.pointer(id);
    const things = isScriptList(value)
      ? scriptListThings(value)
      : isScriptPointer(value)
        ? [value]
        : [];
    return things.filter((thing) => this.isHere(thing));
  }

  /**
   * What a "repeat all" or "repeat for … in" goes through: a family's
   * things here, a list's values (its things here), or a record's names. A
   * @variable holding one value goes through that one; nothing, none.
   */
  members(id: string): ScriptList | ScriptRecord {
    const value = this.pointer(id);
    if (isScriptRecord(value)) return value;
    if (isScriptList(value))
      return value.filter((one) => !isScriptPointer(one) || this.isHere(one));
    if (isScriptPointer(value)) return this.isHere(value) ? [value] : [];
    if (typeof value === "string" || typeof value === "number") return [value];
    return [];
  }

  familyOf(id: string): string | undefined {
    const { things, cast } = this.parts;
    const thing = this.thing(id);
    return things.familyOf?.(this.own, thing) ?? cast?.familyOf(thing);
  }

  /** A thing's ref as two are compared. */
  refKey(ref: string): string {
    return this.parts.things.key?.(ref) ?? scriptIdKey(ref);
  }

  // Values.

  /**
   * A thing that's gone for good reads as nothing, and drops out of a
   * list. One that is only somewhere else is kept, for when it's back.
   */
  private present(value: ScriptValue): ScriptValue {
    if (isScriptPointer(value)) return this.isGone(value) ? NOTHING : value;
    if (isScriptList(value)) {
      const gone = (one: ScriptListItem) =>
        isScriptPointer(one) && this.isGone(one);
      if (value.some(gone)) return value.filter((one) => !gone(one));
    }
    return value;
  }

  /**
   * A @variable as this script sees it: a function's own @values first,
   * then the script's own (`my @x is …`), then the game's with this
   * script's writes on top. "shared @x" is always the game's.
   */
  variable(name: string): ScriptValue {
    return this.present(this.variableAsKept(name));
  }

  /** What a path looks up now, name by name; undefined when a step is neither. */
  private pathKeys({ steps }: ScriptPath): ScriptKey[] | undefined {
    const keys: ScriptKey[] = [];
    for (const step of steps) {
      const key = scriptKeyOf(this.value(step));
      if (key === undefined) return undefined;
      keys.push(key);
    }
    return keys;
  }

  /** Changes what is at the end of a path: its @variable gets a new value. */
  private changePath(
    name: string,
    path: ScriptPath,
    change: (
      root: ScriptValue,
      keys: readonly ScriptKey[],
    ) => { value: ScriptValue; made: string[] } | { why: string },
  ): void {
    const keys = this.pathKeys(path);
    const done = keys
      ? change(this.variable(path.base), keys)
      : { why: "part of it isn't a name or a place" };
    if ("why" in done) {
      if (this.logging)
        this.report(`${this.shown(name)} wasn't changed: ${done.why}`);
      return;
    }
    if (this.logging)
      for (const made of done.made)
        this.report(
          `There was no "${made}" in ${this.shown(path.base)}, so ${this.shown(name)} made it`,
        );
    this.setVariable(path.base, done.value);
  }

  /** `remove @months.2`. */
  removeVariable(name: string): void {
    const path = readPathVariable(name);
    if (path) this.changePath(name, path, scriptWithout);
  }

  variableAsKept(name: string): ScriptValue {
    const path = readPathVariable(name);
    if (path) {
      const keys = this.pathKeys(path);
      return keys
        ? keys.reduce(scriptInside, this.variable(path.base))
        : NOTHING;
    }
    const property = readPropertyVariable(name);
    if (property)
      return (
        this.parts.properties[property.property]?.get(
          this.own,
          property.who,
          property.to,
        ) ?? NOTHING
      );
    const fromMessage = readMessageVariable(name);
    if (fromMessage !== undefined) return this.messageValue(fromMessage);
    if (name.startsWith(SHARED_VARIABLE))
      return this.sharedVariable(name.slice(SHARED_VARIABLE.length));
    const theirs = readTheirVariable(name);
    if (theirs) {
      // "{sender} @count": the sender's own @count.
      const id = scriptIdKey(this.thing(theirs.id));
      const key = `${id}\n${theirs.name}`;
      if (this.theirWrites?.has(key)) return this.theirWrites.get(key)!;
      return (
        this.world.theirs?.(
          id,
          theirs.name,
          ...this.parts.marks.map((mark) => this.runMark(mark)),
        ) ?? NOTHING
      );
    }
    // A function's own @values first, the innermost one's on top.
    const frames = this.state.locals ?? [];
    const place = framePlace(frames, name);
    if (place)
      return frames[place.at]!.find((entry) => entry[0] === place.entry)![1];
    const tests = this.testLocals();
    if (tests && Object.hasOwn(tests, name)) return tests[name]!;
    const { mine } = this.state;
    if (mine && Object.hasOwn(mine, name)) return mine[name]!;
    return this.sharedVariable(name);
  }

  /**
   * What the message this `when "alarm"` heard brought: a value by name
   * ("count") or number ("#2"), or who set it off; or what the game's event
   * brought. Nothing when it didn't bring it.
   */
  private messageValue(name: string): ScriptValue {
    const { run } = this.state;
    const event = run?.event;
    const own = messageOwnOf(name);
    if (own !== undefined) {
      // `sender name`, `sender id`, and what a game says of every sender.
      const known =
        run && !EVENT_PARTS.has(own)
          ? ((this.sender() as Record<string, unknown>)[own] as
              ScriptValue | undefined)
          : undefined;
      return known ?? run?.brings?.[own] ?? NOTHING;
    }
    if (!event) return NOTHING;
    if (name.startsWith("#"))
      return event.values[Number(name.slice(1)) - 1] ?? NOTHING;
    const at = event.names?.indexOf(name) ?? -1;
    return at < 0 ? NOTHING : (event.values[at] ?? NOTHING);
  }

  private writes() {
    if (!this.written) {
      this.written = { values: new Map(), added: 0 };
      for (const [name, value] of this.state.writes ?? [])
        this.noteWrite(name, value);
    }
    return this.written;
  }

  private noteWrite(name: string, value: ScriptValue): void {
    const known = this.writes();
    if (
      !known.values.has(name) &&
      storedVariable(this.world.variables, name) === undefined
    )
      known.added += 1;
    known.values.set(name, value);
  }

  sharedVariable(name: string): ScriptValue {
    // Set to nothing this tick is nothing, not what the game still stores.
    const { values } = this.writes();
    return values.has(name)
      ? values.get(name)!
      : (storedVariable(this.world.variables, name) ?? NOTHING);
  }

  /**
   * A value to put in a @variable whole: made to fit (`kept`), and a list
   * too big for one cut to the values there is room for.
   */
  assigned(name: string, given: ScriptValue): ScriptValue {
    const value = this.kept(given);
    if (!isScriptList(value)) return value;
    // "[" and "]", less the comma the last value goes without.
    let letters = 1;
    const room = value.findIndex(
      (one) => (letters += scriptValueSize(one) + 1) > this.parts.valueMost,
    );
    if (room < 0) return value;
    if (this.logging)
      this.report(
        `A list of ${value.length} is too much for ${this.shown(name)}, so it has the first ${room}`,
      );
    return value.slice(0, room);
  }

  /**
   * Whether a @variable has room for a value. One that is too big is left
   * out, and the log says so: cut short, it could be wrong without a sign.
   */
  fits(name: string, value: ScriptValue): boolean {
    if (
      typeof value !== "string" &&
      !isScriptList(value) &&
      !isScriptRecord(value)
    )
      return true;
    const letters = scriptValueSize(value);
    const most = this.parts.valueMost;
    if (letters <= most) return true;
    if (this.logging)
      this.report(
        `That's too much for ${this.shown(name)}: ${letters} letters, and a variable holds ${most}. It wasn't changed`,
      );
    return false;
  }

  setVariable(name: string, value: ScriptValue): void {
    const path = readPathVariable(name);
    if (path) {
      this.changePath(name, path, (root, keys) =>
        scriptWith(root, keys, value),
      );
      return;
    }
    if (!this.fits(name, value)) return;
    const property = readPropertyVariable(name);
    if (property) {
      this.parts.properties[property.property]?.set?.(
        this.own,
        value,
        property.who,
      );
      return;
    }
    if (name.startsWith(SHARED_VARIABLE)) {
      this.setSharedVariable(name.slice(SHARED_VARIABLE.length), value);
      return;
    }
    // "{Guard} @blocks is 6": the game sets it after this turn; till then,
    // this script sees what it set.
    const theirs = readTheirVariable(name);
    if (theirs) {
      // "{sender} @count is 2": who that is now, as reading it does.
      const id = this.thing(theirs.id);
      (this.theirWrites ??= new Map()).set(
        `${scriptIdKey(id)}\n${theirs.name}`,
        value,
      );
      // It isn't one of the things a script can only do so many of.
      (this.state.effects ??= []).push({
        kind: "their_variable",
        id,
        name: theirs.name,
        value,
        from: this.world.who ?? "Script",
        ...this.runMarks(),
      });
      return;
    }
    // A function's own @value changes only while the function runs.
    const frames = this.state.locals ?? [];
    const place = framePlace(frames, name);
    if (place) {
      this.state.locals = frames.map((frame, index) =>
        index === place.at
          ? frame.map((entry): [string, ScriptValue] =>
              entry[0] === place.entry ? [place.entry, value] : entry,
            )
          : frame,
      );
      return;
    }
    // One the rules for testing made their own.
    const tests = this.testLocals();
    if (tests && Object.hasOwn(tests, name)) {
      this.state.tests = { ...tests, [name]: value };
      return;
    }
    // The script's own, when it has one by that name.
    const { mine } = this.state;
    if (mine && Object.hasOwn(mine, name)) {
      this.state.mine = { ...mine, [name]: value };
      return;
    }
    this.setSharedVariable(name, value);
  }

  /**
   * Whether the lines running are those of one of the five rules for
   * testing itself, and not of a function it called.
   */
  private inTestRule(): boolean {
    const { run } = this.state;
    return (
      run !== undefined &&
      run.fn === undefined &&
      SCRIPT_TEST_RULES.has(this.program.rules[run.rule]?.event ?? "")
    );
  }

  /**
   * What the rules for testing have made their own, when one of them is
   * what is running. A function it calls doesn't see them, as it doesn't
   * see what any other rule or function made local.
   */
  private testLocals(): ScriptVariables | undefined {
    return this.state.tests && this.inTestRule() ? this.state.tests : undefined;
  }

  /**
   * `local @line = …`, before the line sets it: @line is the running
   * function's own from here on, or the running rule's. It begins as what
   * @line is now, for a line that reads it too ("local @line = @line + 1").
   * In one of the five rules for testing it is all five's, and stays when
   * the rule is over.
   */
  makeLocal(name: string): void {
    const frames = this.state.locals ?? [];
    let at = frames.length - 1;
    while (at >= 0 && isCountFrame(frames[at])) at -= 1;
    const entry = localName(name);
    // No function is running, and the rule has no frame yet: all that is
    // above are the "repeat"s it is in.
    if (at < 0) {
      if (!this.state.run || this.state.run.fn !== undefined) return;
      const now = this.variable(name);
      if (this.inTestRule()) {
        const { tests } = this.state;
        if (!tests || !Object.hasOwn(tests, name))
          this.state.tests = { ...tests, [name]: now };
      } else this.state.locals = [[[entry, now]], ...frames];
      return;
    }
    if (frames[at]!.some((each) => each[0] === entry)) return;
    const now = this.variable(name);
    this.state.locals = frames.map((frame, index) =>
      index === at ? [...frame, [entry, now]] : frame,
    );
  }

  setSharedVariable(name: string, value: ScriptValue): void {
    // A game keeps so many variables; a new one past that is forgotten.
    const { values, added } = this.writes();
    const known =
      values.has(name) ||
      storedVariable(this.world.variables, name) !== undefined;
    this.stored ??= variableCount(this.world.variables);
    if (!known && this.stored + added >= SCRIPT_SHARED_VARIABLES_MOST) return;
    // `state` is this turn's own copy, so its lists are added to in place.
    (this.state.writes ??= []).push([name, value]);
    this.noteWrite(name, value);
  }

  /**
   * A number as @variables keep it: within their limits, and rounded to 6
   * places, so adding 0.1 three times makes 0.3, not 0.30000000000000004.
   */
  keptNumber(value: number): number {
    const { min, max } = this.parts.numberLimits;
    return Math.min(max, Math.max(min, Math.round(value * 1e6) / 1e6));
  }

  private keptOne<Value extends ScriptValue>(value: Value): Value {
    return (
      typeof value === "number"
        ? this.keptNumber(value)
        : typeof value === "string"
          ? value.slice(0, SCRIPT_VALUE_MAX_LETTERS)
          : value
    ) as Value;
  }

  kept(value: ScriptValue): ScriptValue {
    return isScriptList(value)
      ? value.slice(0, SCRIPT_LIST_MOST).map((one) => this.keptOne(one))
      : this.keptOne(value);
  }

  value(value: ScriptValueArg | undefined): ScriptValue {
    if (value === undefined) return NOTHING;
    // Words with code in brackets: its answers, put in now.
    if (typeof value === "string" && value.includes(SCRIPT_RESULT_MARK))
      return this.withResults(value);
    if (isScriptValueAsIs(value)) return value;
    if ("id" in value) return this.pointer(value.id);
    if ("result" in value)
      return this.state.run?.results?.[value.result] ?? NOTHING;
    if (!isScriptMath(value)) return this.variable(value.variable);
    return this.keptNumber(
      scriptMathValue(
        value,
        (side) => scriptNumber(this.value(side)),
        () => {
          if (this.logging)
            this.report("Dividing by 0 can't be done, so that part gives 0.");
        },
      ),
    );
  }

  /** What a number slot written as a @variable or math comes to. */
  numberOf(ref: ScriptNumberRef): number {
    return (
      scriptNumber(
        ref.math !== undefined
          ? this.value(ref.math)
          : this.variable(ref.variable),
      ) * (ref.times ?? 1)
    );
  }

  /**
   * A word's slots with those written as a @variable ("within @range
   * blocks") read now, each kept within the word's limits for its kind.
   */
  withNumbers(word: string, args: ScriptArgs): ScriptArgs {
    if (!args.refs) return args;
    const { splat } = this.parts;
    const read: ScriptArgs = { ...args };
    for (const [slot, ref] of Object.entries(args.refs)) {
      if (!ref) continue;
      const kind = SECONDS_SLOTS.has(slot) ? "seconds" : slot;
      const { min, max } = scriptArgLimits(
        splat,
        scriptWordOf(splat, word),
        kind,
      );
      read[slot] = Math.min(max, Math.max(min, this.numberOf(ref)));
    }
    return read;
  }

  /**
   * A step's slots with what this script worked out for them put in, for
   * another to do: that one has answers of its own. An "@" in an answer is a
   * plain one, as the other fills the words in.
   */
  withAnswers(args: ScriptArgs): ScriptArgs {
    const words = (text: string) =>
      text.replace(RESULT_IN_WORDS, (mark) =>
        this.withResults(mark).replaceAll("@", SCRIPT_PLAIN_AT),
      );
    const value = (one: ScriptValueArg) =>
      typeof one === "string" ||
      (one !== null && typeof one === "object" && "result" in one)
        ? this.value(one)
        : one;
    return {
      ...args,
      ...(args.text === undefined ? {} : { text: words(args.text) }),
      ...(args.answers ? { answers: args.answers.map(words) } : {}),
      ...(args.value === undefined ? {} : { value: value(args.value) }),
      ...(args.valueTo === undefined ? {} : { valueTo: value(args.valueTo) }),
    };
  }

  ruleArgs(index: number): ScriptArgs {
    const rule = this.program.rules[index]!;
    return this.withNumbers(rule.event, rule.args);
  }

  filledIn(text: string): string {
    return this.withResults(
      scriptWords(
        // "{Guard} @x" is the Guard's own @x.
        (text.includes("{")
          ? text.replace(
              THEIR_VARIABLE_IN_WORDS,
              (_, id: string, name: string) =>
                scriptValueText(
                  this.variable(theirVariable(id.trim(), name.toLowerCase())),
                ),
            )
          : text
        )
          // In a `when "alarm"`: "message @count", "message 2nd value",
          // "sender name" are what the message brought; in a rule the game
          // started, "message power-up" is.
          .replace(this.parts.messageInWords, (written: string, ...found) => {
            const read = messageWrittenRead(this.parts.splat, [
              written,
              ...(found.slice(0, 4) as (string | undefined)[]),
            ] as RegExpMatchArray).toLowerCase();
            if (read === "") return written;
            // Every rule has a sender and a message. What only a game's
            // own event brings is filled in where it brought it.
            const thing = messageOwnOf(read);
            const { run } = this.state;
            const there =
              thing !== undefined && this.parts.brought.has(thing)
                ? run?.brings?.[thing] !== undefined
                : run !== undefined;
            return there ? scriptValueText(this.messageValue(read)) : written;
          })
          .replace(
            // "shared @x" is the game's @x ("\shared" is a plain word: lexer.ts).
            /(?<!\uE001)(shared\s+)?@([a-z0-9_]+)/gi,
            (_, shared: string | undefined, name: string) =>
              scriptValueText(
                this.variable(
                  (shared ? SHARED_VARIABLE : "") + name.toLowerCase(),
                ),
              ),
          ),
      ),
    );
  }

  /**
   * Code in brackets in the words ("Hi (@name then upper case)") put in:
   * it ran before the line, and left a mark for its answer. Last, so an
   * answer with "@" in it stays as it is.
   */
  private withResults(text: string): string {
    return text.includes(SCRIPT_RESULT_MARK)
      ? text.replace(RESULT_IN_WORDS, (_, place: string) =>
          scriptValueText(this.state.run?.results?.[Number(place)] ?? NOTHING),
        )
      : text;
  }

  holds(condition: ScriptCondition): boolean {
    return conditionHolds(this, condition, this.state.run ?? NO_RUN);
  }

  // Doing things.

  effect(effect: ScriptEffect): void {
    (this.state.effects ??= []).push(effect);
    // Enough for one tick: the rest of its steps wait for the next.
    if (this.state.effects.length >= EFFECTS_PER_TICK) this.full = true;
  }

  apply(word: string, written: ScriptArgs): void {
    doStep(this, word, written);
  }

  /** A step it started is still under way, so its rule waits. */
  busy(): boolean {
    const { state } = this;
    return (
      (state.waitUntilTick !== undefined && this.tick < state.waitUntilTick) ||
      state.modeFor !== undefined ||
      state.telling !== undefined ||
      state.broadcasting !== undefined ||
      state.spying !== undefined ||
      state.doing !== undefined ||
      state.asking !== undefined ||
      this.parts.game.busy?.(this.own) === true
    );
  }

  /** A logged step that took time is done: how long, and any answer. */
  finished(run: ScriptRun): void {
    const { pending } = run;
    if (!pending) return;
    delete run.pending;
    if (!this.logging) return;
    const answer =
      pending.variable === undefined
        ? ""
        : `, ${this.shownVariable(pending.variable)} is ${scriptLogValue(this.variable(pending.variable))}`;
    this.report(
      `${pending.text}: done after ${this.since(pending.startTick)}${answer}`,
    );
  }

  /** A step with "log" in front: it runs, and says what it did. */
  loggedStep(
    { word, args }: Extract<ScriptInstruction, { op: "do" }>,
    text: string,
  ): void {
    const name = args.variable;
    const before = name === undefined ? undefined : this.variable(name);
    const ran = this.state.run;
    this.apply(word, args);
    // The step stopped its own rule, as a question with no answer does.
    if (ran && !this.state.run) return;
    const mode = this.parts.modes.has(word);
    if (mode)
      this.report(
        `${text}: ${this.parts.game.explain?.mode?.(this.own, word) ?? "started"}`,
      );
    if (this.busy()) {
      if (this.state.run)
        this.state.run.pending = {
          text,
          startTick: this.tick,
          ...(name !== undefined ? { variable: name } : {}),
        };
      return;
    }
    if (mode) return;
    if (name !== undefined && before !== undefined) {
      const property = readPropertyVariable(name);
      const setting = property
        ? this.parts.properties[property.property]?.setting
        : undefined;
      const was = scriptLogValue(before);
      const now = scriptLogValue(this.variable(name));
      this.report(
        setting
          ? `${text}: ${setting(was, now)}`
          : `${text}: ${this.shownVariable(name)} is now ${now} (was ${was})`,
      );
    } else if (args.text?.includes("@"))
      this.report(`${text}: "${this.filledIn(args.text)}"`);
    else this.report(`${text}: done`);
  }

  // Rules and runs.

  /** Something the running rule was marked with when it started. */
  private runMark(mark: string): unknown {
    return (this.state.run as Fields | undefined)?.[mark];
  }

  /** The running rule's marks, for what it does to others. */
  runMarks(): Fields {
    const marks: Fields = {};
    for (const mark of this.parts.marks) {
      const value = this.runMark(mark);
      if (value !== undefined) marks[mark] = value;
    }
    return marks;
  }

  fire(event: string, when?: (rule: number) => boolean | ScriptStart): void {
    if (!this.program.listens.has(event)) return;
    this.program.rules.forEach((rule, index) => {
      if (rule.event !== event) return;
      const start = when ? when(index) : true;
      if (start) this.start(index, start === true ? {} : start);
    });
  }

  /** Starts a rule, unless the script's owner is past starting it. */
  start(rule: number, start: ScriptStart = {}, detail?: string): void {
    const only = this.parts.game.only?.(this.own);
    if (only !== undefined && this.program.rules[rule]?.event !== only) return;
    startRule(this, rule, start, detail);
  }

  /** Runs the rule running now until it has to wait. */
  execute(): void {
    runSteps(this);
  }

  stop(): void {
    this.clearWaits();
    const { state } = this;
    state.run = undefined;
    state.paused = undefined;
    state.heard = undefined;
  }

  /** What the running rule waits for is forgotten. */
  clearWaits(): void {
    const { state } = this;
    state.waitUntilTick = undefined;
    state.telling = undefined;
    state.broadcasting = undefined;
    // (Only a script that is tested has one: its state is as it was.)
    delete state.spying;
    state.locals = undefined;
    for (const field of this.parts.waits) (state as Fields)[field] = undefined;
  }

  /** The running rule and what it waits for, to put by. */
  heldRun(): ScriptTrack {
    const { state } = this;
    const held: Fields = { run: state.run };
    for (const field of [
      "waitUntilTick",
      "telling",
      "broadcasting",
      "spying",
      "locals",
      ...this.parts.waits,
    ]) {
      const value = (state as Fields)[field];
      if (value !== undefined) held[field] = value;
    }
    return held as ScriptTrack;
  }

  /** A rule that was put by is the running one again. */
  resume(held: ScriptTrack): void {
    const { state } = this;
    state.run = held.run;
    state.waitUntilTick = held.waitUntilTick;
    state.telling = held.telling;
    state.broadcasting = held.broadcasting;
    if (held.spying) state.spying = held.spying;
    else delete state.spying;
    state.locals = held.locals;
    for (const field of this.parts.waits)
      (state as Fields)[field] = (held as Fields)[field];
  }

  /** A track's go: its run and what it waits for, then put back. */
  onTrack(track: ScriptTrack, go: () => void): void {
    this.resume(track);
    const before = this.track;
    this.track = track;
    go();
    this.track = before;
    const { state } = this;
    // A run ends only past its last step, so a finished track goes.
    if (state.run) {
      track.run = state.run;
      track.waitUntilTick = state.waitUntilTick;
      track.telling = state.telling;
      track.broadcasting = state.broadcasting;
      if (state.spying) track.spying = state.spying;
      else delete track.spying;
      track.locals = state.locals;
      for (const field of this.parts.waits)
        (track as Fields)[field] = (state as Fields)[field];
    } else state.tracks = state.tracks?.filter((other) => other !== track);
    state.run = undefined;
    this.clearWaits();
  }

  runTrack(track: ScriptTrack): void {
    this.ran.add(track);
    this.onTrack(track, () => {
      this.yielded = false;
      // Each rule has its own share of the tick's steps, so one busy rule
      // can't use up the others'.
      this.budget = Math.max(
        STEPS_PER_TRACK,
        Math.floor(STEPS_PER_TICK / (this.state.tracks?.length || 1)),
      );
      this.execute();
    });
  }

  /** Out of a "repeat for": its @variable goes. */
  leaveCount(): void {
    const frames = this.state.locals ?? [];
    if (!isCountFrame(frames.at(-1))) return;
    const left = frames.slice(0, -1);
    this.state.locals = left.length > 0 ? left : undefined;
  }
}

/** A property as kids write it: "my row". */
export function propertyShown(splat: SplatScript, name: string): string {
  const property = readPropertyVariable(name);
  return property ? scriptPropertyShown(splat, property) : name;
}
