/**
 * What a player keeps and what it is told: a script's state between turns,
 * the world a turn sees, and the things it hands to the game.
 *
 * A game has things of its own in most of these. It names them once, in one
 * type (ScriptGame), and every type here then has them:
 *
 *     type Village = {
 *       world: { talking: boolean };
 *       state: { bubble?: string };
 *       effect: { kind: "open"; id: string };
 *     };
 */
import type { ScriptEnding } from "../exits";
import type { ScriptFileAs } from "../files";
import type { ScriptArgs } from "../phrases";
import type {
  ScriptListItem,
  ScriptPointer,
  ScriptRecord,
  ScriptValue,
} from "../values";
import type { ScriptInstruction, ScriptProgram } from "./program";

/** A game's own types, each of them optional. */
export type ScriptGame = {
  /** What a turn can see of the world, besides ScriptWorld's own. */
  world?: object;
  /** What a script's state holds for the game, besides the language's own. */
  state?: object;
  /**
   * The fields among those in `state` that belong to the rule running now,
   * not to the whole script (see ScriptPlayerOptions.waits).
   */
  waits?: object;
  /** What a run is marked with when a rule starts (ScriptPlayerOptions.marks). */
  marks?: object;
  /** What a rule running beside others keeps, besides the language's own. */
  track?: object;
  /** What a message says about its sender, besides its name and ID. */
  sender?: object;
  /** What scripts do to the game, besides messages and telling. */
  effect?: { kind: string };
  /** What one turn writes down for the game to read after it. */
  notes?: object;
  /**
   * The game's own slots (`argKinds` in its vocabulary), by name: `{
   * metres?: number }`. A step's handler has them beside the language's.
   */
  args?: object;
  /** The kinds of thing a pointer points at. */
  kind?: string;
};

type Part<
  Game extends ScriptGame,
  Key extends keyof ScriptGame,
  Otherwise,
> = Game extends { [One in Key]: infer Own } ? Own : Otherwise;

// Nothing of a game's own.
type None = unknown;

export type ScriptKindOf<Game extends ScriptGame> =
  Part<Game, "kind", string> extends infer Kind extends string ? Kind : string;
export type ScriptValueOf<Game extends ScriptGame> = ScriptValue<
  ScriptKindOf<Game>
>;
export type ScriptPointerOf<Game extends ScriptGame> = ScriptPointer<
  ScriptKindOf<Game>
>;
export type ScriptListItemOf<Game extends ScriptGame> = ScriptListItem<
  ScriptKindOf<Game>
>;
/** A step's slots: the language's own (`text`, `id`), and the game's. */
export type ScriptArgsOf<Game extends ScriptGame> = ScriptArgs &
  Part<Game, "args", None>;
export type ScriptNotesOf<Game extends ScriptGame> = Part<
  Game,
  "notes",
  Record<string, unknown>
>;
export type ScriptMarksOf<Game extends ScriptGame> = Part<Game, "marks", None>;

/** @variables by name, without the "@". */
export type ScriptVariables<Game extends ScriptGame = ScriptGame> = Record<
  string,
  ScriptValueOf<Game>
>;

/** Some @variables with their values: a function's @values, a repeat's own. */
export type ScriptFrame<Game extends ScriptGame = ScriptGame> = [
  string,
  ScriptValueOf<Game>,
][];

/** What a message brought, read in its "when" as `message @count` and the like. */
export type ScriptEvent<Game extends ScriptGame = ScriptGame> = {
  /** Its name as it's matched (scriptMessageKey). */
  key: string;
  /** This message's own mark, so its sender can tell when all are done. */
  token: string;
  values: ScriptValueOf<Game>[];
  /** The values' names, when given by name, in the order of `values`. */
  names?: string[];
  /** `sender name`: the name of who sent it. */
  name: string;
  /** `sender id`: the sender's ID as words, "Guard", or one the game made up. */
  id: string;
  /**
   * `{sender}`: the sender itself, as the game finds it. Absent: there
   * is nothing to point at.
   */
  ref?: string;
  /** The script that sent it (ScriptTurn.sentBy). */
  sentBy: string;
  /** How many messages deep it is: one set off inside another's "when" is 2. */
  depth: number;
} & Part<Game, "sender", None>;

/** Who a script is, for the messages it sends. */
export type ScriptSender<Game extends ScriptGame = ScriptGame> = {
  name: string;
  id: string;
  ref?: string;
} & Part<Game, "sender", None>;

/** A step that takes time, logged: reported when it's done or cut short. */
export type ScriptLogPending = {
  text: string;
  startTick: number;
  /** The @variable the step gives a value when it's done. */
  variable?: string;
};

