/**
 * Checks on a script's values once it's read: math in the wrong place,
 * and @variables that look misspelt.
 */
import type {
  ScriptCommand,
  ScriptOwnWord,
  ScriptRule,
  ScriptStatement,
} from "../ast";
import { type ScriptCondition, scriptCoreCheck } from "../conditions";
import { variableOfScriptId } from "../ids";
import type { SplatScript } from "../language";
import {
  readPropertyVariable,
  scriptVariableShown,
  SHARED_VARIABLE,
} from "../lexer";
import { firstWord, isEventLine, isWordToken, type ScriptLine } from "../lines";
import {
  isScriptCallGroup,
  isScriptMath,
  scriptMathDividesByZero,
  scriptMathShown,
  type ScriptMathSide,
  scriptMathVariables,
} from "../math";
import { variableBase, variablesRead } from "../paths";
import {
  editDistance,
  isScriptValueAsIs,
  type PhraseToken,
  type ScriptNumberRef,
  type ScriptValueArg,
} from "../phrases";
import { type ScriptProblem, type ScriptSaid, scriptSaid } from "../problems";
import { scriptWordOf } from "../words";

/** The @variables a value reads: its own, or each one in its math. */
function valueReads(value: ScriptValueArg | undefined): string[] {
  if (
    value === undefined ||
    isScriptValueAsIs(value) ||
    "result" in value ||
    "id" in value
  )
    return [];
  return isScriptMath(value) ? scriptMathVariables(value) : [value.variable];
}

/** The @variables a number read when the line runs reads. */
function numberReads(ref: ScriptNumberRef | undefined): string[] {
  if (!ref) return [];
  return ref.math !== undefined
    ? scriptMathVariables(ref.math)
    : [ref.variable];
}

/** Words a value comes after, so math past one is where math can go. */
const BEFORE_MATH = new Set(["is", "by", "with", "starts", "back"]);

/** Whether a token is, or has in its math, a function in brackets. */
function hasCallGroup(token: PhraseToken): boolean {
  const inMath = (math: ScriptMathSide): boolean =>
    isScriptCallGroup(math) ||
    (isScriptMath(math) && (inMath(math.left) || inMath(math.right)));
  return (
    token.type === "group" || (token.type === "math" && inMath(token.value))
  );
}

/**
 * The parser's problems, with the one on a line whose math or function is
 * where it can't go ("move @far + 1 blocks", "a random number from 1 to
 * @n + 1", "when (sum with 1, 2) is 3") saying so. Checks say their own
 * about math.
 */
export function mathPlaced(
  splat: SplatScript,
  problems: readonly ScriptProblem[],
  lines: readonly ScriptLine[],
  /** The lines whose functions the parser read: they said their own. */
  expanded: ReadonlySet<number>,
): ScriptProblem[] {
  const misplaced = new Map<number, PhraseToken>();
  /** Lines that can't wait for a function: why, by line. */
  const noFunction = new Map<number, ScriptSaid>();
  for (const line of lines) {
    const lead = firstWord(line);
    if (line.broken) continue;
    // A function still in its brackets is on a line that can't run one.
    if (line.tokens.some(hasCallGroup) && !expanded.has(line.number)) {
      noFunction.set(
        line.number,
        scriptSaid(
          splat,
          isEventLine(line)
            ? "function.in-when"
            : lead === "my" ||
                line.tokens.some((token) => isWordToken(token, "starts"))
              ? "function.at-top"
              : "function.not-here",
        ),
      );
      continue;
    }
    if (lead === "my" || lead === "if" || lead === "else") continue;
    if (isEventLine(line)) continue;
    const at = line.tokens.findIndex(
      (token) => token.type === "math" || token.type === "group",
    );
    if (at < 0) continue;
    const before = line.tokens
      .slice(0, at)
      .flatMap((token) => (token.type === "word" ? [token.value] : []));
    if (
      before.includes("random") ||
      !before.some((word) => BEFORE_MATH.has(word))
    )
      misplaced.set(line.number, line.tokens[at]);
  }
  if (misplaced.size === 0 && noFunction.size === 0) return [...problems];
  return problems.map((problem) => {
    const why = noFunction.get(problem.line);
    if (why !== undefined && problem.severity === "error")
      return { ...problem, suggestion: undefined, ...why };
    const math = misplaced.get(problem.line);
    if (!math || problem.severity !== "error") return problem;
    if (math.type !== "math" || hasCallGroup(math))
      return {
        ...problem,
        suggestion: undefined,
        ...scriptSaid(splat, "function.not-here"),
      };
    return {
      ...problem,
      suggestion: undefined,
      start: math.start,
      end: math.end,
      ...scriptSaid(splat, "math.not-here", {
        math: scriptMathShown(math.value, (name) =>
          scriptVariableShown(splat, name),
        ),
      }),
    };
  });
}

