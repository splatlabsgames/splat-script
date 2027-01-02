/**
 * Takes the lines with red notes out of a read script, so they never run.
 * A "my" line with several settings is the one exception: a red note on
 * one of its settings leaves out only that setting.
 */
import type { ScriptLinePart, ScriptStatement } from "./ast";
import type { ScriptLine } from "./lines";
import type { ScriptProblem } from "./problems";
import { scriptLineParts } from "./read/statement-helpers";

/** What doesn't run: whole lines, and single settings of "my" lines. */
export type ScriptRedLines = {
  /** Each as the line its step starts on (a step carried on is one step). */
  lines: ReadonlySet<number>;
  /** The red notes on one setting of a "my" line, by the line it starts on. */
  parts: ReadonlyMap<number, readonly ScriptProblem[]>;
};

/** Whether a note is about this part of a line, all of it inside it. */
function within(problem: ScriptProblem, part: ScriptLinePart): boolean {
  return (
    problem.line === part.line &&
    problem.start >= part.start &&
    problem.end <= part.end
  );
}

/**
 * The lines with a red note: none of them runs. On a "my" line with
 * several settings, a red note inside one setting is that setting's alone.
 */
export function redLines(
  problems: readonly ScriptProblem[],
  lines: readonly ScriptLine[],
): ScriptRedLines {
  const red = new Set<number>();
  const parts = new Map<number, ScriptProblem[]>();
  if (!problems.some((problem) => problem.severity === "error"))
    return { lines: red, parts };
  const startOf = new Map<number, number>();
  const lineParts = new Map<number, ScriptLinePart[]>();
  for (const line of lines) {
    for (const number of Object.keys(line.continued ?? {}))
      startOf.set(Number(number), line.number);
    const its = scriptLineParts(line);
    if (its.length) lineParts.set(line.number, its);
  }
  for (const problem of problems) {
    if (problem.severity !== "error") continue;
    const line = startOf.get(problem.line) ?? problem.line;
    if (lineParts.get(line)?.some((part) => within(problem, part)))
      parts.set(line, [...(parts.get(line) ?? []), problem]);
    else red.add(line);
  }
  return { lines: red, parts };
}

/** Whether a step runs: its line has no red note, nor has its setting. */
export function runsDespiteRed(
  statement: Pick<ScriptStatement, "line"> & { part?: ScriptLinePart },
  red: ScriptRedLines,
): boolean {
  if (red.lines.has(statement.line)) return false;
  const { part } = statement;
  return !part || !red.parts.get(statement.line)?.some((p) => within(p, part));
}

/**
 * Steps with their red lines taken out, as the help promises: a red step
 * doesn't run, all of it, except a "my" line's setting, which goes on its
 * own. A red "if" or "repeat" line takes its steps with it; a red "else
 * if" only its own branch.
 */
export function withoutRedLines(
  body: ScriptStatement[],
  red: ScriptRedLines,
): ScriptStatement[] {
  if (red.lines.size === 0 && red.parts.size === 0) return body;
  return body.flatMap((statement): ScriptStatement[] => {
    if (!runsDespiteRed(statement, red)) return [];
    if (statement.type === "repeat")
      return [{ ...statement, body: withoutRedLines(statement.body, red) }];
    if (statement.type === "if")
      return [
        {
          ...statement,
          branches: statement.branches
            .filter((branch) => !red.lines.has(branch.line))
            .map((branch) => ({
              ...branch,
              body: withoutRedLines(branch.body, red),
            })),
          ...(statement.otherwise
            ? { otherwise: withoutRedLines(statement.otherwise, red) }
            : {}),
        },
      ];
    return [statement];
  });
}
