/**
 * What Splat Script says when it can't read something. Every message has
 * a code that never changes, and the facts it was filled in with, so a
 * host can say it in its own words or its own language, and a tool can
 * tell one problem from another without reading the words.
 */

/** What a message is filled in with: "${max}" in its words is `max` here. */
export type ScriptProblemData = Readonly<Record<string, string | number>>;

/**
 * Messages by code. "${name}" in the words is filled in from the problem's
 * data, so a message is plain text a host can keep in a file.
 */
export type ScriptMessages = Readonly<Record<string, string>>;

/** A message's words with its facts filled in. A name with no fact stays as written. */
export function fillScriptMessage(
  words: string,
  data: ScriptProblemData = {},
): string {
  return words.replace(/\$\{([a-z][a-z0-9_]*)\}/gi, (written, name: string) =>
    Object.hasOwn(data, name) ? String(data[name]) : written,
  );
}

/**
 * Whether a code is a host's own: "splat-labs/boss-part". The language's
 * codes have no "/", so the two can never be mistaken for each other.
 */
export function isHostMessageCode(code: string): boolean {
  return code.includes("/");
}

/** Something wrong with a script, or worth pointing out, and where. */
export type ScriptProblem = {
  /** The line, counting from 1. */
  line: number;
  /** Where on the line to underline: character offsets, end exclusive. */
  start: number;
  end: number;
  /**
   * An error leaves the line out; a warning only says what was changed; a
   * tip changes nothing, and only points out something that may confuse.
   */
  severity: "error" | "warning" | "tip";
  /** Which problem it is: a code that never changes, whatever the words say. */
  code?: string;
  /** The facts the message was filled in with. */
  data?: ScriptProblemData;
  message: string;
  /** What the line could say instead, for a one-click fix. */
  suggestion?: string;
  /**
   * An error that stops the whole game: none of its scripts may run, as
   * they may need what is missing (an import that can't be loaded, a part of
   * the language the game has turned off).
   */
  stops?: "game";
};

/**
 * A message as it was said: its words, with the code and the facts they
 * were made from, so whoever reports it can keep all three.
 */
export type ScriptSaid = {
  code: string;
  data?: ScriptProblemData;
  message: string;
};

/** A message said in a game's words (`splat` is its Splat Script). */
export function scriptSaid(
  splat: { message(code: string, data?: ScriptProblemData): string },
  code: string,
  data?: ScriptProblemData,
): ScriptSaid {
  return {
    code,
    ...(data === undefined ? {} : { data }),
    message: splat.message(code, data),
  };
}

/**
 * The codes of the notes that say a line wasn't understood at all, or
 * names something nobody knows. A note with any other code says what is
 * wrong in a line that was understood, which is the better thing to show.
 */
const LOST_CODES: ReadonlySet<string> = new Set([
  "phrase.unknown-word",
  "phrase.unknown-word-meant",
  "phrase.not-understood",
  "phrase.not-understood-meant",
  "timing.unknown",
  "check.not-understood",
  "call.unknown-function",
  "then.unknown-filter",
]);

/** Whether a note only says its line wasn't understood (see LOST_CODES). */
export function isScriptLostProblem(problem: ScriptProblem): boolean {
  return problem.code !== undefined && LOST_CODES.has(problem.code);
}
