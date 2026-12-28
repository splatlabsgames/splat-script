/**
 * Wordings a game's scripts no longer have. A line that still writes one
 * gets a red note with the new wording, and a one-click fix. The language
 * has one of its own: "isn't" and "hasn't", where "not" now goes in
 * front of the check.
 */
import { readScriptCondition } from "./conditions";
import { groupLines } from "./lines";
import type { SplatScript } from "./language";
import { commentStart, lexScript, scriptQuotedParts } from "./lexer";
import { type ScriptProblem, scriptSaid } from "./problems";
import { type OwnerTest, type ScriptOwner, scriptOwnerIs } from "./words";

/** One wording a game no longer has. */
export type RetiredWording = {
  /** The old wording, anywhere on the line outside quotes. */
  old: RegExp;
  /**
   * The new wording, from the old one's match (on the line with its quoted
   * words blanked out) and the old wording as written.
   */
  now: (match: RegExpExecArray, written: string) => string;
  /** Only in the scripts of an owner any one of these picks out. Absent: everyone's. */
  owners?: readonly OwnerTest[];
};

/**
 * A game's retired wordings, in the order they are looked for: a line gets
 * the first one it writes.
 */
export type RetiredWords = {
  wordings: readonly RetiredWording[];
  /**
   * A line that says more some other way (another note of the game's):
   * no retired wording is looked for on it.
   */
  skips?(code: string, owner: ScriptOwner): boolean;
};

/** "isn't" and "hasn't": "not" goes in front of the check instead. */
const NOT_IN_FRONT = /\b(is|has)n'?t\b/i;

/** Where the check holding `at` starts: after "if", "and" or "or". */
function checkStart(code: string, at: number): number | undefined {
  let start: number | undefined;
  for (const match of code.slice(0, at).matchAll(/\b(if|and|or)\s+/gi))
    start = match.index + match[0].length;
  return start;
}

/** The line with quoted words blanked out, so they are never matched. */
function unquoted(code: string): string {
  return scriptQuotedParts(code)
    .map((part) => (part.quoted ? " ".repeat(part.text.length) : part.text))
    .join("");
}

/** A red note on each line that writes a retired wording (its first). */
export function retiredWordProblems(
  splat: SplatScript,
  lines: readonly string[],
  owner?: ScriptOwner,
): ScriptProblem[] {
  const retired = splat.vocabulary.hooks?.retired;
  const problems: ScriptProblem[] = [];
  lines.forEach((written, index) => {
    const comment = commentStart(written);
    const code = comment < 0 ? written : written.slice(0, comment);
    const plain = unquoted(code);
    const indent = written.length - written.trimStart().length;
    const fixed = (start: number, end: number, better: string) =>
      (code.slice(0, start) + better + code.slice(end)).slice(indent).trimEnd();

    if (owner && retired?.skips?.(code, owner)) return;
    for (const wording of retired?.wordings ?? []) {
      if (
        wording.owners &&
        !(owner && wording.owners.some((test) => scriptOwnerIs(owner, test)))
      )
        continue;
      const match = wording.old.exec(plain);
      if (!match) continue;
      const start = match.index;
      const end = start + match[0].length;
      const old = code.slice(start, end).trimEnd();
      // Blanking quotes keeps the case, so IDs read as written.
      const now = wording.now(match, old);
      problems.push({
        line: index + 1,
        start,
        end,
        severity: "error",
        ...scriptSaid(splat, "retired.now-says", { now, old }),
        suggestion: fixed(start, end, now),
      });
      return;
    }

    const match = NOT_IN_FRONT.exec(plain);
    if (!match) return;
    const start = match.index;
    const end = start + match[0].length;
    let verb = match[1]!.toLowerCase();
    const at = checkStart(plain, start);
    const said = scriptSaid(splat, "retired.not-in-front", {
      old: code.slice(start, end),
    });
    if (at === undefined) {
      problems.push({
        line: index + 1,
        start,
        end,
        severity: "error",
        ...said,
      });
      return;
    }
    // Value equality uses a symbol; registered predicates keep their verb.
    const left = lexScript(splat, code.slice(at, start))
      .tokens.slice()
      .reverse()
      .find(
        (token) => token.type !== "newline" && token.type !== "end-of-script",
      );
    // Some game properties (for example an entity's health) are read by
    // condition hooks rather than folded into one value token by the lexer.
    const equality = "if " + code.slice(at, start) + "==" + code.slice(end);
    const equalityLexed = lexScript(splat, equality);
    const equalityTokens =
      groupLines(
        splat,
        equalityLexed.tokens,
        equalityLexed.lines,
      )[0]?.tokens.slice(1) ?? [];
    const readsAsEquality =
      owner &&
      readScriptCondition(
        splat,
        equalityTokens,
        { text: equality, start: 0, end: equality.length, number: index + 1 },
        owner,
        [],
      ) !== null;
    if (
      verb === "is" &&
      left &&
      (["variable", "math", "number", "text"].includes(left.type) ||
        readsAsEquality) &&
      !/^\s+(?:in|empty)\b/i.test(code.slice(end))
    )
      verb = "==";
    // Already "not … isn't": the two cancel out.
    const doubled = /^not\s+/i.exec(code.slice(at));
    const lead = doubled
      ? code.slice(0, at) + code.slice(at + doubled[0].length, start)
      : `${code.slice(0, at)}not ${code.slice(at, start)}`;
    problems.push({
      line: index + 1,
      start,
      end,
      severity: "error",
      ...said,
      suggestion: (lead + verb + code.slice(end)).slice(indent).trimEnd(),
    });
  });
  return problems;
}
