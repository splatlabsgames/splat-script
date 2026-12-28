/**
 * Small helpers for reading a script's statements: what kind of line a
 * step is, values written out on a line, lines with several settings, and
 * the keys rules and triggers are known by.
 */
import type { ScriptLinePart, ScriptStatement } from "../ast";
import type { SplatScript } from "../language";
import {
  readPropertyVariable,
  readTheirVariable,
  readTriggerVariable,
  TRIGGER_ID_KEY,
} from "../lexer";
import { scriptIdKey } from "../ids";
import {
  firstWord,
  isWordToken,
  type ScriptLine,
  scriptVariableLineWords,
} from "../lines";
import {
  type LineText,
  type PhraseToken,
  readScriptPhrase,
  SCRIPT_VALUE_WORDS,
  type ScriptCall,
  type ScriptValueArg,
} from "../phrases";
import { type ScriptProblem, type ScriptSaid, scriptSaid } from "../problems";
import { type ScriptOwner, type ScriptWordKind } from "../words";

/**
 * What makes two rules the same rule: the same event, with the same words.
 * A character's rule hides its family's rule with the same key.
 */
export function scriptRuleKey(event: Pick<ScriptCall, "word" | "args">) {
  return `${event.word}\n${JSON.stringify(event.args)}`;
}

/** A trigger's name as it's matched: small letters, single spaces. */
export function scriptTriggerKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Functions by name, longest name first, so the longest is tried first. */
export function byLength<T extends { name: string }>(words: readonly T[]) {
  return words
    .map((word) => ({ ...word, parts: word.name.split(" ") }))
    .sort((a, b) => b.parts.length - a.parts.length);
}

/** "give back …" (or "gives back …"). */
export function isGiveBackLine(line: ScriptLine): boolean {
  const first = firstWord(line);
  return (
    (first === "give" || first === "gives") &&
    isWordToken(line.tokens[1], "back")
  );
}

export function wordOf(token: PhraseToken | undefined): string | undefined {
  return token?.type === "word" ? token.value : undefined;
}

/** Whether some steps have a "give back" in them, at any depth. */
export function givesBack(body: readonly ScriptStatement[]): boolean {
  return body.some(
    (statement) =>
      statement.type === "return" ||
      (statement.type === "repeat" && givesBack(statement.body)) ||
      (statement.type === "if" &&
        (statement.branches.some((branch) => givesBack(branch.body)) ||
          givesBack(statement.otherwise ?? []))),
  );
}

/** "trigger my family", maybe with more after it (which is a mistake). */
export function isFamilyRuleLine(line: ScriptLine): boolean {
  return (
    isWordToken(line.tokens[0], "trigger") &&
    isWordToken(line.tokens[1], "my") &&
    isWordToken(line.tokens[2], "family")
  );
}

/** "stop repeating". */
export function isBreakLine(line: ScriptLine): boolean {
  return (
    line.tokens.length === 2 &&
    firstWord(line) === "stop" &&
    line.tokens[1].type === "word" &&
    line.tokens[1].value === "repeating"
  );
}

/** Two or more positional values separated by exactly one comma. */
export function writtenList(
  _line: ScriptLine,
  tokens: readonly PhraseToken[],
): ScriptValueArg[] | undefined {
  const read = callValues(tokens);
  return read && !read.names && read.values.length >= 2
    ? read.values
    : undefined;
}

/** Why a written list can't be one: yes, no or nothing in it. */
export function writtenListProblem(
  splat: SplatScript,
  values: readonly ScriptValueArg[],
): ScriptSaid | undefined {
  return values.some((value) => typeof value === "boolean" || value === null)
    ? scriptSaid(splat, "list.no-yes-no")
    : undefined;
}

/** One value in a call: undefined when the token can't be one. */
export function callValue(
  token: PhraseToken | undefined,
): ScriptValueArg | undefined {
  if (!token) return undefined;
  if (token.type === "number" && !token.percent) return token.value;
  if (token.type === "text") return token.value;
  if (token.type === "variable") return { variable: token.value };
  if (token.type === "math") return token.value;
  if (token.type === "result") return { result: token.value };
  if (token.type === "id") return { id: token.value };
  if (token.type === "word" && SCRIPT_VALUE_WORDS.has(token.value))
    return SCRIPT_VALUE_WORDS.get(token.value)!;
  return undefined;
}

/**
 * The values after a call's "with", as written: "2, "Hi"" in order, or
 * "@times is 2, @words is "Hi"" by name, in any order (`names` then says
 * whose each value is). Null when one can't be a value.
 */
