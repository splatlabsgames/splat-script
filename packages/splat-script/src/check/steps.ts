/**
 * Checks on a script's statements once they're all read: who can do the
 * steps of a function they call, functions that call themselves or never
 * give anything back, and lists that mix kinds of value.
 */
import type {
  ScriptCommand,
  ScriptOwnCall,
  ScriptOwnWord,
  ScriptRule,
  ScriptStatement,
} from "../ast";
import { scriptBuiltinOf } from "../builtins";
import type { SplatScript } from "../language";
import { scriptSlotInPattern } from "../phrases";
import { type ScriptProblem, scriptSaid } from "../problems";
import type { ScriptQuotedCall } from "../read/statement-base";
import {
  scriptOwnerOne,
  type ScriptOwner,
  scriptWordFits,
  scriptWordOf,
} from "../words";

/** Every step in these steps, through ifs and repeats. */
export function eachScriptStatement(
  body: readonly ScriptStatement[],
  visit: (statement: ScriptStatement) => void,
) {
  for (const statement of body) {
    visit(statement);
    if (statement.type === "repeat") {
      for (const call of statement.until?.calls ?? []) visit(call);
      eachScriptStatement(statement.body, visit);
    } else if (statement.type === "if") {
      for (const branch of statement.branches)
        eachScriptStatement(branch.body, visit);
      if (statement.otherwise) eachScriptStatement(statement.otherwise, visit);
    }
  }
}

/**
 * A list written out with words and numbers both in it, `"Apple", 3`: a
 * red note, as the type checks give it when the game's types are known.
 */
export function mixedListProblems(
  splat: SplatScript,
  rules: readonly ScriptRule[],
  lines: readonly string[],
): ScriptProblem[] {
  const problems: ScriptProblem[] = [];
  const walk = (body: readonly ScriptStatement[]) => {
    for (const statement of body) {
      if (statement.type === "repeat") walk(statement.body);
      else if (statement.type === "if") {
        for (const branch of statement.branches) walk(branch.body);
        if (statement.otherwise) walk(statement.otherwise);
      } else if (
        statement.type === "call" &&
        (scriptBuiltinOf(statement.name) === "list" ||
          scriptBuiltinOf(statement.name) === "written_list")
      ) {
        const kinds = statement.values.flatMap((value) =>
          typeof value === "string"
            ? ["words"]
            : typeof value === "number"
              ? ["numbers"]
              : typeof value === "boolean"
                ? ["yes and no"]
                : [],
        );
        const other = kinds.find((kind) => kind !== kinds[0]);
        if (!other) continue;
        const written = lines[statement.line - 1] ?? "";
        problems.push({
          line: statement.line,
          start: written.length - written.trimStart().length,
          end: written.length,
          severity: "error",
          ...scriptSaid(splat, "list.mixed", { first: kinds[0]!, other }),
        });
      }
    }
  };
  for (const rule of rules) walk(rule.body);
  return problems;
}

/**
 * Calls to a function another script made whose steps the caller can't
 * do: those steps do nothing there, so each call says which. A script
 * that lends its functions takes any owner's steps in them, for whoever
 * calls them, so its own calls are checked too.
 */
export function callerProblems(
  splat: SplatScript,
  rules: readonly ScriptRule[],
  words: readonly ScriptOwnWord[],
  outerWords: readonly ScriptOwnWord[],
  owner: ScriptOwner,
  lines: readonly string[],
  /** The script's functions are every script's to call. */
  lends: boolean,
  /** What a library's function calls by each name: never this script's. */
  inLibrary: ReadonlyMap<
    ScriptOwnWord,
    (name: string) => ScriptOwnWord | undefined
  > = new Map(),
): ScriptProblem[] {
  const own = new Map(words.map((word) => [word.name, word]));
  const outer = new Map(outerWords.map((word) => [word.name, word]));
  const lent = (name: string) =>
    lends ? own.get(name) : own.has(name) ? undefined : outer.get(name);
  /** The steps a function runs, through the functions it calls. */
  const stepsOf = (
    word: ScriptOwnWord,
    seen = new Set<ScriptOwnWord>(),
  ): ScriptCommand[] => {
    if (seen.has(word)) return [];
    seen.add(word);
    const find =
      inLibrary.get(word) ??
      ((name: string) => own.get(name) ?? outer.get(name));
    const steps: ScriptCommand[] = [];
    const walk = (body: readonly ScriptStatement[]) => {
      for (const statement of body)
        if (statement.type === "command") steps.push(statement);
        else if (statement.type === "call") {
          const called = find(statement.name);
          if (called) steps.push(...stepsOf(called, seen));
        } else if (statement.type === "repeat")
          walk([...(statement.until?.calls ?? []), ...statement.body]);
        else if (statement.type === "if") {
          for (const branch of statement.branches) walk(branch.body);
          if (statement.otherwise) walk(statement.otherwise);
        }
    };
    walk(word.body);
    return steps;
  };
  const slot = scriptSlotInPattern(splat);
  const problems: ScriptProblem[] = [];
  const check = (call: ScriptOwnCall) => {
    const word = lent(call.name);
    if (!word) return;
    const idle = [
      ...new Set(
        stepsOf(word)
          .map((step) => scriptWordOf(splat, step.word))
          .filter((step) => !scriptWordFits(splat, step, owner))
          .map((step) => `"${(step.patterns[0] ?? "").replace(slot, "")}"`),
      ),
    ];
    if (!idle.length) return;
    const written = lines[call.line - 1] ?? "";
    const indent = written.length - written.trimStart().length;
    problems.push({
      line: call.line,
      start: indent,
      end: written.trimEnd().length,
      severity: "warning",
      ...scriptSaid(
        splat,
        idle.length === 1 ? "call.idle-step" : "call.idle-steps",
        {
          name: word.written,
          owner: scriptOwnerOne(splat, owner),
          steps: idle.slice(0, 3).join(", "),
        },
      ),
    });
  };
  const walk = (body: readonly ScriptStatement[]) => {
    for (const statement of body)
      if (statement.type === "call") check(statement);
      else if (statement.type === "repeat")
        walk([...(statement.until?.calls ?? []), ...statement.body]);
      else if (statement.type === "if") {
        for (const branch of statement.branches) walk(branch.body);
        if (statement.otherwise) walk(statement.otherwise);
      }
  };
  for (const rule of rules) walk(rule.body);
  return problems;
}