/** A note for each sum with a plain "/ 0" in it, which always gives 0. */
export function mathNotes(
  splat: SplatScript,
  lines: readonly ScriptLine[],
): ScriptProblem[] {
  return lines.flatMap((line) =>
    line.broken
      ? []
      : line.tokens.flatMap((token) =>
          token.type === "math" && scriptMathDividesByZero(token.value)
            ? [
                {
                  line: token.line,
                  start: token.start,
                  end: token.end,
                  severity: "warning" as const,
                  ...scriptSaid(splat, "math.divides-by-zero"),
                },
              ]
            : [],
        ),
  );
}

/**
 * Notes for @variables this script checks but never sets, when it sets
 * one with nearly the same name: "Nothing sets @aswer. Did you mean
 * @answer?". A variable set only by another script is left alone, since
 * every script in a game shares them.
 */
export function misspeltVariables(
  splat: SplatScript,
  setup: readonly ScriptCommand[],
  rules: readonly ScriptRule[],
  lines: readonly string[],
  /** Its own words: their @values count as set. */
  words: readonly ScriptOwnWord[] = [],
  /** @variables set for it elsewhere: its family's. */
  setElsewhere: readonly string[] = [],
): ScriptProblem[] {
  const sets = new Set<string>([
    ...words.flatMap((word) => [...word.params, ...(word.locals ?? [])]),
    ...rules.flatMap((rule) => rule.locals ?? []),
    ...setElsewhere,
  ]);
  /** "shared @x" and a character's own @x are the same name here. */
  const bare = (written: string) => {
    const name = variableBase(written);
    return name.startsWith(SHARED_VARIABLE)
      ? name.slice(SHARED_VARIABLE.length)
      : name;
  };
  const reads: { name: string; line: number }[] = [];
  const readText = (text: string | undefined, line: number) => {
    // "the {Guard} @x" in words is the Guard's, not this script's.
    for (const match of (text ?? "").matchAll(
      /(?<!\}(?:'s)?[ \t]*)@([a-z0-9_]+)/gi,
    ))
      reads.push({ name: match[1].toLowerCase(), line });
  };
  const command = (step: ScriptCommand) => {
    const { args, line } = step;
    if (scriptWordOf(splat, step.word).sets) {
      if (args.variable) {
        sets.add(bare(args.variable));
        // "@people.@who.met = yes" reads @who.
        for (const name of variablesRead(args.variable).slice(1))
          reads.push({ name, line });
      }
    } else if (args.variable) reads.push({ name: args.variable, line });
    for (const name of valueReads(args.value)) reads.push({ name, line });
    for (const name of valueReads(args.valueTo)) reads.push({ name, line });
    if (args.answersFrom !== undefined)
      reads.push({ name: args.answersFrom, line });
    for (const ref of Object.values(args.refs ?? {}))
      for (const name of numberReads(ref)) reads.push({ name, line });
    readText(args.text, line);
    if (args.condition) conditionReads(args.condition, line);
  };
  const conditionReads = (condition: ScriptCondition, line: number) => {
    for (const each of condition.atoms) {
      const atom = scriptCoreCheck(each);
      if (!atom) continue;
      if (atom.kind === "variable") {
        reads.push({ name: atom.name, line });
        if (atom.value !== null && typeof atom.value === "object")
          reads.push({ name: atom.value.variable, line });
      } else if (atom.kind === "value") {
        for (const value of [atom.left, atom.value])
          for (const name of valueReads(value)) reads.push({ name, line });
      } else if (atom.kind === "nothing" || atom.kind === "empty") {
        for (const name of valueReads(atom.left)) reads.push({ name, line });
      } else if (atom.kind === "value_in") {
        for (const value of [atom.left, atom.list])
          for (const name of valueReads(value)) reads.push({ name, line });
      }
    }
  };
  const statements = (body: readonly ScriptStatement[]) => {
    for (const statement of body) {
      if (statement.type === "command") command(statement);
      else if (statement.type === "return") {
        for (const name of valueReads(statement.value))
          reads.push({ name, line: statement.line });
      } else if (statement.type === "call") {
        for (const value of statement.values)
          for (const name of valueReads(value))
            reads.push({ name, line: statement.line });
      } else if (statement.type === "tell") {
        for (const value of statement.values ?? [])
          for (const name of valueReads(value))
            reads.push({ name, line: statement.line });
      } else if (statement.type === "repeat") {
        if (
          typeof statement.times === "object" &&
          !("result" in statement.times)
        )
          for (const name of numberReads(statement.times))
            reads.push({ name, line: statement.line });
        if (statement.until) {
          statements(statement.until.calls);
          conditionReads(statement.until.condition, statement.line);
        }
        // "repeat for @count …" sets @count, from what its ends read.
        if (statement.counter) {
          const { name, from, to, by } = statement.counter;
          sets.add(bare(name));
          for (const value of [from, to, by])
            for (const read of valueReads(value))
              reads.push({ name: read, line: statement.line });
        }
        // "repeat for @number, @month in @months" sets its own two, and
        // reads the list.
        if (statement.each) {
          const { id, name, index } = statement.each;
          for (const own of [name, index])
            if (own !== undefined) sets.add(bare(own));
          const list = variableOfScriptId(id);
          if (list !== undefined)
            reads.push({ name: list, line: statement.line });
        }
        statements(statement.body);
      } else if (statement.type === "if") {
        for (const branch of statement.branches) {
          conditionReads(branch.condition, branch.line);
          statements(branch.body);
        }
        if (statement.otherwise) statements(statement.otherwise);
      }
    }
  };
  statements(setup);
  for (const rule of rules) statements(rule.body);
  const problems: ScriptProblem[] = [];
  const noted = new Set<string>();
  const every = reads.flatMap(({ name, line }) =>
    variablesRead(name).map((one) => ({ name: one, line })),
  );
  for (const each of every) {
    // "my row" and the like are worked out, never set.
    if (readPropertyVariable(each.name)) continue;
    const read = { ...each, name: bare(each.name) };
    if (sets.has(read.name) || noted.has(`${read.name}:${read.line}`)) continue;
    const most = read.name.length >= 8 ? 2 : 1;
    const near = [...sets].filter(
      (name) =>
        !readPropertyVariable(name) &&
        editDistance(name, read.name, most) <= most,
    );
    if (near.length !== 1) continue;
    noted.add(`${read.name}:${read.line}`);
    const written = lines[read.line - 1] ?? "";
    const at = written.toLowerCase().indexOf(`@${read.name}`);
    problems.push({
      line: read.line,
      start: Math.max(0, at),
      end: at < 0 ? written.length : at + read.name.length + 1,
      severity: "warning",
      ...scriptSaid(splat, "variable.never-set", {
        name: read.name,
        near: near[0],
      }),
      ...(at < 0
        ? {}
        : {
            suggestion:
              written
                .trim()
                .slice(0, at - (written.length - written.trimStart().length)) +
              `@${near[0]}` +
              written
                .trim()
                .slice(
                  at -
                    (written.length - written.trimStart().length) +
                    read.name.length +
                    1,
                ),
          }),
    });
  }
  return problems;
}
