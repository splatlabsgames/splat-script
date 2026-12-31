// Copied from the splat command by `pnpm words`. Don't change it here.
/**
 * What the Go program and this one say to each other. Each call is one
 * message in and one out, as JSON. This side never calls the other: what it
 * needs, it asks for in its answer. internal/engine/messages.go has the
 * same types.
 */

/** One script, by the name `import` would use: "treasure", "lib/treasure". */
export type ScriptFile = { name: string; source: string };

/** A game's folder: names go from there, with "/" between folders. */
export type Folder = {
  scripts: readonly ScriptFile[];
  /** Every folder in it, as a level may have no scripts. */
  folders: readonly string[];
};

export type StartRequest = {
  /**
   * "test" is `splat test`: it gets a script or a game ready as "start"
   * does, but nothing in it starts by itself. Each "go-on" after it runs
   * tests. An answer has `tested` as each script's test is over, and the
   * last of them has `over`.
   */
  do: "check" | "start" | "test";
  /** The script to run by itself. Its name is its file's, for the problems. */
  script?: ScriptFile;
  /** Or the game to play. It needs no `libraries`: they are in it. */
  folder?: Folder;
  /** The libraries found so far (Need), or null for one that isn't there. */
  libraries: Readonly<Record<string, string | null>>;
  /** The features to turn off. */
  disable: readonly string[];
  /** Picks the script's chances: the same number, the same game. */
  seed: number;
  /** Ticks in a second. */
  ticksPerSecond: number;
  /** In a game, show what scripts log, and the remarks about their steps. */
  debug?: boolean;
  /** The level to begin at, by its ID, whatever the game's script plays. */
  level?: string;
  /** Go on with this game (Kept), if it still can be. */
  kept?: string;
  /**
   * For "test" of a game: the scripts of it to test, by name. Absent: every
   * one that has a test.
   */
  only?: readonly string[];
  /**
   * For "test" of one script: only its test that begins on this line, the
   * one with that `when testing`. Absent: all of them.
   */
  line?: number;
};

export type GoOnRequest = {
  do: "go-on";
  /** How many ticks have come since the last call. */
  ticks: number;
  /** The time on the player's clock, as if it were UTC, in milliseconds. */
  now: number;
  /** What came of the files asked for in the last answer. */
  files: readonly FileAnswer[];
  /** Where the game's window is now, when that has changed: all that is known. */
  window?: Place;
  /** The game's window is on the screen now. Said once, as it opens. */
  opened?: true;
  /**
   * The game's window is closed: by the player, or as the game is stopped
   * or over. From the first request that says so, each one says so, and
   * only the window's rule for it is waited for: the answer has `closed`
   * once that is done. No `answer` comes any more.
   */
  closing?: true;
  /** What the player typed, when the last answer had an `ask`. */
  answer?: string;
  /**
   * Where the terminal's cursor is, when it was looked at since the last
   * call. Never sent when what is shown doesn't go to a terminal.
   */
  cursor?: Cursor;
};

/**
 * The cursor's column and row, from 1 at the top left, and how many of each
 * the terminal has.
 */
export type Cursor = {
  column: number;
  row: number;
  columns: number;
  rows: number;
};

/** Asks for all of the game as it is now, to go on with another day. */
export type KeepRequest = { do: "keep" };

/** A file the script waits for: to read, or to write `text` to. */
export type FileAsk = { token: string; name: string; text?: string };
/**
 * What came of one. Its text is null when there is no such file, and when
 * it was written. `problem`: why it couldn't be done.
 */
export type FileAnswer = {
  token: string;
  text: string | null;
  problem?: string;
};

/**
 * Asks for a script's file laid out the standard way. It is read as nobody's,
 * and needs none of the other scripts: only its lines move.
 */
export type FormatRequest = { do: "format"; source: string };

/** Asks for the words this command adds to the language, as data. */
export type WordsRequest = { do: "words" };

export type Request =
  StartRequest | GoOnRequest | KeepRequest | FormatRequest | WordsRequest;

export type Problem = {
  /** The script it is in, as in ScriptFile. "" for one that is in none. */
  script: string;
  /** Then: the file or folder that is wrong, or "" for the game's own. */
  path?: string;
  line: number;
  /** Where on the line, counting letters from 0. */
  start: number;
  end: number;
  severity: "error" | "warning" | "tip";
  /** What kind of problem it is, like "lex.open-quote". */
  code?: string;
  message: string;
  suggestion?: string;
  /**
   * A file the script reads: this is only a problem when there is none by
   * that name.
   */
  file?: string;
};

/**
 * One line to show. What a script says or logs is "out", and what it cries
 * is "cry", which goes to stderr. What the player of scripts remarks about a
 * step ("item 9 isn't there") is a "note". "clear" takes away all that was
 * shown. "cursor" shows nothing: it moves the cursor to `column` or `row`.
 */
export type Line = {
  kind: "out" | "cry" | "note" | "clear" | "cursor";
  text: string;
  /** The same text, in parts, when any of it has a color. */
  parts?: Part[];
  /** For "cursor": the column to go to, from 1. */
  column?: number;
  /** For "cursor": the row to go to, from 1. */
  row?: number;
};
export type Part = {
  text: string;
  /** "red", "rainbow": one of the names in internal/screen/colors.go. */
  color?: string;
};

/**
 * The graphics mode of a game with a window: how its screen is laid out, for
 * the whole game. It is what the top of window.splatscript says.
 */
