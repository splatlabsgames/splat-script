/**
 * `the json of "dialog.json"`, `the lines of "riddles.txt"` and `write the
 * json of @scores to "scores.json"`: files, a feature a host turns on. The
 * language never opens one. This file has what they are called, what is
 * inside them once the host has read one, and the lines that use them where
 * the feature is off.
 */
import { readScriptJson, type ScriptJsonLimits } from "./json";
import type { SplatScript } from "./language";
import { lexScript, SCRIPT_RESULT_MARK } from "./lexer";
import type { ScriptLine } from "./lines";
import { type PhraseToken, phraseTokens } from "./phrases";
import { readScriptTree, scriptTreeLines } from "./tree";
import { SCRIPT_LIST_MOST, type ScriptValue, scriptValueSize } from "./values";
import { SCRIPT_VALUE_MAX_LETTERS } from "./words";

/** What a file is read as: `the json of`, `the text of`, `the lines of`. */
export type ScriptFileAs = "json" | "text" | "lines";

/** A file a setting reads: `my @riddles = the lines of "riddles.txt"`. */
export type ScriptFileRead = { as: ScriptFileAs; name: string };

/** What the names of files end in, by what they are read as. */
export const SCRIPT_FILE_ENDINGS: Readonly<Record<ScriptFileAs, string>> = {
  json: ".json",
  text: ".txt",
  lines: ".txt",
};

/** The most letters in a file's name, with its folders. */
const NAME_MOST = 200;

/** Names Windows keeps for itself, whatever comes after a dot. */
const WINDOWS_OWN = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\..*)?$/i;

/**
 * What is wrong with a file's name, if anything: its ending, or that it
 * can't be a file's name in a game. It has "/" between folders, never leads
 * out of the game's own, and works on every system. What starts with a dot
 * belongs to tools.
 */
