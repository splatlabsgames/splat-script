import type {
  ScriptOwner,
  ScriptProblem,
  ScriptSources,
  SplatScript,
} from "@splatlabsgames/splat-script";

import { type Family, familyNamed } from "./families";
import { ANYONE, ownersOf, plainLineEnds } from "./language";
import {
  NOT_KNOWING,
  placeWritten,
  saidOfProperties,
  type Swap,
  swapped,
  waysToSwap,
} from "./properties";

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

/** Problems that go by the rules of its family, when that wasn't found. */
const FAMILY_KNOWS: ReadonlySet<string> = new Set([
  "spy.no-rule",
  "do.no-rule",
]);

/** Problems with whose script it is, like "word.wrong-owner". */
const OF_OWNER = /[.-]owner$/;

/** Problems a line only has for how a property was swapped (see properties.ts). */
const OF_SWAPPING: ReadonlySet<string> = new Set([
  "splat-labs/my-variable-top",
  "step.outside-rule",
  "word.wrong-owner",
]);

/**
 * The problems in a script. A property the words don't have isn't one, as which
 * there are is up to the game (see properties.ts).
 */
export function fileProblems(
  splat: SplatScript,
  text: string,
  sources?: ScriptSources,
  family?: Family,
): FileProblem[] {
  const source = plainLineEnds(text);
  const lost = !family && familyNamed(splat, source) !== undefined;
  const check = (written: string) =>
    anyonesProblems(splat, written, sources, family).filter(
      ({ code }) => !lost || !FAMILY_KNOWS.has(code),
    );
  const problems = check(source);
  const lines = source.split("\n");

  let made = 0;
  const variable = () => {
    do made += 1;
    while (source.includes(`@property_${made}`));
    return `@property_${made}`;
  };
  const ways = new Map<number, Swap[][]>();
  for (const { line, severity, code } of problems) {
    if (severity !== "error" || !NOT_KNOWING.has(code) || ways.has(line))
      continue;
    const found = waysToSwap(lines[line]!, variable);
    if (found.length) ways.set(line, found);
  }
  if (!ways.size) return problems;

  const read = (swaps: ReadonlyMap<number, Swap[]>) =>
    check(
      lines.map((line, at) => swapped(line, swaps.get(at) ?? [])).join("\n"),
    );
  /** The lines that were only wrong for their properties. */
  const right = new Map<number, Swap[]>();
  /** Those with something else wrong, which is what to say. */
  const wrong = new Map<number, Swap[]>();
  const most = Math.max(...[...ways.values()].map((each) => each.length));
  for (let way = 0; way < most; way += 1) {
    const tried = new Map(
      [...ways].flatMap(([line, each]) =>
        !right.has(line) && each[way] ? [[line, each[way]] as const] : [],
      ),
    );
    if (!tried.size) continue;
    const errors = read(new Map([...right, ...tried])).filter(
      (each) => each.severity === "error",
    );
    for (const [line, swaps] of tried) {
      const here = errors.filter((each) => each.line === line);
      if (!here.length) right.set(line, swaps);
      else if (
        !wrong.has(line) &&
        !here.some(({ code }) => OF_SWAPPING.has(code))
      )
        wrong.set(line, swaps);
    }
  }

  const swaps = new Map([...wrong, ...right]);
  if (!swaps.size) return problems;
  return read(swaps).flatMap((problem) => {
    const here = swaps.get(problem.line) ?? [];
    // What is only said of the @variable, such as that nothing keeps it.
    if (
      problem.severity !== "error" &&
      here.some(({ variable }) => problem.message.includes(variable))
    )
      return [];
    return {
      ...problem,
      start: placeWritten(problem.start, here, false),
      end: placeWritten(problem.end, here, true),
      message: saidOfProperties(problem.message, here),
    };
  });
}

/**
 * The problems in a script, whoever's it is. A file doesn't say whose, and
 * "I see the {Hero}" is right for an enemy and wrong for a villager. So a line
 * has a problem only when it has one for every kind of owner.
 */
function anyonesProblems(
  splat: SplatScript,
  source: string,
  sources?: ScriptSources,
  family?: Family,
): FileProblem[] {
  const read = (owner: ScriptOwner) =>
    splat
      .parse(source, {
        owner,
        sources,
        ...(family ? { scopes: { family } } : {}),
      })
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
 * problems of all that have one as bad, or else the one most of them have. That
 * it is for another's script is only said when that is all there is to say, as
 * this may be that script.
 */
function agreed(
  readings: readonly (readonly ScriptProblem[])[],
  key: string,
): ScriptProblem[] {
  const onLine = readings.map((reading) =>
    reading.filter((problem) => lineKey(problem) === key),
  );
  const ofLine = onLine.map((reading) =>
    reading.filter((problem) => !OF_OWNER.test(problem.code ?? "")),
  );
  const told = ofLine.some((reading) => reading.length) ? ofLine : onLine;
  const codes = new Map<string, { count: number; problems: ScriptProblem[] }>();
  let having = 0;
  for (const reading of told) {
    const here = new Map<string, ScriptProblem[]>();
    for (const problem of reading) {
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