/** A function's steps as a rule's, for a check that walks every step. */
export function wordAsRule(word: ScriptOwnWord): ScriptRule {
  return {
    event: { word: "learn", args: {}, line: word.line },
    body: word.body,
    written: word.written,
  };
}

/** The functions a function's steps call. */
function wordCalls(body: readonly ScriptStatement[], into = new Set<string>()) {
  for (const statement of body) {
    if (statement.type === "call") into.add(statement.name);
    else if (statement.type === "repeat")
      wordCalls([...(statement.until?.calls ?? []), ...statement.body], into);
    else if (statement.type === "if") {
      for (const branch of statement.branches) wordCalls(branch.body, into);
      if (statement.otherwise) wordCalls(statement.otherwise, into);
    }
  }
  return into;
}

/**
 * A function that calls itself, or functions that call each other round
 * in a circle, can't be used: each such function of this script gets an
 * error.
 */
export function wordLoops(
  splat: SplatScript,
  words: readonly ScriptOwnWord[],
  outerWords: readonly ScriptOwnWord[],
): ScriptProblem[] {
  const all = new Map<string, ScriptOwnWord>();
  for (const word of outerWords) all.set(word.name, word);
  for (const word of words) all.set(word.name, word);
  const reaches = (
    from: string,
    to: string,
    seen = new Set<string>(),
  ): boolean => {
    for (const called of wordCalls(all.get(from)?.body ?? [])) {
      if (called === to) return true;
      if (seen.has(called)) continue;
      seen.add(called);
      if (reaches(called, to, seen)) return true;
    }
    return false;
  };
  return words
    .filter((word) => reaches(word.name, word.name))
    .map((word) => ({
      line: word.line,
      start: 0,
      end: 0,
      severity: "error" as const,
      ...scriptSaid(splat, "learn.calls-itself", { name: word.name }),
    }));
}

/**
 * A tip on each function in brackets in quoted words, "(double with 2)":
 * it isn't code there, so it shows as written. One that gives nothing back
 * has nothing to show, so its words are most likely just words.
 */
export function quotedCallTips(
  splat: SplatScript,
  quoted: readonly ScriptQuotedCall[],
  words: readonly ScriptOwnWord[],
  outerWords: readonly ScriptOwnWord[],
): ScriptProblem[] {
  return quoted.flatMap(({ code, name, line, start, end }) => {
    const word =
      name === undefined
        ? undefined
        : (words.find((own) => own.name === name) ??
          outerWords.find((outer) => outer.name === name));
    if (name !== undefined && !word?.gives) return [];
    return [
      {
        line,
        start,
        end,
        severity: "tip" as const,
        ...scriptSaid(splat, "words.function-plain", { code }),
      },
    ];
  });
}

/**
 * A note for each function used for its value that never gives one back:
 * "@x is pounce", where "pounce" has no "give back".
 */
export function givesNothingNotes(
  splat: SplatScript,
  rules: readonly ScriptRule[],
  words: readonly ScriptOwnWord[],
  outerWords: readonly ScriptOwnWord[],
  lines: readonly string[],
): ScriptProblem[] {
  const problems: ScriptProblem[] = [];
  const find = (name: string) =>
    words.find((word) => word.name === name) ??
    outerWords.find((word) => word.name === name);
  const walk = (body: readonly ScriptStatement[]) => {
    for (const statement of body) {
      if (statement.type === "call" && statement.result !== undefined) {
        const word = find(statement.name);
        const written = lines[statement.line - 1] ?? "";
        if (word && !word.gives)
          problems.push({
            line: statement.line,
            start: written.length - written.trimStart().length,
            end: written.trimEnd().length,
            severity: "warning",
            ...scriptSaid(splat, "call.gives-nothing", { name: word.written }),
          });
      } else if (statement.type === "repeat")
        walk([...(statement.until?.calls ?? []), ...statement.body]);
      else if (statement.type === "if") {
        for (const branch of statement.branches) walk(branch.body);
        walk(statement.otherwise ?? []);
      }
    }
  };
  for (const rule of rules) walk(rule.body);
  return problems;
}
