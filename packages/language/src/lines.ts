/**
 * A script's lines, as the reader takes them in: the lexer's tokens
 * grouped into lines, a "my" line that carries on over the lines under it
 * joined into one, and what kind of line each is ("when …", "if …",
 * "end"). The script's tree (tree.ts), the reader and a blocks view all
 * read lines this way.
 */
import { scriptIdKey } from "./ids";
import type { SplatScript } from "./language";
import {
  commentStart,
  scriptLongQuotes,
  scriptMaskedLines,
  SHARED_VARIABLE,
} from "./lexer";
import {
  EVENT_STARTS,
  phraseTokens,
  type LineText,
  type PhraseToken,
} from "./phrases";
import { prefixedVariable } from "./paths";
import type { ScriptToken } from "./tokens";
import { scriptListedWords, scriptReadWords } from "./words";

/** Whether a token is this word. */
export function isWordToken(
  token: PhraseToken | undefined,
  value: string,
): boolean {
  return token?.type === "word" && token.value === value;
}

/** One line of tokens, as the parser takes it in. */
export type ScriptLine = {
  number: number;
  /** Its tokens, without "the" and without the newline. */
  tokens: PhraseToken[];
  /** A quote was left open; the lexer has said so. */
  broken: boolean;
  text: LineText;
  /**
   * The lines a "my" line carried on over ("and size is small" under it),
   * by their numbers, for what each clause's words look like there.
   */
  continued?: Record<number, LineText>;
  /**
   * Written with "log" (or "debug") in front, which isn't in its tokens or
   * text: what it does goes in the builder's script log.
   */
  logged?: true;
  /** Where a logged line's "log" starts: how far in the line is written. */
  loggedAt?: number;
  /**
   * Written with "local" in front, which isn't in its tokens or text: the
   * @variable it sets is its function's alone.
   */
  local?: true;
  /** Where the line's "local" starts. */
  localAt?: number;
};

/** How far in a line is written, with any "log" or "local" in front of it. */
export function scriptLineIndent(line: ScriptLine): number {
  return line.loggedAt ?? line.localAt ?? line.text.start;
}

/** A line's first word, if it starts with one. */
export function firstWord(line: ScriptLine): string | undefined {
  const first = line.tokens[0];
  return first?.type === "word" ? first.value : undefined;
}

export function isEventLine(line: ScriptLine): boolean {
  return EVENT_STARTS.has(firstWord(line) ?? "");
}

type LineTables = {
  /** The word after "I" on a settings line: "I am harmless". */
  afterI: ReadonlySet<string>;
  /**
   * The word after an entity's ID on a settings line, by the entity's
   * key: "starting" for "{Game} starting lives is 6".
   */
  afterEntity: ReadonlyMap<string, ReadonlySet<string>>;
  /** The word after a @variable on a settings line: "starts" for "@coins starts at 10". */
  afterVariable: ReadonlySet<string>;
  /**
   * The words after a @variable on any line about the @variable itself:
   * "is", "goes" and "equals", and those the game's words put there.
   */
  variableLine: ReadonlySet<string>;
};

function tablesOf(splat: SplatScript): LineTables {
  return splat.kept("lines", () => {
    const entities = new Set(
      (splat.vocabulary.entities ?? []).map((entity) => scriptIdKey(entity.id)),
    );
    const afterI = new Set<string>();
    const afterEntity = new Map<string, Set<string>>();
    const afterVariable = new Set<string>();
    const variableLine = new Set(["is", "goes", "equals"]);
    for (const word of scriptReadWords(splat))
      for (const pattern of word.patterns) {
        const [first, second] = pattern.split(/\s+/);
        if (first === "{variable}" && second && !second.startsWith("{"))
          variableLine.add(second.toLowerCase());
      }
    for (const word of scriptListedWords(splat)) {
      if (word.kind !== "look") continue;
      for (const pattern of word.patterns) {
        const [first, second] = pattern.split(/\s+/);
        if (!first || !second) continue;
        if (first.toLowerCase() === "i") afterI.add(second.toLowerCase());
        if (first === "{variable}")
          afterVariable.add(second === "=" ? "is" : second.toLowerCase());
        const braces = /^\{(.+)\}$/.exec(first);
        const key = braces ? scriptIdKey(braces[1]) : undefined;
        if (key === undefined || !entities.has(key)) continue;
        let seconds = afterEntity.get(key);
        if (!seconds) afterEntity.set(key, (seconds = new Set()));
        seconds.add(second.toLowerCase());
      }
    }
    return { afterI, afterEntity, afterVariable, variableLine };
  });
}

