import type {
  ScriptOwner,
  ScriptProblem,
  ScriptSources,
  SplatScript,
} from "@splatlabsgames/splat-script";

import { ANYONE, ownersOf, plainLineEnds } from "./language";

/** A problem as the editor shows it: its line counted from 0. */
export type FileProblem = {
  line: number;
  start: number;
  end: number;
  severity: ScriptProblem["severity"];
  code: string;
  message: string;
};

/** Problems that go by what only the game knows: its art, its families. */
const GAME_KNOWS: ReadonlySet<string> = new Set([
  "splat-labs/pose-none",
  "family.none-yet",
]);

/**
 * The problems in a script, whoever's it is. A file doesn't say whose, and
 * "I see the {Hero}" is right for an enemy and wrong for a villager. So a line
 * has a problem only when it has one for every kind of owner.
 */
export function fileProblems(
  splat: SplatScript,
  text: string,
  sources?: ScriptSources,
): FileProblem[] {
  const source = plainLineEnds(text);
  const read = (owner: ScriptOwner) =>
    splat
      .parse(source, { owner, sources })
      .problems.filter((each) => !GAME_KNOWS.has(each.code ?? ""));

  const readings = [read(ANYONE)];
  let lines = new Set(readings[0]!.map(lineKey));
  for (const owner of ownersOf(splat)) {
    if (!lines.size) return [];
    const problems = read(owner);
    readings.push(problems);
    // A line that is worse for this owner is no better for it.
    const also = new Set(problems.flatMap(lineKeysUpTo));
    lines = new Set([...lines].filter((key) => also.has(key)));
  }

  const written = source.split("\n");
  return [...lines]
    .flatMap((key) => agreed(readings, key))
    .map((problem) => shown(problem, written))
    .sort((a, b) => a.line - b.line || a.start - b.start);
}

/** Its line, and how bad it is: what readings are compared by. */
function lineKey(problem: ScriptProblem): string {
  return `${problem.severity} ${problem.line}`;
}

/** From the mildest. */
const SEVERITIES = ["tip", "warning", "error"] as const;

/** The key of its line as bad as it is, and each milder one. */
function lineKeysUpTo(problem: ScriptProblem): string[] {
  return SEVERITIES.slice(0, SEVERITIES.indexOf(problem.severity) + 1).map(
    (severity) => lineKey({ ...problem, severity }),
  );
}

/**
 * What to say about a line that every reading has a problem with: the
 * problems of all that have one as bad, or else the one most of them have.
 */
function agreed(
  readings: readonly (readonly ScriptProblem[])[],
  key: string,
): ScriptProblem[] {
  const codes = new Map<string, { count: number; problems: ScriptProblem[] }>();
  let having = 0;
  for (const reading of readings) {
    const here = new Map<string, ScriptProblem[]>();
    for (const problem of reading) {
      if (lineKey(problem) !== key) continue;
      const code = problem.code ?? "";
      here.set(code, [...(here.get(code) ?? []), problem]);
    }
    if (here.size) having += 1;
    for (const [code, problems] of here) {
      const known = codes.get(code);
      if (known) known.count += 1;
      else codes.set(code, { count: 1, problems });
    }
  }
  const all = [...codes.values()];
  const shared = all.filter((each) => each.count === having);
  if (shared.length) return shared.flatMap((each) => each.problems);
  const most = Math.max(...all.map((each) => each.count));
  return all.find((each) => each.count === most)?.problems ?? [];
}

function shown(problem: ScriptProblem, lines: readonly string[]): FileProblem {
  // One about the whole script can be on a line past the last.
  const line = Math.min(Math.max(problem.line, 1), lines.length) - 1;
  const text = lines[line]!;
  let start = Math.min(problem.start, text.length);
  let end = Math.min(problem.end, text.length);
  if (end <= start) {
    // Nothing to underline there: the whole line, without its indent.
    start = text.length - text.trimStart().length;
    end = text.length;
  }
  return {
    line,
    start,
    end,
    severity: problem.severity,
    code: problem.code ?? "",
    message: problem.message,
  };
}
