/**
 * What a game tells its player: what its words do, what happens in it, and
 * what its scripts can ask about. Every part is optional: the language's
 * own steps, checks and rules need nothing from the game.
 *
 * Each part is given the turn it is for (ScriptTurn): one script's go in
 * one tick, with all a game needs to read values and do things.
 */
import type { ScriptCondition, ScriptConditionAtom } from "../conditions";
import type { ScriptEnding } from "../exits";
import type { ScriptSources } from "../imports";
import type { ScriptWho } from "../lexer";
import type { ScriptValueArg } from "../phrases";
import type { ScriptLog, ScriptTests } from "./log";
import type { ScriptWindow } from "./window";
import type { ScriptOwnerMarks, ScriptProgram } from "./program";
import type {
  ScriptArgsOf,
  ScriptEffect,
  ScriptGame,
  ScriptListItemOf,
  ScriptMarksOf,
  ScriptNotesOf,
  ScriptPointerOf,
  ScriptRun,
  ScriptSender,
  ScriptState,
  ScriptTrack,
  ScriptValueOf,
  ScriptWorld,
} from "./types";

/** What a rule starts with, when the game has more to say than "now". */
export type ScriptStart<Game extends ScriptGame = ScriptGame> = {
  /** What the event brings: `message power-up` ("power-up"). */
  brings?: Readonly<Record<string, ScriptValueOf<Game>>>;
  /** Its marks, like which player set it off (ScriptPlayerOptions.marks). */
  marks?: Partial<ScriptMarksOf<Game>>;
  /**
   * The one thing it happened at, among those that share the script:
   * `{message target}`.
   */
  at?: ScriptSender<Game>;
};

/** One script's turn in one tick. */
export type ScriptTurn<Game extends ScriptGame = ScriptGame> = {
  readonly program: ScriptProgram;
  /** The script's state, this turn's own copy: a step can change it. */
  readonly state: ScriptState<Game>;
  readonly world: ScriptWorld<Game>;
  /** What this turn writes down for the game (ScriptPlayerOptions.notes). */
  readonly notes: ScriptNotesOf<Game>;
  readonly tick: number;
  /** The script starts this turn: its first ever, or afresh. */
  readonly fresh: boolean;
  /** The rule whose go it is, where rules run side by side. */
  readonly track: ScriptTrack<Game> | undefined;

  /** What a slot's value comes to now: a @variable read, math worked out. */
  value(value: ScriptValueArg | undefined): ScriptValueOf<Game>;
  /** What a @variable holds now, by its name as the reader gives it. */
  variable(name: string): ScriptValueOf<Game>;
  /** Gives a @variable a value, wherever it's kept. */
  setVariable(name: string, value: ScriptValueOf<Game>): void;
  /**
   * A value fit to keep in a @variable: a number within the language's
   * limits, words cut to length, a list to its most.
   */
  kept(value: ScriptValueOf<Game>): ScriptValueOf<Game>;
  /** Words in quotes with every "@name" in them put in. */
  filledIn(text: string): string;
  /** Whether a check is true now. */
  holds(condition: ScriptCondition): boolean;

  /**
   * The thing an ID names, as the game knows it: `{sender}` is the
   * sender, `@door` what the @variable points at. On a stage, `{mill DOOR}`
   * is "Mill door" when the cast or `things.find` has it so. A step's own
   * `id` has been through this already.
   */
  thing(id: string): string;
  /**
   * The ID of who a property is asked of: this script's own for "my
   * health", the Baker's for `{Baker}'s health`, the entity's for "the
   * hero's health". Undefined for a script with no ID.
   */
  whose(who: ScriptWho): string | undefined;
  /** The things an ID or a @variable names: a list's, one, or none. */
  things(id: string): ScriptPointerOf<Game>[];

  /** Something the script does to the game, for the game after this turn. */
  effect(effect: ScriptEffect<Game>): void;
  /** The step takes this long: the next one runs when it's over. */
  wait(seconds: number): void;
  /** The next step runs next tick, once the game has done this one. */
  nextTick(): void;
  /** Ticks in this many seconds. */
  ticks(seconds: number): number;
  /** Ticks a change takes: "over 2 seconds", "slowly", or 0 for at once. */
  overTicks(args: ScriptArgsOf<Game>): number;
  /**
   * A number between two, picked the same on every machine; `from` itself
   * without a `to`. `part` names what it is for, so two picks on one line
   * are each their own.
   */
  picked(from: number, to: number | undefined, part: string): number;
  /** A chance from 0 up to 1 for this step, the same on every machine. */
  roll(part: string | number): number;

  /**
   * Starts the script's rules for one of the game's events, in the order
   * they are written. `when` picks which, by its place in `program.rules`:
   * true, or what the rule starts with (ScriptStart). Absent: all of them.
   */
  fire(
    event: string,
    when?: (rule: number) => boolean | ScriptStart<Game>,
  ): void;
  /** A rule's slots, each @variable in them read now. */
  ruleArgs(rule: number): ScriptArgsOf<Game>;
  /** Runs one step, as if the script had it here. */
  apply(word: string, args: ScriptArgsOf<Game>): void;
  /**
   * Stops the rule running, what it waits for, the rules put by for it and
   * the messages it still has to hear. In a script whose rules go side by
   * side, the others go on. What the game's own steps keep in the state is
   * the game's to clear.
   */
  stop(): void;

  /** Whether the script log is on: `report` does nothing when it isn't. */
  readonly logging: boolean;
  /** Writes a line in the script log. */
  report(text: string): void;
  /** How long since a tick, for the log: "2.4 seconds". */
  since(startTick: number): string;
  /** This script as its messages name it (ScriptEvent.sentBy). */
  sentBy(): string;
};