/** Where a rule's run is: which code, which step, inside which repeats. */
export type ScriptRun<Game extends ScriptGame = ScriptGame> = {
  /**
   * Its rule (`program.rules`), or SCRIPT_TOLD_RULE, or SCRIPT_SPIED_RULE for
   * a function that a spy started.
   */
  rule: number;
  /** The function it's in (`program.functions`); in the rule's own code when absent. */
  fn?: number;
  step: number;
  /** How many rounds each repeat it's in has left, innermost last. */
  counts: number[];
  /**
   * Where to go back to as each function running now ends, innermost
   * last: the caller's place, the results its line had so far, and where
   * among them what this function gives back goes (`into`).
   */
  calls?: {
    fn?: number;
    step: number;
    counts: number[];
    results?: ScriptValueOf<Game>[];
    into?: number;
    /**
     * A rule was started, by `do` or `parent`: what the rule that started
     * it got, to have back when the started one ends.
     */
    rule?: {
      event?: ScriptEvent<Game>;
      brings?: Readonly<Record<string, ScriptValueOf<Game>>>;
      at?: ScriptSender<Game>;
    };
  }[];
  /**
   * What the functions the line being run uses gave back, by their place
   * on the line.
   */
  results?: ScriptValueOf<Game>[];
  /** A logged step that takes time. Only while the script log is on. */
  pending?: ScriptLogPending;
  /**
   * The message a script gave the rule: a broadcast, a `do` or `parent`
   * line, or a spy. Absent: the game started it by itself.
   */
  event?: ScriptEvent<Game>;
  /**
   * The one thing the rule happened at, among those that share the script:
   * `{message target}`. Absent: it happened at none, or a script started it.
   */
  at?: ScriptSender<Game>;
  /** What the game's event brought: `message power-up` ("power-up"). */
  brings?: Readonly<Record<string, ScriptValueOf<Game>>>;
  /** `do @spy` started it: the mark of the spy it runs for. */
  spy?: string;
  /** For a spy: each `test if` it has come to, for the spy's `tests`. */
  tested?: readonly ScriptRecord[];
} & Part<Game, "marks", None>;

/** "{Baker} say hello", waited on until the Baker has done it. */
export type ScriptTelling = {
  /** Who was told (scriptIdKey), and this telling's mark. */
  id: string;
  /** "all @ghosts attack": each one told, all waited on. */
  ids?: string[];
  token: string;
  startTick: number;
  /** They have been seen with it since. */
  seen?: true;
  /** The line as written with "log" in front, for the report when it's done. */
  log?: string;
  /** Who was told as written, "{Baker}", for that report. */
  shown?: string;
};

/**
 * Waiting on a message: until every script that heard it is done with its
 * "when" (or a minute has passed).
 */
export type ScriptBroadcasting = {
  token: string;
  startTick: number;
  log?: string;
};

/**
 * `do @spy`, waited on: until the rule or the function the spy started
 * is over, or has run for longer than the spy's `timeout`.
 */
export type ScriptSpying = {
  /** This spy's own mark: its rule's run has it too (ScriptRun.spy). */
  token: string;
  /** The @variable the spy is in, which is filled in when it's over. */
  variable: string;
  startTick: number;
  /** How long the rule may run: the spy's `timeout`, in ticks. */
  ticks: number;
  /**
   * The spy's `answers` that are left: the next question its run asks takes
   * the first.
   */
  answers?: readonly ScriptListItem[];
  /** The questions its run has asked so far, as words: the spy's `asked`. */
  asked?: readonly string[];
  /**
   * It is over: the tests it came to, why it isn't happy, and for a
   * function, what it gave back.
   */
  over?: {
    tests: readonly ScriptRecord[];
    error?: string;
    gave?: ScriptValue;
  };
  log?: string;
};

/** A step under way until the game says it's over (ScriptLastingStep). */
export type ScriptDoing<Game extends ScriptGame = ScriptGame> = {
  word: string;
  /** Its slots, as they were read when it started. */
  args: ScriptArgsOf<Game>;
};

/** A file being read or written: the rule goes on once the game has done it. */
export type ScriptAsking<Game extends ScriptGame = ScriptGame> = {
  name: string;
  /** This one's own mark, which the game is asked with each time. */
  token: string;
  startTick: number;
} & (
  | {
      does: "read";
      as: ScriptFileAs;
      /** Where among the line's results its value goes. */
      into?: number;
      log?: string;
      /** The game has read it already: its value, for the next tick. */
      done?: true;
      value?: ScriptValueOf<Game>;
    }
  | {
      does: "write";
      /** What to write, until the game has. */
      text: string;
      done?: false;
    }
  | { does: "write"; text?: undefined; done: true }
);

