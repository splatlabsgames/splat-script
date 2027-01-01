/**
 * Tips on paths in quoted words with no brackets around them: "Hi @baker.name"
 * shows all of @baker, and then ".name". A dot there is most often only the
 * end of a sentence, so what the @variable holds decides.
 */
import type { SplatScript } from "../language";
import { commentStart, scriptQuotedParts } from "../lexer";
import { type ScriptProblem, scriptSaid } from "../problems";
import type { ScriptType } from "../types";

/**
 * In quoted words: a character kept by a "\", the bracket code starts with,
 * or a path and what is in front of it.
 */
const IN_WORDS =
  /\\.|\((?=[@{])|((?:shared|message)\s+)?((?:\{[^}]*\}(?:'s)?\s*)?@([a-z0-9_]+))((?:\.@?[a-z0-9_]+)+)/gi;

/** Where the bracket that opens at `open` closes, or the end. */
function closing(text: string, open: number): number {
  let level = 0;
  for (let index = open; index < text.length; index += 1) {
    if (text[index] === "(") level += 1;
    else if (text[index] === ")" && --level === 0) return index;
  }
  return text.length;
}

/** Whether ".hello" after a @variable of this type looks inside it. */
function looksInside(type: ScriptType | undefined, steps: string): boolean {
  if (type === "record") return true;
  // Not known, or read from a file: "@name.json" is a file's name.
  if (type === undefined || type === "mixed")
    return !/\.(json|txt)$/i.test(steps);
  // A place in a list. ("I like @pets.And you?" only ends a sentence.)
  return typeof type === "object" && "list" in type && /^\.[\d@]/.test(steps);
}

export function quotedPathTips(
  splat: SplatScript,
  lines: readonly string[],
  typeOf: (name: string) => ScriptType | undefined,
): ScriptProblem[] {
  return lines.flatMap((line, at) => {
    if (!line.includes("@") || !line.includes('"')) return [];
    const comment = commentStart(line);
    const written = comment < 0 ? line : line.slice(0, comment);
    // The name of a message or a library isn't filled in.
    if (/^\s*(when|import)\b/i.test(written)) return [];
    const tips: ScriptProblem[] = [];
    let from = 0;
    for (const { quoted, text } of scriptQuotedParts(written)) {
      const partStart = from;
      from += text.length;
      if (!quoted) continue;
      IN_WORDS.lastIndex = 0;
      for (let found; (found = IN_WORDS.exec(text));) {
        const [all, lead, variable, name, steps] = found;
        if (all === "(") IN_WORDS.lastIndex = closing(text, found.index);
        // A shared one, and what a message brought, can't go in brackets.
        if (variable === undefined || lead !== undefined) continue;
        // "bob@splatlabs.games".
        if (/\w/.test(text[found.index - 1] ?? "")) continue;
        const type = variable.startsWith("{")
          ? undefined
          : typeOf(name!.toLowerCase());
        if (!looksInside(type, steps!)) continue;
        const start = partStart + found.index;
        const end = start + all.length;
        tips.push({
          line: at + 1,
          start,
          end,
          severity: "tip",
          ...scriptSaid(splat, "words.path-plain", {
            path: all,
            variable,
            rest: steps!,
          }),
          suggestion:
            `${line.slice(0, start)}(${all})${line.slice(end)}`.trim(),
        });
      }
    }
    return tips;
  });
}
