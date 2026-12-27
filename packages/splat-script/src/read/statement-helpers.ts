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
import { type ScriptOwner, scriptWordOf, type ScriptWordKind } from "../words";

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

/**
 * A list written out after "@x is" or "starts at": two or more values with
 * commas between, and "and" before the last one if the kid likes ("Jan",
 * "Feb" and "Mar"). Undefined when the tokens aren't one. The lexer drops
 * commas, so the line's own text says where they were: "@a @b" is no list.
 */
export function writtenList(
  line: ScriptLine,
  tokens: readonly PhraseToken[],
): ScriptValueArg[] | undefined {
  const items = tokens.filter((token) => !isWordToken(token, ","));
  const anded = items.length >= 3 && isWordToken(items.at(-2), "and");
  const values = anded ? [...items.slice(0, -2), items.at(-1)!] : items;
  if (values.length < 2) return undefined;
  const read: ScriptValueArg[] = [];
  for (const [index, token] of values.entries()) {
    const value = callValue(token);
    if (value === undefined) return undefined;
    read.push(value);
    if (index === 0 || (anded && index === values.length - 1)) continue;
    const before = values[index - 1];
    if (before.line !== token.line) continue;
    const written = writtenLineOf(line, token);
    const between = written.text.slice(
      before.end - written.start,
      token.start - written.start,
    );
    if (!between.includes(",")) return undefined;
  }
  return read;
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
  const separated = tokens.filter((token) => !isWordToken(token, ","));
  const byName =
    separated[0]?.type === "variable" && isWordToken(separated[1], "is");
  const values: ScriptValueArg[] = [];
  if (!byName) {
    for (const token of separated) {
      const value = callValue(token);
      if (value === undefined) return null;
      values.push(value);
    }
    return { values };
  }
  const names: string[] = [];
  for (let index = 0; index < separated.length; index += 3) {
    const name = separated[index];
    const value = callValue(separated[index + 2]);
    if (
      name?.type !== "variable" ||
      !isWordToken(separated[index + 1], "is") ||
      value === undefined
    )
      return null;
    names.push(name.value);
    values.push(value);
  }
  return { values, names };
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

/**
 * A "my" line's settings, one call each: the line split at commas, each
 * later clause read as written when it starts with "my", else with its own
 * "my" dropped and the longest lead of the first clause that makes it read
 * ("my shot speed is fast, size is small, spin is on" → "my shot speed is
 * fast" / "my shot size is small" / "my shot spin is on"). A line with
 * one clause reads as before. The parts are one change: a timing at the
 * end is every part's. With several clauses, each call says where its
 * clause is (`part`).
 */
export function readLookLineCalls(
  splat: SplatScript,
  line: ScriptLine,
  owner: ScriptOwner,
  problems: ScriptProblem[],
  kinds: readonly ScriptWordKind[] = ["look"],
): (ScriptCall & { part?: ScriptLinePart })[] {
  const parts: PhraseToken[][] = [[]];
  for (const token of line.tokens) {
    if (token.type === "word" && token.value === ",") parts.push([]);
    else parts.at(-1)!.push(token);
  }
  const clauses = parts.filter((part) => part.length > 0);
  // A comma joins the parts, not "and". A game says when the "and" is
  // part of a name instead ("my weather is wind and snow").
  const and = splat.vocabulary.hooks?.lines?.andInName?.(line)
    ? undefined
    : line.tokens.find(
        (token) => token.type === "word" && token.value === "and",
      );
  if (and && clauses.length > 0 && line.tokens[0]?.type === "word") {
    const written = writtenLineOf(line, and);
    const alone = !line.continued;
    problems.push({
      line: and.line,
      start: and.start,
      end: and.end,
      severity: "error",
      ...scriptSaid(splat, "my-line.and"),
      ...(alone
        ? {
            suggestion: written.text.replace(/\s*,?\s+and\s+/gi, ", ").trim(),
          }
        : {}),
    });
    return [];
  }
  const writtenLine = (token: PhraseToken | undefined): LineText =>
    writtenLineOf(line, token);
  const read = (
    tokens: readonly PhraseToken[],
    into: ScriptProblem[],
    shown: readonly PhraseToken[] = tokens,
    lead = "",
  ): ScriptCall | null => {
    const first = shown[0];
    const last = shown.at(-1);
    const written = writtenLine(first);
    const text = {
      text:
        first && last
          ? written.text.slice(
              first.start - written.start,
              last.end - written.start,
            )
          : written.text,
      start: first?.start ?? written.start,
      end: last?.end ?? written.end,
      number: first?.line ?? line.number,
      ...(lead ? { lead } : {}),
    };
    return readScriptPhrase(splat, tokens, text, kinds, owner, into);
  };
  if (clauses.length <= 1) {
    const call = read(line.tokens, problems);
    return call ? [call] : [];
  }
  const [head, ...rest] = clauses;
  const calls: (ScriptCall & { part?: ScriptLinePart })[] = [];
  const headCall = read(head, problems);
  if (headCall) calls.push({ ...headCall, part: clausePart(head) });
  // The leads a later clause may borrow: the first clause's opening words,
  // longest first, down to "my" alone.
  const leadWords: PhraseToken[] = [];
  for (const token of head) {
    if (token.type !== "word") break;
    leadWords.push(token);
  }
  const leads = leadWords
    .map((_, index) => leadWords.slice(0, leadWords.length - index))
    .filter((lead) => lead.length >= 1);
  for (const clause of rest) {
    const own = clause[0]?.type === "word" && clause[0].value === "my";
    const tries: { tokens: PhraseToken[]; shown: PhraseToken[] }[] = [];
    if (own) tries.push({ tokens: clause, shown: clause });
    const bare = own ? clause.slice(1) : clause;
    for (const lead of leads)
      tries.push({ tokens: [...lead, ...bare], shown: clause });
    let call: ScriptCall | null = null;
    let found: ScriptProblem[] = [];
    for (const attempt of tries) {
      const scratch: ScriptProblem[] = [];
      const borrowed = attempt.tokens
        .slice(0, attempt.tokens.length - bare.length)
        .map((token) => (token.type === "word" ? token.value : "?"))
        .join(" ");
      const read1 = read(attempt.tokens, scratch, attempt.shown, borrowed);
      if (read1 && !scratch.some((problem) => problem.severity === "error")) {
        call = read1;
        found = scratch;
        break;
      }
    }
    if (call) {
      problems.push(...found);
      calls.push({ ...call, part: clausePart(clause) });
      continue;
    }
    const first = clause[0]!;
    const last = clause.at(-1)!;
    const lead = (leads.find((each) => each.length === 2) ?? leads.at(-1) ?? [])
      .map((token) => (token.type === "word" ? token.value : ""))
      .join(" ");
    const written = writtenLine(first);
    problems.push({
      line: first.line,
      start: first.start,
      end: last.end,
      severity: "error",
      ...scriptSaid(splat, "my-line.part-unread", {
        part: written.text.slice(
          first.start - written.start,
          last.end - written.start,
        ),
        lead,
      }),
    });
  }
  // A timing at the end is the whole line's: every part that can change
  // slowly, and has no timing of its own, takes it ("my opacity is 0, hue
  // is 50 over 2 seconds" changes both over 2 seconds).
  const ending = calls.at(-1)?.args;
  if (ending && (ending.overSeconds !== undefined || ending.timing))
    for (const call of calls.slice(0, -1)) {
      const word = scriptWordOf(splat, call.word);
      if (!word.glides && !word.timed) continue;
      if (call.args.overSeconds !== undefined || call.args.timing) continue;
      call.args = {
        ...call.args,
        ...(ending.overSeconds !== undefined
          ? { overSeconds: ending.overSeconds }
          : {}),
        ...(ending.overSecondsTo !== undefined
          ? { overSecondsTo: ending.overSecondsTo }
          : {}),
        ...(ending.refs?.overSeconds || ending.refs?.overSecondsTo
          ? {
              refs: {
                ...call.args.refs,
                ...(ending.refs.overSeconds
                  ? { overSeconds: ending.refs.overSeconds }
                  : {}),
                ...(ending.refs.overSecondsTo
                  ? { overSecondsTo: ending.refs.overSecondsTo }
                  : {}),
              },
            }
          : {}),
        ...(ending.timing ? { timing: ending.timing } : {}),
      };
    }
  return calls;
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