/**
 * What one of the game's words does when its step runs. `args` are its
 * slots with every @variable read; `written`, as the line has them.
 */
export type ScriptStepHandler<Game extends ScriptGame = ScriptGame> = (
  turn: ScriptTurn<Game>,
  args: ScriptArgsOf<Game>,
  step: { word: string; written: ScriptArgsOf<Game> },
) => void;

/**
 * A step that is over when the game says so, not after a time: walking to a
 * door, a question that waits for its answer. While it goes on, its word
 * and slots are in the script's state (`state.doing`), so it is saved with
 * the rest, and put by while a message has its go.
 */
export type ScriptLastingStep<Game extends ScriptGame = ScriptGame> = {
  /** As the step starts. */
  start?: ScriptStepHandler<Game>;
  /**
   * Whether it is still going: asked first thing in each turn after the
   * one it started in. False, and the next step runs. `args` are its slots
   * as they were read when it started.
   */
  going(turn: ScriptTurn<Game>, args: ScriptArgsOf<Game>): boolean;
  /**
   * For a step that asks the player something and waits for the answer. In
   * a run that a spy started (`do @spy`, in a test) nobody is asked:
   * the spy's next answer is given to `answer`, and the step is over at
   * once, without `start` or `going`.
   */
  asks?: {
    /**
     * The question as words, for the spy's `asked`. Undefined: it has
     * nothing to ask this time, and runs as it does in a game.
     */
    question(
      turn: ScriptTurn<Game>,
      args: ScriptArgsOf<Game>,
    ): string | undefined;
    /**
     * Does what the player's answer would do. False: this answer won't do,
     * and the run is stopped.
     */
    answer(
      turn: ScriptTurn<Game>,
      args: ScriptArgsOf<Game>,
      answer: string,
    ): boolean;
  };
};

/** One of the game's checks (`checks` in its vocabulary), by its kind. */
export type ScriptCheckHandler<
  Game extends ScriptGame = ScriptGame,
  // Each check has fields of its own, which only its handler knows.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Check = any,
> = {
  /** Whether it is true now, for this run (a check in a "when" has one too). */
  holds(turn: ScriptTurn<Game>, check: Check, run: ScriptRun<Game>): boolean;
  /** What it read, for the log: "the {Mill door} is open". */
  explain?(turn: ScriptTurn<Game>, check: Check, run: ScriptRun<Game>): string;
  /**
   * The ID it is about, for "all @doors are open", when that isn't its
   * `id`; and the same check about another.
   */
  about?: {
    id(check: Check): string | undefined;
    with(check: Check, id: string): ScriptConditionAtom;
  };
};

/** One of the game's properties ("my health"), by its key. */
export type ScriptPropertyHandler<Game extends ScriptGame = ScriptGame> = {
  /** What it is now. Null is nothing: it can't be known, or isn't there. */
  get(
    turn: ScriptTurn<Game>,
    who: ScriptWho,
    to: ScriptWho | undefined,
  ): ScriptValueOf<Game>;
  /** "my row is 2", for one a script can set. */
  set?(
    turn: ScriptTurn<Game>,
    value: ScriptValueOf<Game>,
    who: ScriptWho,
  ): void;
  /** Its number is in percent, and the log says so: "40%". */
  percent?: true;
  /** What the log says when a script sets it, when it isn't done at once. */
  setting?(before: string, after: string): string;
};