/** A line that changes the script's owner itself: "my opacity is 50". */
export function isLookLine(splat: SplatScript, line: ScriptLine): boolean {
  const t = tablesOf(splat);
  if (firstWord(line) === "my") return true;
  // "secret my @mood is …": its "my" is dropped (scopedVariables).
  if (firstWord(line) === "secret" && line.tokens[1]?.type === "variable")
    return true;
  // "I am harmless", "I am spinning": settings too.
  const opener = firstWord(line);
  if (opener === "i") {
    const second = line.tokens[1];
    return second?.type === "word" && t.afterI.has(second.value);
  }
  // "@coins starts at 10", and a setting led by an entity's ID ("{Game}
  // starting lives is 6").
  const second = line.tokens[1];
  if (line.tokens[0]?.type === "variable")
    return second?.type === "word" && t.afterVariable.has(second.value);
  const first = line.tokens[0];
  return (
    first?.type === "id" &&
    second?.type === "word" &&
    (t.afterEntity.get(scriptIdKey(first.value))?.has(second.value) ?? false)
  );
}

/**
 * The words after a @variable that start a line about the @variable
 * itself ("@x is 3", "@x goes up by 1", "@x starts at 5"), not a telling.
 */
export function scriptVariableLineWords(
  splat: SplatScript,
): ReadonlySet<string> {
  return tablesOf(splat).variableLine;
}

export function isLearnLine(line: ScriptLine): boolean {
  return (
    firstWord(line) === "learn" ||
    (firstWord(line) === "secret" && isWordToken(line.tokens[1], "learn"))
  );
}

export function isIfLine(line: ScriptLine): boolean {
  return firstWord(line) === "if";
}

/** "else", or "else if …". */
export function isElseLine(line: ScriptLine): boolean {
  return firstWord(line) === "else";
}

export function isRepeatLine(line: ScriptLine): boolean {
  return firstWord(line) === "repeat";
}

/** What an "end" can name: what it closes. */
const END_LABELS = new Set(["repeat", "when", "if", "learn"]);

/**
 * "end", or "end repeat" / "end when" / "end if" / "end learn". It closes
 * what's open whatever it names; a name that's wrong, or more than one,
 * gets a note.
 */
export function isEndLine(line: ScriptLine): boolean {
  if (firstWord(line) !== "end") return false;
  return line.tokens
    .slice(1)
    .every((token) => token.type === "word" && END_LABELS.has(token.value));
}

/** The words that log a line when they're in front of it. */
const LOG_WORDS = new Set(["log", "debug"]);

/**
 * How long the "log " (or "debug ") in front of a line's words is, as
 * written (`words` starts at the line's first word); 0 when it has none, or
 * when it's the "log" step with its words in quotes.
 */
