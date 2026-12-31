import {
  readPropertyVariable,
  readScriptTree,
  SCRIPT_FILTERS,
  scriptBuiltinNamed,
  scriptFilterNamed,
  scriptChecksFor,
  scriptListedWords,
  scriptPhraseTrace,
  SKIPPED_WORDS,
  type CheckDef,
  type PhraseToken,
  type ScriptLine,
  type ScriptSources,
  type SplatScript,
  type WordDef,
} from "@splatlabsgames/splat-script";

import { ANYONE, functionsOf, plainLineEnds } from "./language";
import { SHAPES } from "./shapes";
import {
  builtinHelp,
  functionHelp,
  lineShape,
  lineTokens,
  shapeHelp,
  wordHelp,
  type Help,
} from "./words";

/** Help for a part of a line: its letters from `start` to `end`. */
export type HoverHelp = { start: number; end: number; help: Help[] };

/** Help for what is at a place in a script: its line and letter, from 0. */
export function hoverAt(
  splat: SplatScript,
  text: string,
  line: number,
  character: number,
  sources?: ScriptSources,
): HoverHelp | undefined {
  const source = plainLineEnds(text);
  // Splat Script skips "the" and "a", so they are part of what they are before.
  const written = source.split("\n")[line] ?? "";
  for (const { 0: words, index } of written.matchAll(/\b(?:the|an?)\s+/gi)) {
    if (character < index || character >= index + words.length) continue;
    const next = readAt(splat, source, line, index + words.length, sources);
    return next && { ...next, start: Math.min(next.start, index) };
  }
  return readAt(splat, source, line, character, sources);
}

function readAt(
  splat: SplatScript,
  source: string,
  line: number,
  character: number,
  sources: ScriptSources | undefined,
): HoverHelp | undefined {
  const tree = readScriptTree(splat, source);
  const read = tree.lines.find(
    (each) =>
      each.number === line + 1 ||
      each.tokens.some((token) => token.line === line + 1),
  );
  if (!read) return undefined;
  const at = { line: line + 1, character };

  // "log" in front of a line isn't one of its tokens.
  if (
    read.logged &&
    read.number === at.line &&
    character >= read.loggedAt! &&
    character < read.text.start
  ) {
    const lead = source.split("\n")[line]!.slice(read.loggedAt);
    const said = /^\w+/.exec(lead)![0];
    const words = scriptListedWords(splat).filter((word) =>
      word.example.startsWith("log "),
    );
    const end = read.loggedAt! + said.length;
    return character <= end && words.length
      ? {
          start: read.loggedAt!,
          end,
          help: words.map((word) => wordHelp(splat, word)),
        }
      : undefined;
  }

  const { tokens } = read;
  if (!tokens.some((token) => holds(token, at))) {
    // Between two tokens is still in the line, but a comment isn't.
    const here = tokens.filter((token) => token.line === at.line);
    if (
      !here.length ||
      character < here[0]!.start ||
      character > here.at(-1)!.end
    )
      return undefined;
  }
  return (
    builtinAt(tokens, at) ??
    functionAt(splat, source, tokens, at, sources) ??
    shapeAt(tokens, at) ??
    checkAt(splat, tokens, at) ??
    wordAt(splat, read, at)
  );
}

type At = { line: number; character: number };

function holds(token: PhraseToken, { line, character }: At): boolean {
  return (
    token.line === line && character >= token.start && character <= token.end
  );
}

function wordOf(token: PhraseToken | undefined): string | undefined {
  return token?.type === "word" ? token.value : undefined;
}

/** The part of a line some tokens are, when the pointer is on it. */
function partAt(
  tokens: readonly PhraseToken[],
  at: At,
  help: Help[],
): HoverHelp | undefined {
  const here = tokens.filter((token) => token.line === at.line);
  if (!here.length || !help.length) return undefined;
  const start = here[0]!.start;
  const end = here.at(-1)!.end;
  return at.character >= start && at.character <= end
    ? { start, end, help }
    : undefined;
}

