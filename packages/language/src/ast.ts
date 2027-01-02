/**
 * A script as it is read: its rules, the steps under each, and the
 * functions it makes. A step's word is one of the vocabulary's, by id;
 * what it was filled in with is its `args`.
 */
import type { ScriptCondition } from "./conditions";
import type {
  ScriptArgs,
  ScriptCall,
  ScriptNumberRef,
  ScriptValueArg,
} from "./phrases";
import type { ScriptProblem } from "./problems";

/**
 * Where one part of a line is: a "my" line's setting between commas ("my
 * opacity is 20, hue is 50"), on the line it's written on.
 */
export type ScriptLinePart = { line: number; start: number; end: number };

/** A mode or a step, on its own line. */
export type ScriptCommand = {
  type: "command";
  word: string;
  args: ScriptArgs;
  line: number;
  /** "log" in front: the line as written, for the script log. */
  log?: string;
  /**
   * One setting of a "my" line with several: where it's written. A red
   * note on it leaves out only this setting (see read/red-lines.ts).
   */
  part?: ScriptLinePart;
};

/** "repeat N times … end", or "repeat @count times": read when it starts. */
/**
 * How many times a repeat goes round: a number, or one read when it starts
 * from a @variable, some math or a function's answer.
 */
export type ScriptRepeatTimes = number | ScriptNumberRef | { result: number };

export type ScriptRepeat = {
  type: "repeat";
  times: ScriptRepeatTimes;
  /**
   * "repeat until @count is over 3": checked before every round, and the
   * repeat ends once it's true (`times` is then forever). The functions
   * its check uses run before each check.
   */
  until?: { condition: ScriptCondition; calls: ScriptOwnCall[] };
  /**
   * "repeat for @count from 1 to 5 by 2": `@count` is the repeat's own,
   * 1 then 3 then 5, and gone after its "end". The ends and the step are
   * read when it starts, and the rounds worked out from them (`times` is
   * then unused).
   */
  counter?: ScriptCounter;
  /**
   * "repeat all {Ghosts}": once for each member of the family (or of a
   * group every game of the vocabulary has) as the loop starts; the
   * vocabulary's "each" entity (`{this one}`) is the member the round is
   * on. `times` is then unused.
   *
   * "repeat for @month in @months", "repeat for @number, @month in
   * @months": the same, through a list or a family, with the value the
   * round is on in `name` and its place (from 1) in `index`, both the
   * repeat's own.
   */
  each?: { id: string; name?: string; index?: string };
  body: ScriptStatement[];
  line: number;
  log?: string;
};

/** What a "repeat for" counts with: its @variable's name, and how. */
export type ScriptCounter = {
  name: string;
  from: ScriptValueArg;
  to: ScriptValueArg;
  /** How much it counts by: 1 when absent. Down or up, the ends say. */
  by?: ScriptValueArg;
};

/** "stop repeating": leaves the innermost "repeat" early. */
export type ScriptBreak = { type: "break"; line: number };

/** "if … else if … else … end": the first branch whose check is true runs. */
export type ScriptIf = {
  type: "if";
  branches: {
    condition: ScriptCondition;
    body: ScriptStatement[];
    line: number;
    /** "log if …" / "log else if …": its check, as written, for the log. */
    log?: string;
  }[];
  /** The "else" steps, if it has an "else". */
  otherwise?: ScriptStatement[];
  line: number;
};

/**
 * A call to one of your own words ("greet with 4, "hi""): its
 * name, and the values for its @values, in order.
 */
export type ScriptOwnCall = {
  type: "call";
  name: string;
  values: ScriptValueArg[];
  line: number;
  /** "log" in front: the call, as written, for the log. */
  log?: string;
  /**
   * Run for what it gives back, before the line that uses it: its place
   * among that line's functions, which the line's values name as
   * `{ result }`.
   */
  result?: number;
  /**
   * Run for the check of the "if" (or "else if") right after it: only
   * once the check gets to the part that uses it, so `if @ready and
   * (prepare) is yes` doesn't run `prepare` when @ready isn't yes (the
   * compiler places it; see compile.ts).
   */
  check?: true;
  /**
   * `parent cheer`: the family's function of this name, even when the
   * script has one of its own.
   */
  family?: true;
};

/** "give back @a + @b": ends its function, and hands the value back. */
export type ScriptReturn = {
  type: "return";
  value: ScriptValueArg;
  line: number;
  /** "log" in front: the line, as written, for the log. */
  log?: string;
};

/**
 * A line that tells another character what to do, "{Baker} wave": the
 * character's ID, then one of its functions (with its values) or one of
 * the vocabulary's steps. The character does it
 * as if the line were in its own script. A line read without knowing the
 * game's characters (in play) may keep both readings: the character runs
 * its function of that name if it has one, else the step.
 */
