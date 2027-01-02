/**
 * A value as `dump` shows it: written the way a script writes it, so what a
 * @variable holds can be read at a glance and put back in a script. Words
 * are in their quotes, a record in its two curly brackets, a list in its
 * square brackets, and a long one has a value to a line, as Format lays
 * one out.
 */
import { SCRIPT_WRAP_LETTERS } from "./format";
import {
  SCRIPT_PLAIN_AT,
  SCRIPT_PLAIN_BRACKET,
  SCRIPT_PLAIN_WORD,
} from "./lexer";
import { isScriptPointer, isScriptRecord, type ScriptValue } from "./values";

const indent = (level: number) => "  ".repeat(level);

/** A record's name that needs no quotes: one plain word. */
const PLAIN_NAME = /^[a-z0-9_]+$/i;

/**
 * Words in their quotes, with a backslash wherever a script needs one to
 * say the same. Words with a line break go between `"""` marks, their lines
 * one level further in than the line the marks open on.
 */
function dumpedWords(words: string, level: number): string {
  const kept = words
    .replaceAll("\\", "\\\\")
    // A bracket that would start code, were it read again.
    .replace(/\((?=[@{])/g, "\\(")
    .replaceAll(SCRIPT_PLAIN_AT, "\\@")
    .replaceAll(SCRIPT_PLAIN_WORD, "\\")
    .replaceAll(SCRIPT_PLAIN_BRACKET, "\\(");
  if (!kept.includes("\n")) return `"${kept.replaceAll('"', '\\"')}"`;
  const inside = indent(level + 1);
  return [
    '"""',
    ...kept
      .replaceAll('"""', '\\"\\"\\"')
      .split("\n")
      .map((line) => (line ? inside + line : "")),
    `${inside}"""`,
  ].join("\n");
}

/**
 * A value as a script writes it (see the top of this file). `level` is how
 * far in the line it starts on is, for the lines under it.
 */
export function scriptValueDumped(value: ScriptValue, level = 0): string {
  if (value === null) return "nothing";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return dumpedWords(value, level);
  if (isScriptPointer(value)) return `{${value.name}}`;
  const record = isScriptRecord(value);
  const parts = record
    ? value.record.map(
        ([name, one]) =>
          `${PLAIN_NAME.test(name) ? name : dumpedWords(name, level + 1)}: ${scriptValueDumped(one, level + 1)}`,
      )
    : value.map((one) => scriptValueDumped(one, level + 1));
  const [open, close] = record ? ["{{", "}}"] : ["[", "]"];
  if (parts.length === 0) return open + close;
  const flat = record ? `{{ ${parts.join(", ")} }}` : `[${parts.join(", ")}]`;
  // On one line when it fits; else a value to a line, as Format lays it out.
  if (!flat.includes("\n") && flat.length <= SCRIPT_WRAP_LETTERS) return flat;
  return [
    open,
    ...parts.map((part) => `${indent(level + 1)}${part},`),
    indent(level) + close,
  ].join("\n");
}