/** A line's tokens, and those of each part of it in brackets. */
function* runs(
  tokens: readonly PhraseToken[],
): Generator<readonly PhraseToken[]> {
  yield tokens;
  for (const token of tokens)
    if (token.type === "group") yield* runs(token.tokens as PhraseToken[]);
}

/** One of Splat Script's own functions: "the date", "then upper case". */
function builtinAt(
  tokens: readonly PhraseToken[],
  at: At,
): HoverHelp | undefined {
  for (const run of runs(tokens))
    for (const [index, token] of run.entries()) {
      if (token.type !== "word") continue;
      const word = scriptBuiltinNamed(run.slice(index), true);
      if (word) {
        const length = word.words.filter(
          (each) => !SKIPPED_WORDS.has(each),
        ).length;
        const found = partAt(run.slice(index, index + length), at, [
          builtinHelp(word),
        ]);
        if (found) return found;
      }
      if (token.value !== "then") continue;
      for (const length of [2, 1]) {
        const named = run.slice(index + 1, index + 1 + length);
        const id = scriptFilterNamed(named);
        const filter = SCRIPT_FILTERS.find((each) => each.id === id);
        const found = filter && partAt(named, at, [builtinHelp(filter)]);
        if (found) return found;
      }
    }
  return undefined;
}

/** A call to one of the script's functions, or its "learn" line. */
function functionAt(
  splat: SplatScript,
  source: string,
  tokens: readonly PhraseToken[],
  at: At,
  sources: ScriptSources | undefined,
): HoverHelp | undefined {
  // The one with the most words first: "go home" is not "go".
  const functions = functionsOf(splat, source, sources)
    .map((known) => ({ known, words: known.name.split(" ") }))
    .sort((a, b) => b.words.length - a.words.length);
  if (!functions.length) return undefined;
  for (const run of runs(tokens))
    for (const [index, token] of run.entries()) {
      if (token.type !== "word") continue;
      const before = run[index - 1];
      const starts =
        !before ||
        before.type === "id" ||
        // "=" is read as "is".
        ["is", "back", "learn", "to", "then"].includes(wordOf(before) ?? "");
      if (!starts) continue;
      const lead = wordOf(before) === "then" ? ["filter"] : [];
      const found = functions.find(
        ({ words }) =>
          [...lead, ...run.slice(index).map(wordOf)]
            .slice(0, words.length)
            .every((word, each) => word === words[each]) &&
          lead.length + run.length - index >= words.length,
      );
      const part =
        found &&
        partAt(run.slice(index, index + found.words.length - lead.length), at, [
          functionHelp(found.known),
        ]);
      if (part) return part;
    }
  return undefined;
}

/** The first words of a line that gives the script its shape: "repeat until". */
function shapeAt(
  tokens: readonly PhraseToken[],
  at: At,
): HoverHelp | undefined {
  const lead = wordOf(tokens[0]) === "secret" ? 1 : 0;
  // The longest first: "repeat until" is before "repeat".
  const shape = SHAPES.find((each) =>
    each.words
      .split(" ")
      .every((word, index) => wordOf(tokens[lead + index]) === word),
  );
  return (
    shape &&
    partAt(tokens.slice(0, lead + shape.words.split(" ").length), at, [
      shapeHelp(shape),
    ])
  );
}