export type Mode = {
  /** The screen is a grid of cells, this many across and down. */
  columns: number;
  rows: number;
  /** How big one cell is, in dots, before the window is made to fit. */
  tile: number;
  /** Where the viewer is. */
  perspective: "top-down" | "side";
  /** How big the window opens, in dots: as its grid is, if that fits a screen. */
  width: number;
  height: number;
};

/**
 * Where a window is on the screen and how big, in dots, and whether it is put
 * away or as big as the screen. Each part is there only when it is known, or
 * is asked for.
 */
export type Place = {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  state?: "normal" | "minimized" | "maximized";
};

/** What the window shows now. */
export type Frame = {
  /**
   * The color behind everything, as CSS writes it: "lightblue", "#ff0000".
   * "" until a script sets one.
   */
  background: string;
  /** What the window is called. "": the name of the game's folder. */
  title: string;
  /** The PNG file in the game's folder that is its icon. "": it has none. */
  icon: string;
};

/** Libraries to find first. Then the same request is sent again with them. */
export type Need = { is: "need"; libraries: string[] };
export type Checked = { is: "checked"; problems: Problem[] };
/** The script can't run, for these. */
export type Refused = {
  is: "refused";
  problems: Problem[];
  /**
   * After "test": none of what was to be tested has a test, as far as it
   * can be read. So nothing is missed by not running it.
   */
  untested?: true;
};
export type Going = {
  is: "going";
  lines: Line[];
  /** Ticks it got through: fewer than asked when they took too long. */
  ticks: number;
  /**
   * Files to find or keep, also when it is over. It stops at the tick that
   * asks for one, so what a script does doesn't depend on how fast they come.
   */
  files?: FileAsk[];
  /**
   * It waits for the player, who sees this before what they type. No time
   * passes until the answer comes with the next request.
   */
  ask?: { prompt: string };
  /** The player asked to stop. */
  stop?: true;
  over?: Over;
  /** In the answer to "start": the game has a window, laid out like this. */
  window?: Mode;
  /** What the window shows from now on, when that has changed. */
  frame?: Frame;
  /** Where scripts have put the window since the last answer, and how. */
  place?: Place;
  /**
   * In an answer to `closing`: the window's rule for being closed is over,
   * or has had all the time it gets, or there is none.
   */
  closed?: true;
  /**
   * The scripts read or move the cursor, so the next request should say
   * where it is whenever it may have moved.
   */
  cursor?: true;
  /**
   * After "test": how the tests of one script went, as they are over. A game
   * has one for each script that is tested. When none of them has a test,
   * it has one with no tests in it. What the script wrote to files is gone
   * from here on.
   */
  tested?: Tested;
  /**
   * After "test": the script's tests go on in a new game, as one of them
   * left the last game so that it couldn't be gone on with. What the script
   * wrote to files is gone from here on.
   */
  again?: true;
};

/** One `test if` line, and how it went. */
export type Check = {
  /** Its name, or else its check as it is written. */
  text: string;
  /** The line it is on. 0 for one in a library. */
  line: number;
  /** The script it is in, when that isn't the one tested (ScriptFile). */
  script?: string;
  /** "unchecked": it is in the test's own rule, and was never come to. */
  is: "passed" | "failed" | "unchecked";
};

/**
 * One test, and all that it checked: a script's rules for `when testing`
 * with one name, or those with none, with its `before test` and its
 * `after test`, which are part of it.
 */
export type Test = {
  /** The script it is in, as in ScriptFile. */
  script: string;
  /** What it is called: its own name, or else its script's. */
  name: string;
  /** The line its rule begins on, the first of them when it has several. */
  line: number;
  /** The script that rule is in, when it is the family's (ScriptFile). */
  from?: string;
  /**
   * It is no test, but the script's `before testing` or its `after testing`,
   * whose words are its `name`. One of them is only listed when it failed,
   * and isn't counted as a test.
   */
  around?: true;
  /** Every check ran and was true, and nothing else went wrong. */
  passed: boolean;
  /**
   * Its own `test if` lines, those of its `before test` and `after test`,
   * and those of other rules that it made run.
   */
  checks: Check[];
  /** What went wrong that no check says, like a question nobody answers. */
  why?: string;
};

/** How a script's tests went. */
export type Tested = {
  /**
   * In the order they started. None when the script has no `when testing`.
   * `before testing` is before them and `after testing` after them, each
   * only when it failed.
   */
  tests: Test[];
  /** `test if` lines under other rules that no test made run. */
  skipped: (Pick<Check, "text" | "line"> & { script: string })[];
};

/** The script is over, by `exit` or with nothing left to do. */
export type Over = {
  code: number;
  words?: string;
  /** The game was won, lost or played out: there is nothing to go on with. */
  ended?: true;
};
/** A game to go on with: text for `kept`. */
export type Kept = { is: "kept"; text: string };
/** The scripts aren't those the kept game was played with. */
export type Changed = { is: "changed" };
/** A script's file as it should be written. */
export type Formatted = { is: "formatted"; source: string };
/**
 * The words this command adds to the language: a vocabulary as JSON, for a
 * tool that reads scripts, like an editor. Its hooks are code, and so are
 * not in it.
 */
export type WordList = { is: "words"; vocabulary: string };
/** Something went wrong in here, not in the script. */
export type Failed = { is: "failed"; why: string };

export type Response =
  | Need
  | Checked
  | Refused
  | Going
  | Kept
  | Changed
  | Formatted
  | WordList
  | Failed;