/**
 * A game's files, for `the json of "dialog.json"` and `write the json of
 * @scores to "scores.json"`. A name is a file's name with its folders
 * ("town/riddles.txt"). It is safe to use as one: it never leads out of the
 * folder it is in, starts with a dot, or ends in anything but .json or .txt.
 *
 * Undefined is "not yet": the player asks again each tick, with the same
 * token, until there is an answer. A saved game that goes on asks again too,
 * and so may ask for one your game never heard of.
 */
export type ScriptFiles<Game extends ScriptGame = ScriptGame> = {
  /**
   * What is in a file, as text (UTF-8). `text: null`: there is no such
   * file. `problem`: why it can't be read, for the script log.
   */
  read(
    file: { name: string; token: string },
    world: ScriptWorld<Game>,
  ): { text: string | null } | { problem: string } | undefined;
  /**
   * Keeps a JSON file whole, in place of the one with that name. A later
   * `read` of the name gives it. `problem`: why it can't be kept.
   */
  write(
    file: { name: string; token: string; text: string },
    world: ScriptWorld<Game>,
  ): { written: true } | { problem: string } | undefined;
};

/** How a player finds the things scripts name. */
export type ScriptThings<Game extends ScriptGame = ScriptGame> = {
  /**
   * The thing a ref or an ID names here, as a value: `@boss is {Slime
   * King}`. Undefined for a family's name, or nothing here by it.
   * `written`: the ID as the script has it.
   */
  find?(
    turn: ScriptTurn<Game>,
    ref: string,
    written: string,
  ): ScriptPointerOf<Game> | undefined;
  /**
   * The members of a family here now, by its name (scriptIdKey), in an
   * order that stays the same. Undefined for a name that's no family's.
   */
  family?(
    turn: ScriptTurn<Game>,
    name: string,
  ): readonly ScriptListItemOf<Game>[] | undefined;
  /** The name of the family a thing is in, for `{…} is in {Ghosts}`. */
  familyOf?(turn: ScriptTurn<Game>, id: string): string | undefined;
  /**
   * A name that means a certain thing to this script, `{me}` or "my {left
   * head}", as the ref the game knows it by. Undefined: the ID is the ref.
   */
  named?(turn: ScriptTurn<Game>, id: string, key: string): string | undefined;
  /** Whether a thing is where this script can reach it. Absent: always. */
  here?(turn: ScriptTurn<Game>, thing: ScriptPointerOf<Game>): boolean;
  /**
   * Whether a thing is gone for good, so a @variable that points at it
   * reads as nothing. Absent: never.
   */
  gone?(turn: ScriptTurn<Game>, thing: ScriptPointerOf<Game>): boolean;
  /** How two refs are compared. Absent: as IDs are (scriptIdKey). */
  key?(ref: string): string;
  /** A thing in full for `log @door`: where it is, what it is. */
  shown?(turn: ScriptTurn<Game>, thing: ScriptPointerOf<Game>): string;
};