/** One check of a line that asks some: "if @count > 3 and the {Hero} is near". */
function checkAt(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
  at: At,
): HoverHelp | undefined {
  const first = tokens.findIndex((token) => {
    const word = wordOf(token);
    return word === "if" || word === "until" || word === "whether";
  });
  const from =
    first >= 0 ? first + 1 : wordOf(tokens[0]) === "when" ? 1 : undefined;
  if (from === undefined) return undefined;
  const parts: PhraseToken[][] = [[]];
  for (const token of tokens.slice(from)) {
    const word = wordOf(token);
    if (word === "and" || word === "or") parts.push([]);
    else if (word !== "not" || parts.at(-1)!.length) parts.at(-1)!.push(token);
  }
  const known = scriptChecksFor(splat, ANYONE).map((check) => ({
    check,
    shape: checkShape(splat, check),
  }));
  for (const part of parts) {
    const shape = lineShape(part);
    const same = known.filter(
      (each) => each.shape.join("|") === shape.join("|"),
    );
    // "@count > 3" for "@answer == yes": the same but for what it is
    // compared with.
    const upTo = shape.indexOf("compares") + 1;
    const like = known.find(
      (each) =>
        upTo > 0 &&
        !each.shape.includes("word and") &&
        each.shape.slice(0, upTo).join("|") === shape.slice(0, upTo).join("|"),
    );
    const found = partAt(
      part,
      at,
      (same.length ? same : like ? [like] : []).map(({ check }) =>
        wordHelp(splat, check),
      ),
    );
    if (found) return found;
  }
  return undefined;
}

function checkShape(splat: SplatScript, check: CheckDef): string[] {
  return splat.kept(`vscode check ${check.id}`, () =>
    lineShape(
      lineTokens(splat, `if ${check.example.replace(/^if\s+/i, "")}`),
    ).slice(1),
  );
}

/** The game's word a line says: "chase the {Hero} for 2 seconds". */
function wordAt(
  splat: SplatScript,
  read: ScriptLine,
  at: At,
): HoverHelp | undefined {
  const { tokens } = read;
  const event = ["when", "every", "after", "before"].includes(
    wordOf(tokens[0]) ?? "",
  );
  const kinds = event
    ? (["event"] as const)
    : (["mode", "step", "look", "remember"] as const);
  const fits = (word: WordDef) =>
    (kinds as readonly string[]).includes(word.kind);
  const listed = scriptListedWords(splat).filter(fits);
  // "{Baker} jump": what the Baker is told is a line of its own.
  for (const said of tokens[0]?.type === "id"
    ? [tokens, tokens.slice(1)]
    : [tokens]) {
    // "my row = 4" would be traced as "@count = 0": both are values.
    const [first] = said;
    const property =
      first?.type === "variable" && readPropertyVariable(first.value);
    const traced = property
      ? undefined
      : scriptPhraseTrace(splat, said, kinds)?.word;
    const word = traced ?? wordLike(splat, said, listed);
    if (!word) continue;
    // Two kinds of owner can have a word each for the same line.
    const same = listed.filter(
      (each) =>
        each.id === word.id ||
        each.patterns.some((pattern) => word.patterns.includes(pattern)),
    );
    return partAt(
      said,
      at,
      (same.length ? same : [word]).map((each) => wordHelp(splat, each)),
    );
  }
  return undefined;
}

/**
 * The word a line is like, for one that Splat Script or the game reads by
 * itself and no pattern fits: the word whose example has the same shape, or
 * else starts with the same words.
 */
function wordLike(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
  words: readonly WordDef[],
): WordDef | undefined {
  const shape = lineShape(tokens);
  let best: { word: WordDef; length: number } | undefined;
  for (const word of words) {
    const wanted = exampleShape(splat, word);
    if (wanted.join("|") === shape.join("|")) return word;
    const other = wanted.findIndex((each) => !/^(?:word|property) /.test(each));
    const length = other < 0 ? wanted.length : other;
    if (
      length > (best?.length ?? 0) &&
      wanted.slice(0, length).every((each, index) => each === shape[index])
    )
      best = { word, length };
  }
  return best?.word;
}

function exampleShape(splat: SplatScript, word: WordDef): string[] {
  return splat.kept(`vscode shape ${word.id}`, () =>
    lineShape(lineTokens(splat, word.example)),
  );
}
