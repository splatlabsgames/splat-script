/**
 * Values as JSON, and back. The language reads JSON itself, so that a file
 * gives the same values and the same messages in every game: a record keeps
 * its names in the order the file has them, and what is wrong is said with
 * its line.
 */
import { SCRIPT_RECORD_DEPTH, SCRIPT_RECORD_MOST } from "./records";
import {
  isScriptList,
  isScriptPointer,
  isScriptRecord,
  SCRIPT_LIST_MOST,
  type ScriptRecordValue,
  type ScriptValue,
  scriptValueSize,
} from "./values";
import { SCRIPT_VALUE_MAX_LETTERS } from "./words";

/** What was read, or the line that can't be, counting from 1, and why. */
export type ScriptJsonRead =
  { value: ScriptRecordValue } | { line?: number; why: string };

/** What a value can be at most, for the game it is read in. */
export type ScriptJsonLimits = {
  /** Letters in the whole value, as JSON. */
  size: number;
  /** The smallest and biggest number. */
  number: { min: number; max: number };
};

/** Something in the text that can't be read, or is past a limit. */
class Unread extends Error {}

const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const PLAIN = /[^"\\\u0000-\u001f]*/y;
const SPACE = /[ \t\r\n]*/y;
const ESCAPES: Readonly<Record<string, string>> = {
  '"': '"',
  "\\": "\\",
  "/": "/",
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
};
const WORDS: readonly (readonly [string, boolean | null])[] = [
  ["true", true],
  ["false", false],
  ["null", null],
];

class JsonReader {
  private at = 0;

  constructor(
    private readonly text: string,
    private readonly number: ScriptJsonLimits["number"],
  ) {}

  /** The line it has come to. */
  get line(): number {
    return this.text.slice(0, this.at).split(/\r\n|\r|\n/).length;
  }

  whole(): ScriptRecordValue {
    const value = this.value(0);
    if (this.at < this.text.length)
      throw new Unread("there is more after the end of the value");
    return value;
  }

  private match(pattern: RegExp): string {
    pattern.lastIndex = this.at;
    const found = pattern.exec(this.text)?.[0] ?? "";
    this.at += found.length;
    return found;
  }

  /** Takes this letter, if it is next, and the space after it. */
  private takes(letter: string): boolean {
    if (this.text[this.at] !== letter) return false;
    this.at += 1;
    this.match(SPACE);
    return true;
  }

  private value(depth: number): ScriptRecordValue {
    this.match(SPACE);
    const read = this.bare(depth);
    this.match(SPACE);
    return read;
  }

  private bare(depth: number): ScriptRecordValue {
    const next = this.text[this.at];
    if (next === undefined) throw new Unread("it ends before it is finished");
    if (next === '"') return this.words();
    if (next === "{" || next === "[") {
      if (depth >= SCRIPT_RECORD_DEPTH)
        throw new Unread(
          `records and lists can be ${SCRIPT_RECORD_DEPTH} deep inside each other`,
        );
      return next === "{" ? this.record(depth + 1) : this.list(depth + 1);
    }
    for (const [word, value] of WORDS)
      if (this.text.startsWith(word, this.at)) {
        this.at += word.length;
        return value;
      }
    const written = this.match(NUMBER);
    if (!written) throw new Unread("there should be a value here");
    const number = Number(written);
    const { min, max } = this.number;
    if (number < min || number > max)
      throw new Unread(`${written} is past what a number can be`);
    // As variables keep it. (And never -0.)
    return Math.round(number * 1e6) / 1e6 + 0;
  }

  private words(): string {
    const from = this.at;
    this.at += 1;
    let words = "";
    for (;;) {
      words += this.match(PLAIN);
      const next = this.text[this.at];
      if (next === '"') break;
      if (next !== "\\") {
        // The quote that was never closed is what to look at.
        this.at = from;
        throw new Unread("these words have no closing quote on their line");
      }
      const escape = this.text[this.at + 1] ?? "";
      const code = /^u[0-9a-fA-F]{4}/.exec(
        this.text.slice(this.at + 1, this.at + 6),
      )?.[0];
      if (code) words += String.fromCharCode(parseInt(code.slice(1), 16));
      else if (Object.hasOwn(ESCAPES, escape)) words += ESCAPES[escape];
      else throw new Unread(`"\\${escape}" means nothing in JSON`);
      this.at += code ? 6 : 2;
    }
    this.at += 1;
    if (words.length > SCRIPT_VALUE_MAX_LETTERS)
      throw new Unread(
        `these words have ${words.length} letters, and words can have ${SCRIPT_VALUE_MAX_LETTERS}`,
      );
    return words;
  }

  private list(depth: number): ScriptRecordValue {
    this.takes("[");
    const list: ScriptRecordValue[] = [];
    if (this.takes("]")) return list;
    for (;;) {
      if (list.length >= SCRIPT_LIST_MOST)
        throw new Unread(`a list holds ${SCRIPT_LIST_MOST} values`);
      list.push(this.value(depth));
      if (this.text[this.at] === "]") break;
      if (!this.takes(","))
        throw new Unread('there should be a "," or a "]" here');
    }
    this.at += 1;
    return list;
  }

  private record(depth: number): ScriptRecordValue {
    this.takes("{");
    const names = new Map<string, ScriptRecordValue>();
    if (this.takes("}")) return { record: [] };
    for (;;) {
      if (this.text[this.at] !== '"')
        throw new Unread("there should be a name in quotes here");
      if (names.size >= SCRIPT_RECORD_MOST)
        throw new Unread(`a record holds ${SCRIPT_RECORD_MOST} names`);
      const name = this.words();
      if (names.has(name)) throw new Unread(`"${name}" is there twice`);
      this.match(SPACE);
      if (!this.takes(":"))
        throw new Unread(`there should be a ":" after "${name}"`);
      names.set(name, this.value(depth));
      if (this.text[this.at] === "}") break;
      if (!this.takes(","))
        throw new Unread('there should be a "," or a "}" here');
    }
    this.at += 1;
    return { record: [...names] };
  }
}

/** JSON as a script's value: all of it, or why not. It is never cut to fit. */
export function readScriptJson(
  text: string,
  { size, number }: ScriptJsonLimits,
): ScriptJsonRead {
  const reader = new JsonReader(text.replace(/^\uFEFF/, ""), number);
  try {
    const value = reader.whole();
    const letters = scriptValueSize(value);
    return letters <= size
      ? { value }
      : {
          why: `it is too big: ${letters} letters, and a variable holds ${size}`,
        };
  } catch (unread) {
    if (!(unread instanceof Unread)) throw unread;
    return { line: reader.line, why: unread.message };
  }
}

/**
 * A value as the text of a JSON file, laid out for people to read. A thing
 * is written as its name.
 */
export function writeScriptJson(value: ScriptValue): string {
  const inside = (one: ScriptValue, indent: string): string => {
    const deeper = `${indent}  `;
    const block = (open: string, close: string, parts: readonly string[]) =>
      parts.length
        ? `${open}\n${deeper}${parts.join(`,\n${deeper}`)}\n${indent}${close}`
        : open + close;
    if (isScriptRecord(one))
      return block(
        "{",
        "}",
        one.record.map(
          ([name, held]) => `${JSON.stringify(name)}: ${inside(held, deeper)}`,
        ),
      );
    if (isScriptList(one))
      return block(
        "[",
        "]",
        one.map((held) => inside(held, deeper)),
      );
    return JSON.stringify(isScriptPointer(one) ? one.name : one);
  };
  return `${inside(value, "")}\n`;
}