/** What a rule keeps while it isn't its turn: its place, and its waits. */
type ScriptKept<Game extends ScriptGame> = {
  run: ScriptRun<Game>;
  waitUntilTick?: number;
  telling?: ScriptTelling;
  broadcasting?: ScriptBroadcasting;
  spying?: ScriptSpying;
  doing?: ScriptDoing<Game>;
  asking?: ScriptAsking<Game>;
  /** The @values of the functions running now, innermost last. */
  locals?: ScriptFrame<Game>[];
} & Part<Game, "waits", None>;

/** A rule paused while a `when "alarm"` runs; it carries on after. */
export type ScriptPaused<Game extends ScriptGame = ScriptGame> =
  ScriptKept<Game>;

/** One rule running beside the others. */
export type ScriptTrack<Game extends ScriptGame = ScriptGame> =
  ScriptKept<Game> & Part<Game, "track", None>;

/** `{Baker} say hello`: what one script tells another to do. */
export type ScriptTellEffect<Game extends ScriptGame = ScriptGame> = {
  kind: "tell";
  /** Who is told, as written in its braces. */
  id: string;
  /** This telling's own mark, so the teller can tell when it's done. */
  token: string;
  /** Who told it, for the log. */
  from: string;
  /** What it's told to do, as written ("say hello"). */
  said: string;
  /** Its function of this name, if it has one (`values` already read)… */
  name?: string;
  values?: ScriptValueOf<Game>[];
  /** The values' names, when they were given by name: matched on start. */
  names?: string[];
  /** …else this step. */
  command?: { word: string; args: ScriptArgsOf<Game> };
  /** "all {Ghosts} attack": `id` is a family's, and every member is told. */
  all?: true;
} & Partial<Part<Game, "marks", None>>;

/** `broadcast "alarm"`: every script with a `when "alarm"` hears `event`. */
export type ScriptBroadcastEffect<Game extends ScriptGame = ScriptGame> = {
  kind: "broadcast";
  /** Its name as written, for the log. */
  name: string;
  event: ScriptEvent<Game>;
};

/** `{Baker}'s @loaves is 5`: another script's own @variable, set. */
export type ScriptTheirVariableEffect<Game extends ScriptGame = ScriptGame> = {
  kind: "their_variable";
  /** Whose, as written. */
  id: string;
  name: string;
  value: ScriptValueOf<Game>;
  /** Who set it, for the log. */
  from: string;
} & Partial<Part<Game, "marks", None>>;

/** The effects every game has: scripts reaching other scripts. */
export type ScriptCoreEffect<Game extends ScriptGame = ScriptGame> =
  | ScriptTellEffect<Game>
  | ScriptBroadcastEffect<Game>
  | ScriptTheirVariableEffect<Game>;

/** The game's own effects: what its steps do with `turn.effect`. */
export type ScriptGameEffect<Game extends ScriptGame = ScriptGame> = Part<
  Game,
  "effect",
  never
>;

/** Something a script did, for the game to carry out after its turn. */
export type ScriptEffect<Game extends ScriptGame = ScriptGame> =
  ScriptCoreEffect<Game> | ScriptGameEffect<Game>;

/** What a script was told to do, until it has done it. */
export type ScriptTold<Game extends ScriptGame = ScriptGame> = {
  token: string;
  from: string;
  said: string;
  name?: string;
  values?: ScriptValueOf<Game>[];
  names?: string[];
  command?: { word: string; args: ScriptArgsOf<Game> };
  /** It has started: `code` is what it runs. */
  started?: true;
  code?: ScriptInstruction[];
};

/**
 * How a telling is going, for the script that did it: still to do or being
 * done, or `done` (cut short by `cut`, when it was).
 */
export type ScriptToldStatus = { token: string; done?: true; cut?: string };

/** What an owner keeps doing until told otherwise: a word and its slots. */
export type ScriptMode = { word: string; [slot: string]: unknown };

/**
 * Everything a script keeps from one turn to the next: one plain object of
 * plain values, so a game can save it, send it and compare it. The game's
 * own fields sit beside the language's.
 */