export type ScriptPlayerOptions<Game extends ScriptGame = ScriptGame> = {
  /**
   * What each of the game's steps and settings does, by its word's id. One
   * that takes a set time calls ScriptTurn.wait; one that is over when the
   * game says so is a ScriptLastingStep.
   */
  steps?: Readonly<
    Record<string, ScriptStepHandler<Game> | ScriptLastingStep<Game>>
  >;
  /**
   * Rules for the start, before any timer: `if (turn.fresh)
   * turn.fire("when_start")`.
   */
  starts?(turn: ScriptTurn<Game>): void;
  /** Rules for what happened in the game this tick (ScriptTurn.fire). */
  events?(turn: ScriptTurn<Game>): void;
  /** The game's own checks, by kind. */
  checks?: Readonly<Record<string, ScriptCheckHandler<Game>>>;
  /** The game's properties, by key. */
  properties?: Readonly<Record<string, ScriptPropertyHandler<Game>>>;
  things?: ScriptThings<Game>;

  /** The game's own fields of a new script's state. */
  begin?(
    world: ScriptWorld<Game>,
    program: ScriptProgram,
  ): Partial<ScriptState<Game>>;
  /** What each turn has to write things down in. Absent: `{}`. */
  notes?(world: ScriptWorld<Game>): ScriptNotesOf<Game>;
  /** Who a script is, for the messages it sends. Absent: `world.who`. */
  sender?(turn: ScriptTurn<Game>): ScriptSender<Game>;
  /**
   * Who sends a rule that the game starts by itself. Absent: the name and
   * id "The game", and no thing to point at.
   */
  starter?(turn: ScriptTurn<Game>): ScriptSender<Game>;
  /**
   * The scripts others can import, by name. Needed when the game's Splat
   * Script has the "import" feature on.
   */
  sources?: ScriptSources;
  /**
   * The files scripts can read and write. Needed when the game's Splat
   * Script has the "files" feature on.
   */
  files?: ScriptFiles<Game>;
  /**
   * A script ended the game with `exit`: say its words, and end it with its
   * code, as the game does. Called once a turn is over, with all else it
   * did still in its state. A stage has stopped by then; a game that steps
   * its scripts itself must run none after it. Needed when the game's Splat
   * Script has the "exit" feature on.
   */
  exit?(ending: ScriptEnding, world: ScriptWorld<Game>): void;
  /**
   * The game's window, for the scripts that read and change it. Needed when
   * the game's Splat Script has the "window" feature on and its vocabulary
   * says whose script the window's is (Vocabulary.window).
   */
  window?: ScriptWindow<Game>;
  /** How a script's owner is told apart in its programs' keys. */
  ownerMarks?: ScriptOwnerMarks;
  /**
   * Where a script's owner started, or anything else about it that never
   * changes: its chances are its own by this and its `id`.
   */
  startedAt?(world: ScriptWorld<Game>): string;

  /**
   * Before anything else in a turn: what the game's own steps had under
   * way and is now over.
   */
  settle?(turn: ScriptTurn<Game>): void;
  /** The same for one rule: called for each that is running. */
  settleRun?(turn: ScriptTurn<Game>): void;
  /**
   * Whether something else of the game's is under way that the rule waits
   * for. For one step, ScriptLastingStep is simpler: the player then looks
   * after its state itself.
   */
  busy?(turn: ScriptTurn<Game>): boolean;
  /**
   * The fields of the state that say what a rule waits for (ScriptGame
   * .waits). They are the running rule's: put by while another has its go.
   */
  waits?: readonly string[];
  /**
   * What a run can be marked with (ScriptStart.marks), like which player
   * set it off. Runs of one rule with different marks go side by side, and
   * what a run tells others or sets of theirs is marked the same.
   */
  marks?: readonly string[];
  /** Another rule takes over: let go of what the last one had under way. */
  letGo?(turn: ScriptTurn<Game>): void;
  /**
   * A step before it is done, its slots as written. True: the game has
   * done it (or won't), so there is nothing more to do.
   */
  instead?(
    turn: ScriptTurn<Game>,
    word: string,
    written: ScriptArgsOf<Game>,
  ): boolean;
  /** Whether a step can't start yet. It's asked again next tick. */
  notYet?(turn: ScriptTurn<Game>, word: string): boolean;
  /**
   * For a script whose owner is gone (beaten, broken): the one event whose
   * rules can still start. It hears no messages and does nothing it's told.
   */
  only?(turn: ScriptTurn<Game>): string | undefined;
  /** After everything else in a turn. */
  after?(turn: ScriptTurn<Game>): void;
  /**
   * Whether nothing the script's rules listen for has changed since its
   * last turn. A script with nothing going on is then left as it is, which
   * costs next to nothing. Absent: it always has its turn.
   */
  quiet?(
    program: ScriptProgram,
    state: ScriptState<Game>,
    world: ScriptWorld<Game>,
  ): boolean;

  /** Where `log` lines go (createScriptLog). Absent: a log of its own. */
  log?: ScriptLog;
  /** Where `test if …` lines go (createScriptTests). */
  tests?: ScriptTests;
  /** What the log says besides the line itself. */
  explain?: {
    /** As a mode starts: "started, the hero is 5 blocks away". */
    mode?(turn: ScriptTurn<Game>, word: string): string;
    /** As a rule starts: "my health is 40%". */
    event?(turn: ScriptTurn<Game>, event: string): string | undefined;
  };
  /** The date and time for `the date`, `the hour`. Absent: the clock's. */
  now?(): Date;
  /** The time zone they are read in ("Europe/London"). Absent: the clock's. */
  timeZone?(): string | undefined;
  /**
   * A script went wrong in the player or a game's part. It starts afresh
   * next turn. Absent: the console says so, once for each program.
   */
  onError?(error: unknown, world: ScriptWorld<Game>): void;
};
