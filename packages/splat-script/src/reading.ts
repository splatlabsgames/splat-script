/**
 * What a script is read against (the game's IDs, the scripts it shares
 * functions with), and where a game's own code joins in as the lines are
 * read: lines only its game has, and rules about its own words.
 */
import type {
  ParsedScript,
  ScriptCommand,
  ScriptLearned,
  ScriptOwnWord,
  ScriptRule,
} from "./ast";
import type { ScriptSources } from "./imports";
import type { SplatScript } from "./language";
import type { ScriptLexed } from "./lexer";
import type { ScriptLine } from "./lines";
import type { LineText, PhraseToken, ScriptCall } from "./phrases";
import type { ScriptProblem, ScriptProblemData, ScriptSaid } from "./problems";
import type { ScriptTree } from "./tree";
import type { ScriptTypeIndex } from "./type-check";
import type { ScriptType } from "./types";
import type { ScriptOwner } from "./words";

/** A @variable of a script's own, as other scripts know it. */
export type ScriptOwnVariable = {
  name: string;
  secret?: true;
  /** The type its line gives it, when the line says it plainly. */
  type?: ScriptType;
};

/** One ID of the game's: what scripts that name it are checked against. */
export type ScriptIdEntry = {
  /** As it is written. */
  id: string;
  /** Where each thing with this ID is, as a message says it. More than one: the ID is shared. */
  where: readonly string[];
  /** A thing made of parts: its parts' names. */
  parts?: readonly string[];
  /** Each part with a script of its own, by scriptIdKey of its name. */
  partCharacters?: Readonly<
    Record<string, { owner: ScriptOwner; words: readonly ScriptLearned[] }>
  >;
  /**
   * Who it is, when it has a script of its own, so a line that tells it
   * what to do can be checked against what it can do. Absent: it can't be
   * told what to do.
   */
  owner?: ScriptOwner;
  /** The functions its script makes. */
  words?: readonly ScriptLearned[];
  /** Its own @variables other scripts can reach. Absent: it has none. */
  variables?: readonly ScriptOwnVariable[];
  /** A family's name: told as one, "all {Ghosts} attack". */
  family?: true;
  /**
   * What it is as a value ("@door is {Gate}"): a character, an object, a
   * list of things. Absent: a thing, or for a family a list of things.
   */
  type?: ScriptType;
  /**
   * It is a place things are in, not a thing at one spot (a level): none
   * of its properties can be read. `where` then says what it is.
   */
  everywhere?: true;
};

/** Every ID in the game, by scriptIdKey. */
export type ScriptIds = ReadonlyMap<string, ScriptIdEntry>;

/**
 * The game's triggers: the names `when "…"` lines hear, and for each name
 * a `trigger "…"` sends, the @values it sends by name (null: some send
 * values in order, so their names aren't known). Keys: scriptTriggerKey.
 */
export type ScriptTriggerIndex = {
  heard: ReadonlySet<string>;
  sent: ReadonlyMap<string, ReadonlySet<string> | null>;
};

/**
 * The other scripts a script shares functions with. A host reads each of
 * them first (a script is read on its own), and hands over what it made.
 */
export type ScriptScopes = {
  /**
   * The functions of a script this one runs after, as one script: they
   * are its own, and a name one of them has is taken.
   */
  own?: readonly ScriptOwnWord[];
  /**
   * The functions of a script every script in the game can call. Its
   * secret ones stay its own.
   */
  shared?: readonly ScriptOwnWord[];
  /**
   * The family the script's owner is in: its functions come before the
   * shared ones, its @variables are the owner's too, and its rules are
   * what "trigger my family" runs.
   */
  family?: {
    name?: string;
    words: readonly ScriptOwnWord[];
    /** Its rules, by scriptRuleKey. */
    rules: ReadonlySet<string>;
    /** Its own @variables, which are the owner's too. */
    variables: readonly ScriptOwnVariable[];
  };
  /** The script is a family's own, with no family above it. */
  isFamily?: boolean;
  /**
   * The script's functions are every script's to call, so a step in one
   * may be any owner's (see Vocabulary.sharedReaders).
   */
  lends?: boolean;
};

/** What a script is read against, when it's known. */
export type ScriptReadContext = {
  /** The game's IDs, so `{Old well}` can be checked. */
  ids?: ScriptIds;
  /** The script's own owner's ID, if it has one. */
  self?: string;
  scopes?: ScriptScopes;
  /**
   * The scripts it can import, by name. Absent: none, so every "import" is
   * an error.
   */
  sources?: ScriptSources;
  /** The libraries read so far, by name. For the language's own files. */
  libraries?: Map<string, ParsedScript>;
  /** Every trigger in the game's scripts, for the tips. */
  triggers?: ScriptTriggerIndex;
  /**
   * Every script's lines that set the game's shared @variables (see
   * scriptVariableSets), for the notes types give: a line that sets
   * another type, a list used without "all". Absent: types aren't checked.
   */
  variableTypes?: ScriptTypeIndex;
  /**
   * The saved text of the script being read, left out of `variableTypes`:
   * what is being read now stands for it.
   */
  editing?: string;
  /**
   * Checks of the caller's own for this reading, after the vocabulary's:
   * against what only it knows (the pictures and sounds a game has).
   */
  review?: readonly ReviewHook[];
};