export function scriptLogLead(words: string): number {
  const lead = /^(log|debug)\s+(?=[^\s"“”])/i.exec(words);
  return lead ? lead[0].length : 0;
}

/**
 * "shared @x" is one variable token, named "shared:x"; "my @x" past a
 * line's start is the @x (an owner's own @x is just @x). The token keeps
 * its own place, so blocks show "shared" and "my" as words in front of it.
 */
export function scopedVariables(tokens: PhraseToken[]): PhraseToken[] {
  if (!tokens.some((token) => token.type === "variable")) return tokens;
  const out: PhraseToken[] = [];
  tokens.forEach((token, index) => {
    const next = tokens[index + 1];
    if (token.type === "word" && next?.type === "variable") {
      if (token.value === "shared") return;
      if (token.value === "my" && index > 0) return;
    }
    const before = tokens[index - 1];
    if (
      token.type === "variable" &&
      before?.type === "word" &&
      before.value === "shared"
    ) {
      out.push({
        ...token,
        value: prefixedVariable(SHARED_VARIABLE, token.value),
      });
      return;
    }
    out.push(token);
  });
  return out;
}

/**
 * A line's tokens with "greater than" and "fewer than" written the way
 * checks know them, "more than" and "less than". The same or smaller is
 * only "at most", and the same or bigger only "at least": no comparison
 * has an "or" in it, so every "or" joins two checks.
 */
export function compareWords(tokens: readonly PhraseToken[]): PhraseToken[] {
  return tokens.map((token, index) => {
    const next = tokens[index + 1];
    if (token.type !== "word" || next?.type !== "word" || next.value !== "than")
      return token;
    if (token.value === "greater") return { ...token, value: "more" };
    if (token.value === "fewer") return { ...token, value: "less" };
    return token;
  });
}

/** Where a line's "local" is, when it leads a @variable. */
function localLead(tokens: readonly PhraseToken[]): number | undefined {
  const [lead, next, after] = tokens;
  if (!isWordToken(lead, "local")) return undefined;
  const leads =
    next?.type === "variable" ||
    ((isWordToken(next, "my") || isWordToken(next, "shared")) &&
      after?.type === "variable");
  return leads ? lead!.start : undefined;
}

/** Groups the lexer's tokens into lines. */
export function groupLines(
  splat: SplatScript,
  tokens: readonly ScriptToken[],
  source: readonly string[],
): ScriptLine[] {
  const lines: ScriptLine[] = [];
  let current: ScriptToken[] = [];
  // Where a comment starts and a line ends is read with the words over
  // several lines hidden: a "#" or a comma in them is neither.
  const quotes = scriptLongQuotes(source);
  const masked = scriptMaskedLines(source, quotes);
  for (const token of tokens) {
    if (token.type !== "newline" && token.type !== "end-of-script") {
      current.push(token);
      continue;
    }
    if (token.type === "end-of-script") break;
    const broken = current.some((part) => part.type === "broken");
    const words = current.filter(
      (part): part is PhraseToken => part.type !== "broken",
    );
    const first = current[0];
    const last = current.at(-1);
    const written = source[token.line - 1] ?? "";
    // The line as written, to its end (punctuation too), without a comment.
    const hidden = masked[token.line - 1] ?? "";
    const comment = commentStart(hidden);
    const body = (comment < 0 ? hidden : hidden.slice(0, comment)).trimEnd();
    const end = first && last ? Math.max(last.end, body.length) : 0;
    let lineTokens = compareWords(phraseTokens(splat, words));
    // "log" or "debug" in front of a line that isn't its own words in
    // quotes: the line, logged. The line is read, and its fixes made,
    // without it.
    const lead = lineTokens[0];
    const rest = lineTokens[1];
    const logged =
      !broken &&
      lead?.type === "word" &&
      LOG_WORDS.has(lead.value) &&
      rest !== undefined &&
      rest.type !== "text";
    if (logged) lineTokens = lineTokens.slice(1);
    // "local @line = …": the line that sets @line, read without the word.
    const localAt = broken ? undefined : localLead(lineTokens);
    if (localAt !== undefined) lineTokens = lineTokens.slice(1);
    lineTokens = scopedVariables(lineTokens);
    const from =
      localAt === undefined
        ? logged
          ? rest.start
          : first?.start
        : lineTokens[0]?.start;
    const line: ScriptLine = {
      number: token.line,
      tokens: lineTokens,
      broken,
      text: {
        text: from === undefined ? "" : written.slice(from, end),
        start: from ?? 0,
        end,
      },
      ...(logged ? { logged: true, loggedAt: lead.start } : {}),
      ...(localAt === undefined ? {} : { local: true, localAt }),
    };
    // A deeper line under a line that ends in a comma carries it on ("my
    // shot speed is fast," / "  size is small", or a long message's values
    // one to a line): its tokens join the line's, each keeping the line it
    // was written on. Under a "my" line, one starting with "and" joins too,
    // so the "my" line can say "and" is no longer how its parts join. A
    // rule's or an if's own line never carries on: what's under it is its
    // steps.
    const before = lines.at(-1);
    // A line that words over several lines go on over is part of the line
    // they open on, with whatever follows their closing mark.
    if (before && quotes[token.line - 1]?.[0]?.opens === false) {
      before.tokens.push(...line.tokens);
      before.continued = { ...before.continued, [line.number]: line.text };
      before.broken ||= broken;
      current = [];
      continue;
    }
    const lastBefore = before?.tokens.at(-1);
    // Only a "my" line keeps its commas as words, so the line as written
    // (its last line, when it already carries on) says if it ends in one.
    const lastWritten = before
      ? (masked[
          Math.max(
            before.number,
            ...Object.keys(before.continued ?? {}).map(Number),
          ) - 1
        ] ?? "")
      : "";
    const lastComment = commentStart(lastWritten);
    const commaEnded =
      (lastBefore?.type === "word" && lastBefore.value === ",") ||
      (lastComment < 0 ? lastWritten : lastWritten.slice(0, lastComment))
        .trimEnd()
        .endsWith(",");
    if (
      before &&
      !broken &&
      !before.broken &&
      line.text.start >
        (before.local ? scriptLineIndent(before) : before.text.start) &&
      (firstWord(before) === "my"
        ? commaEnded || firstWord(line) === "and"
        : commaEnded && !scriptHeadLine(before))
    ) {
      before.tokens.push(...line.tokens);
      before.continued = { ...before.continued, [line.number]: line.text };
      current = [];
      continue;
    }
    lines.push(line);
    current = [];
  }
  return lines;
}

/** Words that start a line with steps under it, which never carries on. */
const HEAD_WORDS = new Set([
  "when",
  "every",
  "after",
  "before",
  "if",
  "else",
  "repeat",
  "learn",
]);

/** A rule's, an if's, a repeat's or a function's own line. */
function scriptHeadLine(line: ScriptLine): boolean {
  const first = firstWord(line);
  if (first === "secret") {
    const second = line.tokens[1];
    return second?.type === "word" && second.value === "learn";
  }
  return first !== undefined && HEAD_WORDS.has(first);
}