export type ScriptState<Game extends ScriptGame = ScriptGame> = {
  /** The script it's running (its `ScriptProgram.key`). */
  program: number;
  /** Missing in older saves. Only an explicit migration may upgrade it. */
  compilerVersion?: number;
  /** Original identity retained by explicit migration for rolls and message senders. */
  programIdentity?: number;
  startTick: number;
  /** The mode it's in, for the game to act on. Absent: none yet. */
  mode?: ScriptMode;
  /** A mode done "for" a while: when it ends, and the mode to go back to. */
  modeFor?: { untilTick: number; then?: ScriptMode };
  /** The rule running, the step it's on, and the repeats it's inside. */
  run?: ScriptRun<Game>;
  waitUntilTick?: number;
  /** Who it told to do something, and is waiting on. */
  telling?: ScriptTelling;
  /** Waiting until a message's listeners are done. */
  broadcasting?: ScriptBroadcasting;
  /** Waiting until the rule a spy started is over. */
  spying?: ScriptSpying;
  /**
   * The game's step it is in the middle of, for the game to carry on with.
   * In a script whose rules go side by side it is on their `tracks`.
   */
  doing?: ScriptDoing<Game>;
  /** The file it is reading or writing. */
  asking?: ScriptAsking<Game>;
  /**
   * The files its settings read (`ScriptProgram.files`), while the game
   * reads them: the script starts when the last is there.
   */
  loading?: {
    token: string;
    /** What each gave, by its place; none for one still to come. */
    values: (ScriptValueOf<Game> | undefined)[];
  };
  /** The @values of the functions running now, innermost last. */
  locals?: ScriptFrame<Game>[];
  /** Its rules paused under a `when "alarm"`, innermost last. */
  paused?: ScriptPaused<Game>[];
  /**
   * The rules running now, oldest first, when they run side by side. `run`
   * and what it waits for are only a track's while it takes its turn.
   */
  tracks?: ScriptTrack<Game>[];
  /** Rules whose check or range was true last turn. */
  within: number[];
  /** Rules that happen once ("after") and have. */
  fired: number[];
  /** "every" rules: [rule, the tick it's next due]. */
  every: [number, number][];
  /** Its own @variables (`my @range is 5`), set each time it starts. */
  mine?: ScriptVariables<Game>;
  /** Its own @variables no other script can reach. */
  secret?: string[];
  /**
   * The @variables that "local" lines in its five rules for testing have
   * made (SCRIPT_TEST_RULES). They are those rules' alone, whichever of
   * them is running, and are kept from one to the next.
   */
  tests?: ScriptVariables<Game>;
  /**
   * Shared @variables it set that aren't in the game's store yet, oldest
   * first (see takeScriptWrites).
   */
  writes?: [string, ScriptValueOf<Game>][];
  /**
   * What it did to the game that the game hasn't carried out yet, oldest
   * first (see takeScriptEffects).
   */
  effects?: ScriptEffect<Game>[];
  /** What another script told it to do: still to start, or being done. */
  told?: ScriptTold<Game>;
  /** The last thing it was told to do, now over: cut short by `cut`, if so. */
  toldLast?: { token: string; cut?: string };
  /** Messages it heard, still to start. */
  heard?: ScriptEvent<Game>[];
  /** It ended the game, with `exit`: no script runs from here on. */
  ended?: ScriptEnding;
} & Part<Game, "state", None> &
  Partial<Part<Game, "waits", None>>;

/** What the game adds to the world a turn sees (ScriptGame.world). */
export type ScriptGameWorld<Game extends ScriptGame = ScriptGame> = Part<
  Game,
  "world",
  None
>;

/** What a script can see this turn. The game adds its own (ScriptGame.world). */
export type ScriptWorld<Game extends ScriptGame = ScriptGame> = {
  /** Which tick it is, from 0, and how many there are in a second. */
  tick: number;
  ticksPerSecond: number;
  /** Whose script it is, for the script log: "{Baker}", "Village". */
  who?: string;
  /**
   * The owner's own ID, so that its chances are its own though another has
   * the same script. Absent for the game's own script.
   */
  id?: string;
  /** The shared @variables now, with the game's seed (newScriptVariables). */
  variables?: Readonly<ScriptVariables<Game>>;
  /**
   * How the telling the one with this ID (scriptIdKey) last had is going
   * (scriptToldStatus); undefined when nobody here has it.
   */
  told?: (id: string, token?: string) => ScriptToldStatus | undefined;
  /** Whether any script still has this message to start or is in its "when". */
  messageGoing?: (token: string) => boolean;
  /**
   * Another's own @variable, `{Baker}'s @loaves` (scriptVariableForOthers),
   * by its ID (scriptIdKey). `marks`: those of the run that asks.
   */
  theirs?: (
    id: string,
    name: string,
    // (A game with one mark takes one: its type is its own.)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ...marks: any[]
  ) => ScriptValueOf<Game> | undefined;
} & ScriptGameWorld<Game>;

export type { ScriptInstruction, ScriptProgram };
