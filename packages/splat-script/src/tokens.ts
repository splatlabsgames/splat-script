/**
 * The tokens a Splat Script is split into: words, numbers, words in quotes,
 * @variables, IDs in braces, functions like "cubic-bezier(0.5, 0, 1, 1)",
 * math like "(2 + 2) / 2", and the end of each line. Each one says where it
 * is written, so a problem can point at it.
 */
import type { ScriptMath } from "./math";
import type { ScriptProblemData } from "./problems";

/** Where a token is: its line (from 1) and its character offsets on it. */
type Place = { line: number; start: number; end: number };

export type ScriptToken =
  | (Place & {
      type: "word";
      value: string;
      binding?: true;
      comparison?: "==" | "!=" | "<" | "<=" | ">" | ">=";
    })
  | (Place & {
      type: "number";
      value: number;
      /** Written with "%" stuck to it, "30%". */
      percent: boolean;
    })
  | (Place & {
      type: "text";
      value: string;
      /**
       * The spaces just inside the quotes, which `value` leaves out: only
       * the built-in functions that take their values with commas put them
       * back (`join @parts, ", "`). Absent when there are none.
       */
      spaces?: { before: string; after: string };
      /**
       * Written between `"""` marks, which can go over several lines. The
       * token is where they open: `end` is the end of that line when they
       * close on a later one.
       */
      long?: true;
    })
  /**
   * A variable, "@answer": its name in small letters, without the "@". A
   * path, "@people.@who.met", is one too, with a name of its own kind (see
   * paths.ts).
   */
  | (Place & { type: "variable"; value: string })
  /**
   * A thing's or place's ID, "{Old well}": its name as written, without
   * the braces. Only with a name and a closing brace on the same line; a
   * lone "{" is skipped. A part of a thing, "my {left head}" or
   * "{Big Flower}'s {left head}", is one ID from its first word to its last
   * brace: "boss, left head" and "Big Flower, left head". A "the" before an
   * ID is dropped.
   */
  | (Place & { type: "id"; value: string })
  /**
   * A function, "steps(4, jump-start)": its name, and its arguments (split
   * at the commas), each the numbers and words written in it.
   */
  | (Place & { type: "function"; name: string; args: FunctionArg[][] })
  /**
   * Math, "(2 + 2) / @count": one value, worked out when its line runs
   * (see math.ts). Math that is one number, "(3)", is a number token.
   */
  | (Place & { type: "math"; value: ScriptMath })
  /**
   * A function in brackets, "(double with 2)": its tokens. The parser,
   * which knows the functions, runs it before its line and puts a
   * "result" in its place.
   */
  | (Place & { type: "group"; tokens: ScriptToken[]; condition?: true })
  /**
   * A list written in square brackets, `["Jan", "Feb"]`, or a record written
   * in two braces, `{{ name: "Alice", age: 23 }}`: one token from its opening
   * bracket, with the tokens of each value in it. It can go over several
   * lines: `end` is then the end of the line it opens on. The parser makes
   * it a "result".
   */
  | (Place & {
      type: "written";
      kind: "list" | "record";
      parts: ScriptWrittenPart[];
      /** Stuck to what is before it, as in "@list[2]". */
      stuck?: true;
    })
  /** What the line's `value`th function gave back (made by the parser). */
  | (Place & { type: "result"; value: number })
  /**
   * A line that couldn't be read (a quote left open). The lexer has
   * already said why; the parser skips the line.
   */
  | (Place & { type: "broken" })
  | (Place & { type: "newline" })
  | (Place & { type: "end-of-script" });

/** One value of a written list, or one name of a written record with its value. */
export type ScriptWrittenPart = {
  /** A record's name for it, as written. */
  name?: string;
  /** In a record, with no name and colon in front of it. */
  unnamed?: true;
  /** The value's tokens: one value, when it reads. */
  tokens: ScriptToken[];
  /** Where it is written, name and all. */
  line: number;
  start: number;
  end: number;
};

/**
 * A math sign, a bracket or a comma, as the lexer first reads it.
 * foldScriptMath makes each sum one "math" token and drops the rest, so no
 * symbol is left in a script's tokens.
 */
export type ScriptSymbolToken = Place & {
  type: "symbol";
  value: "+" | "-" | "*" | "/" | "(" | ")" | ",";
};

/** A line's tokens before its math is read. */
export type ScriptRawToken = ScriptToken | ScriptSymbolToken;

/** One number or word written inside a function's brackets. */
export type FunctionArg =
  | { type: "number"; value: number; percent: boolean }
  | { type: "word"; value: string };

/** Something wrong found while splitting a script into tokens. */
export type ScriptLexProblem = {
  line: number;
  start: number;
  end: number;
  /** Which problem it is: never changes, whatever words say it (see messages.ts). */
  code?: string;
  /** What the message was filled in with. */
  data?: ScriptProblemData;
  message: string;
  suggestion?: string;
};

/** An operator the strict grammar accepts as one contiguous token. */
export type StrictScriptOperator =
  "+" | "-" | "*" | "/" | "=" | "==" | "!=" | "<" | "<=" | ">" | ">=";

/** The lexical tokens used by the new, symbol-based grammar. */
export type StrictScriptToken =
  | (Place & { type: "word"; value: string })
  | (Place & {
      type: "number";
      value: number;
      /** Written with a percent sign, for example `30%`. */
      percent: boolean;
    })
  | (Place & { type: "text"; value: string })
  | (Place & { type: "variable"; value: string })
  | (Place & { type: "id"; value: string })
  | (Place & { type: "operator"; value: StrictScriptOperator })
  | (Place & { type: "punctuation"; value: "(" | ")" | "," })
  | (Place & { type: "unknown"; value: string })
  | (Place & { type: "broken" })
  | (Place & { type: "newline" })
  | (Place & { type: "end-of-script" });

/** A problem found by strict tokenization without a game-specific vocabulary. */
export type StrictScriptLexProblem = {
  line: number;
  start: number;
  end: number;
  code:
    | "strict.malformed-operator"
    | "strict.open-quote"
    | "strict.open-long-quote"
    | "strict.open-written"
    | "strict.written-one-line"
    | "strict.bare-at"
    | "strict.path-needs-name"
    | "strict.unexpected-character";
  message: string;
};
