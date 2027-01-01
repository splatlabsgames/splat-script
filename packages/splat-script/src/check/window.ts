/**
 * What reading a whole script finds out about the game's window (the words
 * are in ../window.ts): lines that name it in a game that has it turned
 * off, and a layout that isn't written where a game can read it.
 */
import type { ParsedScript } from "../ast";
import type { SplatScript } from "../language";
import type { ScriptLine } from "../lines";
import { type ScriptProblem, scriptSaid } from "../problems";
import type { ReviewHook, ScriptReview } from "../reading";
import { readScriptTree, scriptTreeLines } from "../tree";
import {
  isWindowLayoutWord,
  namesWindowSetting,
  scriptWindowOf,
  WINDOW_LAYOUT,
  windowPictureNamed,
  windowWritten,
} from "../window";
import { eachScriptStatement } from "./steps";

/**
 * A script's lines that change the window by its name, in a game that has
 * the feature turned off. Only what could be nothing else is found: a game
 * with a `{Window}` of its own has none.
 */
export function windowsOff(splat: SplatScript, source: string): ScriptLine[] {
  // Most scripts name no window, and one that is too long is never read.
  if (!/\{\s*window\s*\}/i.test(source) || splat.features.has("window"))
    return [];
  if (source.length > splat.limits.characters) return [];
  const taken = (splat.vocabulary.entities ?? []).some(({ id, also = [] }) =>
    [id, ...also].some((each) => each.trim().toLowerCase() === "window"),
  );
  if (taken) return [];
  const found: ScriptLine[] = [];
  for (const node of readScriptTree(splat, source).body) {
    if (node.kind === "note") continue;
    for (const { read, cut } of scriptTreeLines([node]))
      if (!cut && !read.broken && namesWindowSetting(read)) found.push(read);
  }
  return found;
}

/**
 * The layout is the window's for the whole game, and a game reads it before
 * it starts: so each part is written out, at the top of the script.
 */
function layoutProblems({
  splat,
  lines,
  setup,
  everyBody,
}: ScriptReview): ScriptProblem[] {
  const problems: ScriptProblem[] = [];
  const wrong = (
    line: number,
    code: string,
    data: Record<string, string | number>,
  ) => {
    const read = lines.find((each) => each.number === line);
    problems.push({
      line,
      start: read?.text.start ?? 0,
      end: read?.text.end ?? 0,
      severity: "error",
      ...scriptSaid(splat, code, data),
    });
  };
  for (const command of setup) {
    if (!isWindowLayoutWord(command.word)) continue;
    const { said, slot, example } = WINDOW_LAYOUT[command.word];
    // (Words that name no perspective have their own note.)
    if (
      command.args[slot] !== undefined &&
      windowWritten(command, slot) === undefined
    )
      wrong(command.line, "window.written-out", { said, example });
  }
  for (const { body } of everyBody)
    eachScriptStatement(body, (statement) => {
      if (statement.type === "command" && isWindowLayoutWord(statement.word))
        wrong(statement.line, "window.at-top", {
          said: WINDOW_LAYOUT[statement.word].said,
        });
    });
  return problems;
}

/** The language's own checks on a script, in a game with a window. */
export function windowReview(splat: SplatScript): readonly ReviewHook[] {
  return scriptWindowOf(splat)
    ? splat.kept("window-review", () => [{ check: layoutProblems }])
    : [];
}

/**
 * Every picture a script gives a thing, at its top, in its rules and in its
 * functions, each once and in the order they are written. A game can have
 * them all ready before it starts: a picture is always written out.
 * `parsed` is the script as its owner's (SplatScript.parse).
 */
export function scriptWindowPictures({
  setup,
  rules,
  words,
}: Pick<ParsedScript, "setup" | "rules" | "words">): string[] {
  const found = new Set<string>();
  for (const body of [setup, ...[...rules, ...words].map(({ body }) => body)])
    eachScriptStatement(body, (statement) => {
      if (statement.type !== "command") return;
      const name = windowPictureNamed(statement);
      if (name !== undefined) found.add(name);
    });
  return [...found];
}