export type ScriptTell = {
  type: "tell";
  /** The character told, as written in its braces. */
  id: string;
  /** What it's told to do, as written ("say hello"), for the log. */
  said: string;
  /** A function to run, by name, and the values for its @values. */
  name?: string;
  values?: ScriptValueArg[];
  /**
   * The values' names when they were written by name ("with @count is 5,
   * @word is "hi""), in the order of `values`; the character matches them
   * to its function's @values when it starts (the game's IDs weren't known).
   */
  names?: string[];
  /** A built-in step or keep-doing word to do. */
  command?: { word: string; args: ScriptArgs };
  /** "and go" on the end: this script doesn't wait for it to be done. */
  go?: true;
  /**
   * "all {Ghosts} attack": `id` is a family's name, and every member is
   * told; this script waits for them all.
   */
  all?: true;
  line: number;
  /** "log" in front: the line, as written, for the log. */
  log?: string;
};

export type ScriptStatement =
  | ScriptCommand
  | ScriptRepeat
  | ScriptIf
  | ScriptBreak
  | ScriptOwnCall
  | ScriptTell
  | ScriptBroadcast
  | ScriptStopMessage
  | ScriptFamilyRule
  | ScriptOwnRule
  | ScriptReturn;

/** A rule named by its first line, and what a line that starts it gives it. */
export type ScriptRuleStart = {
  /** The rule, as scriptRuleKey gives it. */
  key: string;
  /** Its first line as written, "when I start". */
  written: string;
  /** The values after "with": the message the rule gets. */
  values?: ScriptValueArg[];
  /** The values' names, when given by name, in the order of `values`. */
  names?: string[];
};

/**
 * `parent`: in a rule that takes the place of the family's rule for the
 * same event, the family's steps run here, like `super()` in a class.
 * `parent when I start` names another of the family's rules, which runs as
 * a function does. With no such family rule it does nothing.
 */
export type ScriptFamilyRule = {
  type: "familyRule";
  line: number;
  /** The rule named. Absent: the rule the line is in. */
  rule?: ScriptRuleStart;
  /** "log" in front: the line, as written, for the log. */
  log?: string;
};

/**
 * `do when I start`: the script's own rule with that first line (or else
 * its family's) runs now, as a function does. The line is the rule's name:
 * nothing in it is worked out.
 */
export type ScriptOwnRule = ScriptRuleStart & {
  type: "ownRule";
  line: number;
  /** "log" in front: the line, as written, for the log. */
  log?: string;
};

/**
 * `broadcast "alarm" with @count is 5 and go`: sets off every `when "alarm"`
 * in the game.
 */
export type ScriptBroadcast = {
  type: "broadcast";
  /** Its name as written between the quotes. */
  name: string;
  values: ScriptValueArg[];
  /** The values' names, when given by name, in the order of `values`. */
  names?: string[];
  /** "and go": this script doesn't wait for the listeners. */
  go?: true;
  /**
   * `do @spy`, in a rule for testing: the @variable that holds the spy
   * whose rule or function it starts. It has no name, and its values are
   * for what it starts.
   */
  spy?: string;
  line: number;
  /** "log" in front: the line, as written, for the log. */
  log?: string;
};

/** "stop the message": the listeners after this one don't hear it. */
export type ScriptStopMessage = { type: "stopMessage"; line: number };

/** A function: `learn to <name> with @a, @b` … `end` ("to" may be left out). */
export type ScriptOwnWord = {
  /** Its words as a call writes them, in small letters ("greet hero"). */
  name: string;
  /** Its @values' names, without the "@", in order. */
  params: string[];
  /** The @variables its "local" lines make, which are its own too. */
  locals?: string[];
  body: ScriptStatement[];
  line: number;
  /** Its name as the "learn" line writes it ("greet"). */
  written: string;
  /** It has a "give back": it can be used for its value. */
  gives?: true;
  /** "secret learn to …": only the script it's written in can use it. */
  secret?: true;
};

/** A function as another script knows it: its name and its @values. */
export type ScriptLearned = {
  name: string;
  params: readonly string[];
  secret?: boolean;
};

/** The most your own words can call each other, one inside another. */
export const SCRIPT_WORD_DEPTH = 16;

export type ScriptRule = {
  event: ScriptCall;
  /**
   * The @variables its "local" lines make, which are its own. Those of one
   * of the five rules for testing are all five's (SCRIPT_TEST_RULES).
   */
  locals?: string[];
  body: ScriptStatement[];
  /** Its "when" line as written ("when I start"), for the log. */
  written: string;
  /** "log" in front: each time it starts goes in the script log. */
  log?: true;
};

/** A script, read. */
export type ParsedScript = {
  /** The lines outside any rule, run first when the script starts. */
  setup: ScriptCommand[];
  rules: ScriptRule[];
  problems: ScriptProblem[];
  /** The functions it makes (`learn …`). */
  words: ScriptOwnWord[];
  /**
   * The functions it has from the scripts it shares with (see
   * ScriptScopes), secret ones too.
   */
  sharedWords: ScriptOwnWord[];
  /** The libraries it imports, in order. Absent: none. */
  imports?: readonly ScriptLibrary[];
};

/** A script another one imports: the functions it makes, and may use. */
export type ScriptLibrary = {
  /** Its name, as an "import" line writes it. */
  name: string;
  /** Its functions, secret ones too. */
  words: readonly ScriptOwnWord[];
  /** What it imports itself, for its own functions only. */
  imports: readonly ScriptLibrary[];
};