export function callValues(
  tokens: readonly PhraseToken[],
): { values: ScriptValueArg[]; names?: string[] } | null {
  if (tokens.length === 0) return { values: [] };
  const parts: PhraseToken[][] = [[]];
  for (const token of tokens) {
    if (isWordToken(token, ",")) parts.push([]);
    else parts.at(-1)!.push(token);
  }
  const byName =
    parts[0]![0]?.type === "variable" && isWordToken(parts[0]![1], "is");
  const names: string[] = [];
  const values: ScriptValueArg[] = [];
  for (const part of parts) {
    const value = callValue(part[byName ? 2 : 0]);
    if (value === undefined || part.length !== (byName ? 3 : 1)) return null;
    if (byName) {
      const name = part[0]!;
      const binding = part[1];
      if (
        name.type !== "variable" ||
        binding?.type !== "word" ||
        binding.value !== "is" ||
        !binding.binding
      )
        return null;
      names.push(name.value);
    }
    values.push(value);
  }
  return { values, ...(byName ? { names } : {}) };
}

/**
 * Values given by name, put in the order of `params`: a message instead
 * when a name isn't one of them, is given twice, or one is left out.
 */
export function valuesByName(
  splat: SplatScript,
  read: { values: readonly ScriptValueArg[]; names?: readonly string[] },
  params: readonly string[],
  name: string,
): ScriptValueArg[] | ScriptSaid {
  const names = read.names ?? [];
  const theirs = params.map((param) => `@${param}`).join(" and ");
  for (const [index, given] of names.entries()) {
    if (!params.includes(given))
      return params.length === 0
        ? scriptSaid(splat, "call.takes-nothing", { name })
        : scriptSaid(splat, "call.no-such-value", {
            name,
            given,
            values: theirs,
          });
    if (names.indexOf(given) !== index)
      return scriptSaid(splat, "call.value-twice", { name: given });
  }
  const missing = params.filter((param) => !names.includes(param));
  if (missing.length)
    return scriptSaid(splat, "call.needs-too", {
      name,
      values: missing.map((param) => `@${param}`).join(" and "),
    });
  return params.map((param) => read.values[names.indexOf(param)]!);
}

/**
 * The parts of a "my" line with several settings, split at its commas
 * (the lexer keeps a "my" line's commas as words): where each is written.
 * None for a line with one part.
 */
export function scriptLineParts(line: ScriptLine): ScriptLinePart[] {
  const parts: PhraseToken[][] = [[]];
  for (const token of line.tokens) {
    if (token.type === "word" && token.value === ",") parts.push([]);
    else parts.at(-1)!.push(token);
  }
  const clauses = parts.filter((part) => part.length > 0);
  return clauses.length > 1 ? clauses.map(clausePart) : [];
}

/** Where a clause of a line is written: its first token to its last. */
function clausePart(tokens: readonly PhraseToken[]): ScriptLinePart {
  const first = tokens[0]!;
  return { line: first.line, start: first.start, end: tokens.at(-1)!.end };
}

/** The written line a token is on: the line, or one it carried on over. */
export function writtenLineOf(
  line: ScriptLine,
  token: PhraseToken | undefined,
): LineText {
  return (token && line.continued?.[token.line]) ?? line.text;
}

/** Read one complete setting; compact legacy settings belong to migration. */
export function readLookLineCalls(
  splat: SplatScript,
  line: ScriptLine,
  owner: ScriptOwner,
  problems: ScriptProblem[],
  kinds: readonly ScriptWordKind[] = ["look"],
): ScriptCall[] {
  const call = readScriptPhrase(
    splat,
    line.tokens,
    { ...line.text, number: line.number },
    kinds,
    owner,
    problems,
  );
  return call ? [call] : [];
}

/** `{trigger id}`, or `{trigger id} @x`, among a line's tokens. */
export function pointsAtTrigger(tokens: readonly PhraseToken[]): boolean {
  return tokens.some((token) =>
    token.type === "id"
      ? scriptIdKey(token.value) === TRIGGER_ID_KEY
      : token.type === "variable" &&
        scriptIdKey(readTheirVariable(token.value)?.id ?? "") ===
          TRIGGER_ID_KEY,
  );
}

/**
 * "@boss attack", "all @ghosts attack": a line that tells what a @variable
 * points at to do something. Not "@x is 3",
 * nor "{Guard} @blocks is 6".
 */
export function isVariableTell(splat: SplatScript, line: ScriptLine): boolean {
  const all = isWordToken(line.tokens[0], "all");
  const who = line.tokens[all ? 1 : 0];
  const next = line.tokens[all ? 2 : 1];
  return (
    who?.type === "variable" &&
    !readTheirVariable(who.value) &&
    !readPropertyVariable(who.value) &&
    !readTriggerVariable(who.value) &&
    next?.type === "word" &&
    !scriptVariableLineWords(splat).has(next.value)
  );
}