export function scriptFileNameProblem(
  name: string,
  as: ScriptFileAs,
): "ending" | "name" | undefined {
  const fits =
    name.length <= NAME_MOST &&
    name
      .split("/")
      .every(
        (part) =>
          part !== "" &&
          !/^[.\s]|[.\s]$|[\\:*?"<>|\u0000-\u001f\u007f-\u009f]/.test(part) &&
          !WINDOWS_OWN.test(part),
      );
  if (!fits) return "name";
  return name.endsWith(SCRIPT_FILE_ENDINGS[as]) ? undefined : "ending";
}

/** Whether a name in quotes is only known when the line runs. */
export function isScriptFileNameWorkedOut(written: string): boolean {
  // (The lexer's marks stand for what was escaped.)
  return (
    written.includes("@") ||
    written.includes(SCRIPT_RESULT_MARK) ||
    /[\uE000-\uF8FF]/.test(written)
  );
}

/** What a file's text gives, or why it can't be used. It is never cut. */
export function readScriptFile(
  text: string,
  as: ScriptFileAs,
  limits: ScriptJsonLimits,
): { value: ScriptValue } | { line?: number; why: string } {
  if (as === "json") return readScriptJson(text, limits);
  // The same on every system, and the end of the last line isn't a line.
  const all = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const plain = all.replace(/\n$/, "");
  const most = SCRIPT_VALUE_MAX_LETTERS;
  if (as === "text")
    return plain.length <= most
      ? { value: plain }
      : {
          why: `it has ${plain.length} letters, and words can have ${most}. Use "the lines of" for a long one`,
        };
  const lines = all === "" ? [] : plain.split("\n");
  if (lines.length > SCRIPT_LIST_MOST)
    return {
      why: `it has ${lines.length} lines, and a list holds ${SCRIPT_LIST_MOST} values`,
    };
  const long = lines.findIndex((line) => line.length > most);
  if (long >= 0)
    return {
      line: long + 1,
      why: `it has ${lines[long]!.length} letters, and words can have ${most}`,
    };
  const letters = scriptValueSize(lines);
  return letters <= limits.size
    ? { value: lines }
    : {
        why: `it is too big: ${letters} letters, and a variable holds ${limits.size}`,
      };
}

/** One place where a script reads or writes a file. */
export type ScriptFileUse = {
  does: "read" | "write";
  as: ScriptFileAs;
  /** Its name. Absent: it is only known when the line runs. */
  name?: string;
  line: number;
  /** Where on the line it is, to underline. */
  start: number;
  end: number;
};

/**
 * The files a script uses, in order, for a tool that can see which there
 * are. (A library's are its own.) Names are given as they are written.
 */
export function scriptFileUses(
  splat: SplatScript,
  source: string,
): ScriptFileUse[] {
  // Most scripts have none, and one that is too long is never read.
  if (!/\b(?:json|text|lines)\b/i.test(source)) return [];
  if (source.length > splat.limits.characters) return [];
  return readScriptTree(splat, source).body.flatMap((node) =>
    node.kind === "note"
      ? []
      : [...scriptTreeLines([node])].flatMap(({ read, cut }) =>
          cut ? [] : lineFileUses(splat, read),
        ),
  );
}

function lineFileUses(splat: SplatScript, line: ScriptLine): ScriptFileUse[] {
  if (line.broken) return [];
  const uses: ScriptFileUse[] = [];
  const used = (
    does: ScriptFileUse["does"],
    as: ScriptFileAs,
    token: PhraseToken,
  ) => {
    const { line: number, start, end } = quotes ?? token;
    uses.push({
      does,
      as,
      ...(token.type === "text" && !isScriptFileNameWorkedOut(token.value)
        ? { name: token.value }
        : {}),
      line: number,
      start,
      end,
    });
  };
  /** Where the tokens being looked at are, when that is in some quotes. */
  let quotes: PhraseToken | undefined;
  for (const { tokens, within } of groupsOf(splat, line.tokens)) {
    quotes = within;
    tokens.forEach((token, at) => {
      if (token.type !== "word" || !isFileAs(token.value)) return;
      const of = tokens[at + 1];
      const next = tokens[at + 2];
      if (of?.type !== "word" || of.value !== "of" || !next) return;
      const before = tokens[at - 1];
      if (before?.type === "word" && before.value === "write")
        used("write", token.value, tokens.at(-1)!);
      // A function may be called "the text of", and is used `with` values.
      else if (next.type !== "word") used("read", token.value, next);
    });
  }
  return uses;
}

const isFileAs = (word: string): word is ScriptFileAs =>
  Object.hasOwn(SCRIPT_FILE_ENDINGS, word);

/**
 * A line's tokens, those in each pair of round brackets on it, and those of
 * the code in its quotes, "(@x + (the json of @y))".
 */
function* groupsOf(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
  within?: PhraseToken,
): Generator<{ tokens: readonly PhraseToken[]; within?: PhraseToken }> {
  yield { tokens, within };
  const inside: PhraseToken[][] = [];
  const look = (value: unknown): void => {
    if (typeof value !== "object" || value === null) return;
    if (Array.isArray(value) && isTokens(value)) inside.push(value);
    else for (const each of Object.values(value)) look(each);
  };
  for (const token of tokens) {
    if (token.type !== "text") {
      for (const part of Object.values(token)) look(part);
      continue;
    }
    // Only "(@" and "({" start code in quotes.
    const from = token.value.search(/\([@{]/);
    if (from < 0 || !/\bof\b/i.test(token.value)) continue;
    const code = lexScript(splat, token.value.slice(from)).tokens.filter(
      (each): each is PhraseToken =>
        each.type !== "newline" &&
        each.type !== "end-of-script" &&
        each.type !== "broken",
    );
    yield* groupsOf(splat, phraseTokens(splat, code), within ?? token);
  }
  for (const each of inside)
    yield* groupsOf(splat, phraseTokens(splat, each), within);
}

const isTokens = (value: unknown[]): value is PhraseToken[] =>
  value.length > 0 &&
  value.every(
    (each) =>
      typeof each === "object" &&
      each !== null &&
      "type" in each &&
      "start" in each,
  );
