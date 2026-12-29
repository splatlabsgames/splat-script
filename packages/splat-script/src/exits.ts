/**
 * `exit "Goodbye!"`: a script ending the game, a feature a host turns on.
 * Where it is on, `exit` is a step like any other (core-words.ts). Where it
 * is off, this file finds the lines, each of which stops the game: one that
 * was left out could let a game go on without what it needs.
 */
import type { SplatScript } from "./language";
import { firstWord, type ScriptLine } from "./lines";
import { readScriptTree, scriptTreeLines } from "./tree";

/** What a game ends with, when a script ends it with `exit`. */
export type ScriptEnding = {
  /** The words it was given, their @variables filled in. */
  words?: string;
  /** 0 when all went well: a whole number within SCRIPT_EXIT_CODES. */
  code: number;
};

/** The codes a game can end with. */
export const SCRIPT_EXIT_CODES = { min: -1, max: 255 } as const;

/** A function called "exit", which a game without the feature may have. */
const OWN_EXIT = /^[ \t]*(?:secret\s+)?learn\s+(?:to\s+)?exit(?![^\S\n]+\w)/im;

/**
 * Whether a line is an `exit`, in a game that has it turned off. Only what
 * could be nothing else is: "exit" may also start a function's name.
 */
export function isExitOff(splat: SplatScript, line: ScriptLine): boolean {
  if (splat.features.has("exit") || line.broken || firstWord(line) !== "exit")
    return false;
  const next = line.tokens[1];
  return (
    next === undefined ||
    next.type === "text" ||
    next.type === "number" ||
    next.type === "variable"
  );
}

/** A script's `exit` lines, in a game that has it turned off. */
export function exitsOff(splat: SplatScript, source: string): ScriptLine[] {
  // Most scripts have none, and one that is too long is never read.
  if (splat.features.has("exit") || !/\bexit\b/i.test(source)) return [];
  if (source.length > splat.limits.characters) return [];
  const own = OWN_EXIT.test(source);
  const found: ScriptLine[] = [];
  for (const node of readScriptTree(splat, source).body) {
    if (node.kind === "note") continue;
    for (const { read, cut } of scriptTreeLines([node]))
      if (!cut && isExitOff(splat, read) && !(own && read.tokens.length === 1))
        found.push(read);
  }
  return found;
}