/** What a hook is told about the script being read, and how it reports. */
export type LineReading = {
  readonly splat: SplatScript;
  readonly owner: ScriptOwner;
  readonly tree: ScriptTree;
  readonly ids: ScriptIds | undefined;
  readonly self: string | undefined;
  /** Reading a function's steps. */
  readonly inFunction: boolean;
  /** Reading a `when "alarm"` rule. */
  readonly inHeard: boolean;
  /** Reading a rule that happens at one thing among the owner's. */
  readonly inTarget: boolean;
  /** The word of the rule being read's "when" line, by id. */
  readonly ruleWord: string | undefined;
  /** A message in the game's words, with its code and facts. */
  say(code: string, data?: ScriptProblemData): ScriptSaid;
  /** A red note on the line: it won't run. */
  error(line: ScriptLine, said: ScriptSaid, suggestion?: string): void;
  /** A yellow note on the line. */
  warn(line: ScriptLine, said: ScriptSaid): void;
  /** Notes a reading made, to keep. */
  keep(problems: readonly ScriptProblem[]): void;
  /** Something worked out once for this script and kept: `make` runs the first time. */
  kept<T>(key: string, make: () => T): T;
};

/** A line that tells something what to do, as a hook reads it. */
export type ScriptTold = {
  line: ScriptLine;
  /** "all" in front: every one of a family. */
  all: boolean;
  /** Who is told: the ID (or a @variable's, see scriptVariableId), and its part if it names one. */
  head: string;
  part: string | undefined;
  /** A @variable says who. */
  held: boolean;
  /** Who is told, as a message shows it. */
  shown: string;
  /** What it is told: the tokens after who (without "and go"), and their words. */
  rest: readonly PhraseToken[];
  text: LineText & { number: number };
};

/** One way a telling read: the step, and the notes reading it made. */
export type ScriptToldRead = {
  call: ScriptCall | null;
  problems: ScriptProblem[];
};

/**
 * Where a game's own code joins in as a script's lines are read. Each is
 * for something its words can't say as data.
 */
export type LineHooks = {
  /**
   * A line the game reads itself, tried before the words: the step it
   * is, null when it is one with a mistake (reported), or undefined when
   * it isn't one.
   */
  read?(line: ScriptLine, reading: LineReading): ScriptCall | null | undefined;
  /**
   * A step once it's read: the step to keep (it may change it), or null
   * after reporting why it can't go here. `where` is "part" for one
   * setting of a line with several.
   */
  step?(
    call: ScriptCall,
    line: ScriptLine,
    reading: LineReading,
    where: "step" | "part",
  ): ScriptCall | null;
  /**
   * A line at the top of the script once it's read: false after reporting
   * why it can't be.
   */
  setup?(call: ScriptCall, line: ScriptLine, reading: LineReading): boolean;
  /** Before a line in a rule is read: false after reporting why it can't go here. */
  fits?(line: ScriptLine, reading: LineReading): boolean;
  /**
   * Whether a line that starts with an ID is a step of the script's own
   * ("{Game} give …"), not a telling.
   */
  ownStep?(line: ScriptLine, reading: LineReading): boolean;
  /** Whether an "and" on a line with several settings is part of a name, not a slip for a comma. */
  andInName?(line: ScriptLine): boolean;
  /**
   * A telling of one of the script's own things: the step, null after
   * reporting why not, or undefined when it's told like anything else.
   */
  tellOwn?(
    told: ScriptTold,
    reading: LineReading,
  ): ScriptCall | null | undefined;
  /**
   * A telling of something not known (in play, or a @variable says who):
   * the step it may be, if any. Absent: it is read as a step anyone has.
   */
  tellUnknown?(told: ScriptTold, reading: LineReading): ScriptCall | undefined;
  /**
   * A telling of one of the game's things, read as a step of its owner's:
   * how it read, or null after reporting why not. Absent: it is read as
   * its owner reads its own lines.
   */
  tellKnown?(
    told: ScriptTold,
    target: ScriptOwner,
    reading: LineReading,
  ): ScriptToldRead | null;
};

/** A script once its lines are read, as a check sees it. */
export type ScriptReview = {
  splat: SplatScript;
  owner: ScriptOwner;
  context: ScriptReadContext;
  lexed: ScriptLexed;
  /** Its lines, as they were read. */
  lines: readonly ScriptLine[];
  /** The lines outside any rule. */
  setup: readonly ScriptCommand[];
  rules: readonly ScriptRule[];
  /** The functions it makes. */
  words: readonly ScriptOwnWord[];
  /**
   * The functions it can call from other scripts: its family's, then those
   * it imports, then the rest.
   */
  outerWords: readonly ScriptOwnWord[];
  /** The rules, and each function as a rule, for a check that walks every step. */
  everyBody: readonly ScriptRule[];
};

/** The language's own checks, in the order they run. */
export type ScriptCheckName =
  | "math"
  | "functions"
  | "variables"
  | "callers"
  | "ids"
  | "properties"
  | "their-variables"
  | "triggers"
  | "lists"
  | "types";

/**
 * A check of the game's own on a script once it's read. It runs just
 * before the language's check it names, or after them all, so notes on
 * one line come in an order that doesn't change.
 */
export type ReviewHook = {
  before?: ScriptCheckName;
  check(script: ScriptReview): ScriptProblem[];
};

export type { ParsedScript };
