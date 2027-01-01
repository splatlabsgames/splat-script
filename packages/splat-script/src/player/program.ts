/**
 * A read script made ready to run: each rule's and function's steps laid
 * out as a list of simple instructions (do, branch, jump, repeat, loop,
 * call, tell, message…), with jumps pointing at places in the list. A check
 * joined with "and" or "or" whose parts use functions is tested a part at a
 * time, so a part that isn't needed isn't worked out. Programs are kept, by
 * the script and its owner, so each is made once.
 */
import type {
  ParsedScript,
  ScriptCommand,
  ScriptCounter,
  ScriptLibrary,
  ScriptOwnCall,
  ScriptOwnWord,
  ScriptRepeat,
  ScriptRepeatTimes,
  ScriptRule,
  ScriptStatement,
} from "../ast";
import {
  scriptBuiltinFile,
  type ScriptBuiltinId,
  scriptBuiltinOf,
} from "../builtins";
import type { ScriptFileAs, ScriptFileRead } from "../files";
import type { ScriptCondition, ScriptConditionExpression } from "../conditions";
import { scriptIdKey, scriptThingKey } from "../ids";
import { scriptLibrarySources, type ScriptSources } from "../imports";
import type { SplatScript } from "../language";
import { scriptOwnVariables } from "../parse";
import type { ScriptArgs, ScriptValueArg } from "../phrases";
import type { ScriptProblem } from "../problems";
import { scriptLearns } from "../read/names";
import { scriptRuleKey, scriptMessageKey } from "../read/statement-helpers";
import type { ScriptScopes } from "../reading";
import {
  scriptOwnerIs,
  scriptOwnerKey,
  scriptWordFits,
  type ScriptOwner,
} from "../words";

/**
 * `log` on an instruction: the line as written, with "log" in front of it
 * in the script, for the script log.
 */
export type ScriptInstruction =
  | { op: "do"; word: string; args: ScriptArgs; log?: string }
  /** `broadcast "alarm" with …`: set off every `when "alarm"` (ScriptBroadcast). */
  | {
      op: "broadcast";
      key: string;
      name: string;
      values: ScriptValueArg[];
      names?: string[];
      go?: true;
      /** `do @spy`: the @variable whose spy's rule it starts. */
      spy?: string;
      log?: string;
    }
  /** "stop the message": the listeners after this one don't hear it. */
  | { op: "stopMessage" }
  /**
   * Starts a repeat; `end` is the index of its "loop". With a variable,
   * how many times is read now.
   */
  | {
      op: "repeat";
      times: ScriptRepeatTimes;
      end: number;
      /** "repeat for @count from 1 to 5": counts with a @variable of its own. */
      counter?: ScriptCounter;
      /**
       * "repeat all {Guards}": once for each member, `{this one}` each time.
       * "repeat for @number, @month in @months": the same, with the value
       * in `name` and its place in `index`.
       */
      each?: NonNullable<ScriptRepeat["each"]>;
      log?: string;
    }
  /** Goes back to the step after `start` (a "repeat") until it's done. */
  | { op: "loop"; start: number }
  /**
   * "stop repeating": out past the innermost repeat's "loop". `counter`:
   * that repeat is a "repeat for", whose @variable goes too.
   */
  | { op: "break"; to: number; counter?: true }
  /**
   * "repeat until …": its check, at the top of every round. True, and out
   * past the repeat's "loop" (`to`), like "stop repeating"; else on.
   */
  | {
      op: "until";
      condition: ScriptCondition;
      to: number;
      log?: string;
      part?: ScriptCheckPart;
    }
  /** An "if" or "else if": on to the next step if true, else to `otherwise`. */
  | {
      op: "branch";
      condition: ScriptCondition;
      otherwise: number;
      log?: string;
      part?: ScriptCheckPart;
    }
  /** The end of an "if" branch: on past the rest of the "if". */
  | { op: "jump"; to: number }
  /**
   * A function runs (`program.functions[fn]`), and then the step after
   * this one. Its @values, set from the call's values (read now), hide the
   * game's while it runs.
   */
  | {
      op: "call";
      fn: number;
      params: string[];
      values: ScriptValueArg[];
      log?: string;
      /** Run for its value: where in the run's `results` it goes. */
      result?: number;
      /**
       * `do when I start`, `parent when I start`: `fn` holds a rule's steps.
       * It takes no @values: `values` are its message, with their `names`
       * when they were given by name.
       */
      rule?: true;
      names?: string[];
    }
  /**
   * A built-in function (builtins.ts), like "the date": worked out at once,
   * its answer put in the run's `results`.
   */
  | {
      op: "builtin";
      id: ScriptBuiltinId;
      values: ScriptValueArg[];
      result?: number;
      log?: string;
    }
  /** `the json of "dialog.json"`: a file, its value put in the run's `results`. */
  | {
      op: "read";
      as: ScriptFileAs;
      name: ScriptValueArg;
      result?: number;
      log?: string;
    }
  /** "give back …": ends its function, and hands the value to its caller. */
  | { op: "return"; value: ScriptValueArg; log?: string }
  /**
   * "{Baker} say hello": another character is told to run its function
   * `name` (or else do `command`); this script waits for it unless `go`.
   */
  | {
      op: "tell";
      id: string;
      said: string;
      name?: string;
      values?: ScriptValueArg[];
      /** The values' names, when given by name (ScriptTell.names). */
      names?: string[];
      command?: { word: string; args: ScriptArgs };
      go?: true;
      /** "all {Guards} …": every member of the family with this name. */
      all?: true;
      log?: string;
    };

/** Increment when saved instruction positions or continuation formats change. */
export const SCRIPT_COMPILER_VERSION = 3 as const;

/** A script made ready to run (see ScriptPlayer.program). */
export type ScriptProgram = {
  /** Whose script it is. */
  owner: ScriptOwner;
  /** Its settings (`my color is red` outside any rule), run first when it starts. */
  setup: ScriptInstruction[];
  /** The files its settings read, each once: the game reads them first. */
  files?: readonly ScriptFileRead[];
  rules: {
    event: string;
    args: ScriptArgs;
    code: ScriptInstruction[];
    /**
     * Its {ID} as IDs are compared (scriptIdKey, and scriptThingKey for one
     * that may be a part of a thing), worked out once.
     */
    idKey?: string;
    thingKey?: string;
    /** Its "when" line as written, for the script log. */
    written: string;
    /** "log" in front of its "when" line. */
    log?: true;
  }[];
  /**
   * Its functions, each made ready once: the shared script's first (the
   * same for every program that can call them), then its family's, then
   * the script's own.
   */
  functions: readonly (readonly ScriptInstruction[])[];
  /**
   * Where in `functions` the rules' own steps start, after every function:
   * a rule that a line starts ("do when I start") runs as a function does.
   */
  rulesAt: number;
  /** The events it has rules for, so a game only works out those. */
  listens: ReadonlySet<string>;
  /** Its `when "alarm"` rules, by the message's name (scriptMessageKey). */
  heard: ReadonlyMap<string, number[]>;
  /**
   * The words its owner can use. A step it can't do (one in a function of
   * the shared script's, or one another script told it to do) is skipped.
   */
  allowed: ReadonlySet<string>;
  /**
   * The problems that stop the whole game, when it has any (its own, or
   * those of a script it is given): then it has no rules, and does nothing.
   */
  stops?: readonly ScriptProblem[];
  /** The modes and steps it uses anywhere. */
  uses: ReadonlySet<string>;
  /**
   * The functions another script can tell it to run, by name: its own and
   * the shared script's, without the secret ones.
   */
  tellable: ReadonlyMap<string, { fn: number; params: string[] }>;
  /**
   * The functions its own lines can use, by name: its own, its family's and
   * the shared script's. A spy on a function finds it here. (A program that
   * an earlier version made has none.)
   */
  learned?: ReadonlyMap<string, { fn: number; params: string[] }>;
  /**
   * Its rules run side by side, each on its own track, so a rule starting
   * only stops an earlier run of itself (the vocabulary's `everyRule`).
   * Otherwise it runs one rule at a time, and a new one takes over.
   */
  tracks: boolean;
  /**
   * A hash of the script's text. A state made by another script (one
   * edited since) starts afresh.
   */
  key: number;
};

/** Whether two settings read one file, the same way. */
export const isSameScriptFile = (one: ScriptFileRead, other: ScriptFileRead) =>
  one.as === other.as && one.name === other.name;

/** The files a script's settings read. */
function filesOf(setup: readonly ScriptInstruction[]): ScriptFileRead[] {
  const files: ScriptFileRead[] = [];
  for (const instruction of setup) {
    const file = instruction.op === "do" ? instruction.args.file : undefined;
    if (file && !files.some((other) => isSameScriptFile(file, other)))
      files.push(file);
  }
  return files;
}

/** A program's `when "alarm"` rules, by the message's name. */
function heardRules(
  rules: readonly { event: string; args: ScriptArgs }[],
): Map<string, number[]> {
  const heard = new Map<string, number[]>();
  rules.forEach((rule, index) => {
    if (rule.event !== "heard" || rule.args.text === undefined) return;
    const key = scriptMessageKey(rule.args.text);
    heard.set(key, [...(heard.get(key) ?? []), index]);
  });
  return heard;
}

/** FNV-1a: the same number on every machine, for the same text. */
export function hashText(text: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/**
 * One part of a check tested on its own (compileCheck): what its log line
 * explains (the parts tested so far), and when it logs, only once its
 * answer settles the whole check.
 */
export type ScriptCheckPart = {
  explain: ScriptCondition;
  /** Log only when the part comes out this way; always when absent. */
  logWhen?: boolean;
  /** A "repeat until" check's part: its log says which round is next. */
  round?: true;
};

/** The function results (`{ result }`) a value names, at any depth. */
function resultsNamed(value: unknown, into: Set<number>): Set<number> {
  if (Array.isArray(value)) for (const each of value) resultsNamed(each, into);
  else if (value && typeof value === "object") {
    const result = (value as { result?: unknown }).result;
    if (typeof result === "number") into.add(result);
    for (const each of Object.values(value)) resultsNamed(each, into);
  }
  return into;
}

/**
 * A check's functions, by the part of the check that first needs them
 * (with the functions those use): so each runs only once the check gets
 * that far. One no part names goes with the first.
 */
function callsByPart(
  atoms: ScriptCondition["atoms"],
  calls: readonly ScriptOwnCall[],
): ScriptOwnCall[][] {
  const parts: ScriptOwnCall[][] = atoms.map(() => []);
  const placed = new Set<ScriptOwnCall>();
  atoms.forEach((atom, index) => {
    const needs = resultsNamed(atom, new Set());
    // A function used inside another's values runs before it.
    for (let more = true; more;) {
      more = false;
      for (const call of calls)
        if (call.result !== undefined && needs.has(call.result))
          for (const named of resultsNamed(call.values, new Set()))
            if (!needs.has(named)) {
              needs.add(named);
              more = true;
            }
    }
    for (const call of calls)
      if (
        !placed.has(call) &&
        call.result !== undefined &&
        needs.has(call.result)
      ) {
        parts[index]!.push(call);
        placed.add(call);
      }
  });
  parts[0]!.unshift(...calls.filter((call) => !placed.has(call)));
  return parts;
}

/**
 * Part `index` of a check, tested on its own: it logs the parts so far,
 * and only when it settles the check ("and" at a part that isn't true,
 * "or" at one that is, either at the last part).
 */
function checkPart(
  condition: ScriptCondition,
  index: number,
  round?: true,
): ScriptCheckPart {
  const last = index === condition.atoms.length - 1;
  return {
    explain: {
      join: condition.join,
      atoms: condition.atoms.slice(0, index + 1),
    },
    ...(last ? {} : { logWhen: condition.join === "or" }),
    ...(round ? { round } : {}),
  };
}

/**
 * A check's tests, each part on its own once the check has functions, so
 * a part `and` or `or` doesn't need isn't worked out: `if @ready and
 * (prepare) is yes` runs `prepare` only when @ready is yes, and `if @a or
 * (prepare) is yes` only when @a isn't. Each part's functions run just
 * before it. Gives the tests to point at what comes when the check is
 * false.
 */
type CheckExit = { otherwise: number } | { to: number };

function pointCheckExits(exits: readonly CheckExit[], at: number) {
  for (const exit of exits) {
    if ("otherwise" in exit) exit.otherwise = at;
    else exit.to = at;
  }
}

/** A settled result, used to log once without evaluating skipped branches. */
function settledCondition(value: boolean): ScriptCondition {
  return {
    join: "and",
    atoms: [{ kind: "value", left: 1, op: "eq", value: value ? 1 : 0 }],
  };
}

/** Compile the boolean tree into branches, preserving suspended calls. */
function compileConditionExpression(
  condition: ScriptCondition,
  calls: readonly ScriptOwnCall[],
  code: ScriptInstruction[],
  compileCalls: (calls: readonly ScriptOwnCall[]) => void,
  log: { log?: string },
): CheckExit[] {
  const parts = callsByPart(condition.atoms, calls);
  const emit = (
    node: ScriptConditionExpression,
  ): { yes: CheckExit[]; no: CheckExit[] } => {
    if (node.kind === "atom") {
      compileCalls(parts[node.index]!);
      const test = {
        op: "branch" as const,
        condition: {
          join: "and" as const,
          atoms: [condition.atoms[node.index]!],
        },
        otherwise: 0,
      };
      const passed = { op: "jump" as const, to: 0 };
      code.push(test, passed);
      return { yes: [passed], no: [test] };
    }
    if (node.kind === "not") {
      const child = emit(node.child);
      return { yes: child.no, no: child.yes };
    }
    const stop: CheckExit[] = [];
    let carry: CheckExit[] = [];
    for (const child of node.parts) {
      pointCheckExits(carry, code.length);
      const exits = emit(child);
      stop.push(...(node.kind === "and" ? exits.no : exits.yes));
      carry = node.kind === "and" ? exits.yes : exits.no;
    }
    return node.kind === "and"
      ? { yes: carry, no: stop }
      : { yes: stop, no: carry };
  };
  const exits = emit(condition.expression!);
  if (log.log === undefined) {
    pointCheckExits(exits.yes, code.length);
    return exits.no;
  }
  pointCheckExits(exits.yes, code.length);
  code.push({
    op: "branch",
    condition: settledCondition(true),
    otherwise: 0,
    ...log,
  });
  const toBody = { op: "jump" as const, to: 0 };
  code.push(toBody);
  pointCheckExits(exits.no, code.length);
  const failed = {
    op: "branch" as const,
    condition: settledCondition(false),
    otherwise: 0,
    ...log,
  };
  code.push(failed);
  toBody.to = code.length;
  return [failed];
}

function compileCheck(
  condition: ScriptCondition,
  calls: readonly ScriptOwnCall[],
  code: ScriptInstruction[],
  compileCalls: (calls: readonly ScriptOwnCall[]) => void,
  log: { log?: string },
): CheckExit[] {
  if (condition.expression && calls.length > 0)
    return compileConditionExpression(
      condition,
      calls,
      code,
      compileCalls,
      log,
    );
  if (condition.atoms.length < 2 || calls.length === 0) {
    compileCalls(calls);
    const test = { op: "branch" as const, condition, otherwise: 0, ...log };
    code.push(test);
    return [test];
  }
  const parts = callsByPart(condition.atoms, calls);
  const fails: { otherwise: number }[] = [];
  const toBody: { op: "jump"; to: number }[] = [];
  condition.atoms.forEach((atom, index) => {
    compileCalls(parts[index]!);
    const test = {
      op: "branch" as const,
      condition: { join: condition.join, atoms: [atom] },
      otherwise: 0,
      ...log,
      part: checkPart(condition, index),
    };
    code.push(test);
    // "and": each part false is the check false. "or": each part true is
    // the check true, and only the last part false is the check false.
    if (condition.join === "and" || index === condition.atoms.length - 1) {
      fails.push(test);
      return;
    }
    const jump = { op: "jump" as const, to: 0 };
    code.push(jump);
    toBody.push(jump);
    test.otherwise = code.length;
  });
  for (const jump of toBody) jump.to = code.length;
  return fails;
}

/**
 * The written line each step came from, kept beside the steps and not on
 * them, so a program is the same with or without it.
 */
const INSTRUCTION_LINES = new WeakMap<ScriptInstruction, number>();

/** The line of the script a step was written on, counting from 1. */
export function scriptInstructionLine(
  instruction: ScriptInstruction,
): number | undefined {
  return INSTRUCTION_LINES.get(instruction);
}

/** The steps from `from` on that have no line yet are `line`'s. */
function markLines(
  code: readonly ScriptInstruction[],
  from: number,
  line: number,
) {
  for (let at = from; at < code.length; at += 1)
    if (!INSTRUCTION_LINES.has(code[at]!))
      INSTRUCTION_LINES.set(code[at]!, line);
}

function compile(
  statements: readonly ScriptStatement[],
  code: ScriptInstruction[],
  /** The "stop repeating"s of the repeat being compiled, to point past it. */
  breaks: { op: "break"; to: number; counter?: true }[] = [],
  /** The functions this code can call: each one's number in `functions`. */
  functions: ReadonlyMap<string, { fn: number; params: string[] }> = new Map(),
  /**
   * The family rule this rule takes the place of, for its `parent` lines:
   * the family's steps, and the functions they call.
   */
  family?: FamilyRuleCode,
  /** What a line can start by name: rules, and the family's functions. */
  started?: StartedCode,
) {
  /** The functions the next "if"'s first check uses (compileCheck places them). */
  let checkCalls: ScriptOwnCall[] = [];
  const compileCalls = (calls: readonly ScriptOwnCall[]) => {
    if (calls.length)
      compile(
        // Placed now: no longer waiting for their check.
        calls.map(({ check: _placed, ...call }) => call),
        code,
        breaks,
        functions,
        family,
        started,
      );
  };
  // The steps a statement compiles to are its line's; the steps inside it
  // (an "if"'s, a "repeat"'s) were marked first, as their own lines'.
  let from = code.length;
  let written: number | undefined;
  for (const statement of statements) {
    if (written !== undefined) markLines(code, from, written);
    from = code.length;
    written = statement.line;
    if (statement.type === "call" && statement.check) {
      checkCalls.push(statement);
      continue;
    }
    if (statement.type !== "if" || statement.branches.length === 0) {
      compileCalls(checkCalls);
      checkCalls = [];
    }
    const log =
      "log" in statement && statement.log !== undefined
        ? { log: statement.log }
        : {};
    if (statement.type === "command") {
      code.push({
        op: "do",
        word: statement.word,
        args: statement.args,
        ...log,
      });
      continue;
    }
    if (statement.type === "call") {
      const builtin = scriptBuiltinOf(statement.name);
      const file = builtin && scriptBuiltinFile(builtin);
      if (file) {
        code.push({
          op: "read",
          as: file,
          name: statement.values[0]!,
          ...(statement.result === undefined
            ? {}
            : { result: statement.result }),
          ...log,
        });
        continue;
      }
      if (builtin) {
        code.push({
          op: "builtin",
          id: builtin,
          values: statement.values,
          ...(statement.result === undefined
            ? {}
            : { result: statement.result }),
          ...log,
        });
        continue;
      }
      // "parent cheer": the family's, whatever the script has of its own.
      const called = statement.family
        ? started?.familyFunctions.get(statement.name)
        : functions.get(statement.name);
      if (called)
        code.push({
          op: "call",
          fn: called.fn,
          params: called.params,
          values: statement.values,
          ...(statement.result === undefined
            ? {}
            : { result: statement.result }),
          ...log,
        });
      continue;
    }
    if (statement.type === "return") {
      code.push({ op: "return", value: statement.value, ...log });
      continue;
    }
    if (statement.type === "tell") {
      code.push({
        op: "tell",
        id: statement.id,
        said: statement.said,
        ...(statement.name === undefined
          ? {}
          : { name: statement.name, values: statement.values ?? [] }),
        ...(statement.names ? { names: statement.names } : {}),
        ...(statement.command ? { command: statement.command } : {}),
        ...(statement.go ? { go: true as const } : {}),
        ...(statement.all ? { all: true as const } : {}),
        ...log,
      });
      continue;
    }
    if (statement.type === "broadcast") {
      code.push({
        op: "broadcast",
        key: scriptMessageKey(statement.name),
        name: statement.name,
        values: statement.values,
        ...(statement.names ? { names: statement.names } : {}),
        ...(statement.go ? { go: true as const } : {}),
        ...(statement.spy === undefined ? {} : { spy: statement.spy }),
        ...log,
      });
      continue;
    }
    if (statement.type === "stopMessage") {
      code.push({ op: "stopMessage" });
      continue;
    }
    if (statement.type === "familyRule" && !statement.rule) {
      // The family's steps, read as the family's (its functions, its
      // "stop repeating"s), right here; none when it has no such rule.
      if (family)
        compile(family.body, code, [], family.functions, undefined, started);
      continue;
    }
    if (statement.type === "familyRule" || statement.type === "ownRule") {
      // A rule named by its first line runs as a function with no @values
      // does. None when there is no such rule.
      const rule = statement.type === "ownRule" ? statement : statement.rule!;
      const fn = (
        statement.type === "ownRule" ? started?.rules : started?.familyRules
      )?.get(rule.key);
      if (fn !== undefined)
        code.push({
          op: "call",
          fn,
          params: [],
          values: rule.values ?? [],
          ...(rule.names ? { names: rule.names } : {}),
          rule: true,
          ...log,
        });
      continue;
    }
    if (statement.type === "break") {
      const out = { op: "break" as const, to: 0 };
      code.push(out);
      breaks.push(out);
      continue;
    }
    if (statement.type === "if") {
      const jumps: { op: "jump"; to: number }[] = [];
      for (const branch of statement.branches) {
        const fails = compileCheck(
          branch.condition,
          checkCalls,
          code,
          compileCalls,
          branch.log === undefined ? {} : { log: branch.log },
        );
        checkCalls = [];
        compile(branch.body, code, breaks, functions, family, started);
        const jump = { op: "jump" as const, to: 0 };
        code.push(jump);
        jumps.push(jump);
        pointCheckExits(fails, code.length);
      }
      if (statement.otherwise)
        compile(statement.otherwise, code, breaks, functions, family, started);
      for (const jump of jumps) jump.to = code.length;
      continue;
    }
    const start = code.length;
    const { until } = statement;
    // "repeat until": its log is the check's, which says each round.
    const repeat: ScriptInstruction = {
      op: "repeat",
      times: statement.times,
      end: 0,
      ...(statement.counter ? { counter: statement.counter } : {}),
      ...(statement.each ? { each: statement.each } : {}),
      ...(until ? {} : log),
    };
    code.push(repeat);
    const own: { op: "break"; to: number; counter?: true }[] = [];
    // "repeat until": the check's functions, then the check, start every
    // round, as the "loop" goes back to the step after the "repeat".
    // With functions, each part of the check is tested on its own, as an
    // "if"'s is (compileCheck): "and" stops at a part that isn't true,
    // "or" at one that is.
    const checks: Extract<ScriptInstruction, { op: "until" }>[] = [];
    const toBody: CheckExit[] = [];
    if (until) {
      const { condition } = until;
      if (condition.expression && until.calls.length > 0) {
        const fails = compileCheck(
          condition,
          until.calls,
          code,
          (calls) => compile(calls, code, own, functions, family, started),
          {},
        );
        const done = {
          op: "until" as const,
          condition: settledCondition(true),
          to: 0,
          ...log,
        };
        code.push(done);
        checks.push(done);
        pointCheckExits(fails, code.length);
        const more = {
          op: "branch" as const,
          condition: settledCondition(false),
          otherwise: 0,
          ...log,
          part: { explain: settledCondition(false), round: true as const },
        };
        code.push(more);
        toBody.push(more);
      } else {
        const parted =
          condition.atoms.length > 1 && until.calls.length > 0
            ? callsByPart(condition.atoms, until.calls)
            : undefined;
        if (!parted) {
          compile(until.calls, code, own, functions, family, started);
          checks.push({ op: "until", condition, to: 0, ...log });
          code.push(checks[0]!);
        } else
          condition.atoms.forEach((atom, index) => {
            compile(parted[index]!, code, own, functions, family, started);
            const part = { join: condition.join, atoms: [atom] };
            if (
              condition.join === "or" ||
              index === condition.atoms.length - 1
            ) {
              const check = {
                op: "until" as const,
                condition: part,
                to: 0,
                ...log,
                part: checkPart(condition, index),
              };
              code.push(check);
              checks.push(check);
              return;
            }
            // "and": a part that isn't true goes on round; one that is, on
            // to the next part.
            const test = {
              op: "branch" as const,
              condition: part,
              otherwise: 0,
              ...log,
              part: checkPart(condition, index, true),
            };
            code.push(test);
            toBody.push(test);
          });
      }
    }
    pointCheckExits(toBody, code.length);
    compile(statement.body, code, own, functions, family, started);
    repeat.end = code.length;
    code.push({ op: "loop", start });
    for (const out of own) {
      out.to = code.length;
      if (statement.counter || statement.each) out.counter = true;
    }
    for (const check of checks) check.to = code.length;
  }
  compileCalls(checkCalls);
  if (written !== undefined) markLines(code, from, written);
  return code;
}

/** A family's rule, for the `parent` lines of the rule hiding it. */
type FamilyRuleCode = {
  body: readonly ScriptStatement[];
  functions: ReadonlyMap<string, { fn: number; params: string[] }>;
};

/**
 * What a line can start by name, each by its number in `functions`: the
 * rule an event would start (`do when I start`), the family's own steps
 * for one (`parent when I start`), both by scriptRuleKey, and the family's
 * functions that aren't secret (`parent cheer`).
 */
type StartedCode = {
  rules: ReadonlyMap<string, number>;
  familyRules: ReadonlyMap<string, number>;
  familyFunctions: ReadonlyMap<string, { fn: number; params: string[] }>;
};

type CompiledFunctions = {
  code: readonly (readonly ScriptInstruction[])[];
  names: ReadonlyMap<string, { fn: number; params: string[] }>;
};

/** The functions a script can call, by name: which they are in `functions`. */
type FunctionNames = Map<string, { fn: number; params: string[] }>;

/**
 * Makes the functions of the libraries a script imports ready to run, after
 * those in `code`, and gives the ones it can call. Each library is linked
 * once, against its own functions and imports: a call in one never finds a
 * function of the script that imports it.
 */
function linkLibraries(
  libraries: readonly ScriptLibrary[],
  code: (readonly ScriptInstruction[])[],
  linked: Map<string, FunctionNames>,
): FunctionNames {
  const callable: FunctionNames = new Map();
  for (const { name, words, imports } of libraries) {
    let names = linked.get(name);
    if (!names) {
      names = linkLibraries(imports, code, linked);
      const from = code.length;
      for (const [index, word] of words.entries())
        names.set(word.name, { fn: from + index, params: word.params });
      for (const word of words) code.push(compile(word.body, [], [], names));
      linked.set(name, names);
    }
    // (Two libraries' functions with one name: a line can't call either.)
    for (const word of words) {
      const known = names.get(word.name)!;
      if (!word.secret && !callable.has(word.name))
        callable.set(word.name, known);
    }
  }
  return callable;
}

/** The marks that part a program's key (see ScriptPrograms.program). */
const KEY_MARKS = /[\u0000-\u0008]/;

/** Rules with this key are the same rule: the same event, the same words. */
function ruleKey(rule: ScriptRule): string {
  return scriptRuleKey(rule.event);
}

/** The scripts a script can call the functions of. */
export type ScriptProgramWith = {
  /**
   * A script every script in the game can call the functions of, and whose
   * it is: a game's own, say.
   */
  shared?: { source: string; owner: ScriptOwner };
  /** The script of the family its owner is in, joined to its own. */
  family?: string;
  /** This is the shared script itself: a step in it may be any owner's. */
  lends?: boolean;
};

/**
 * What stands for an owner in its programs' keys: `before` the script's
 * text and `after` it. Two owners that say the same must read every script
 * the same. A game that keeps its states in saves must never change it.
 */
export type ScriptOwnerMarks = (owner: ScriptOwner) => {
  before: string;
  after: string;
};

/** Something kept for the last `most` keys asked for. */
class Kept<Value> {
  private readonly values = new Map<string, Value>();

  constructor(private readonly most: number) {}

  get(key: string): Value | undefined {
    const value = this.values.get(key);
    if (value === undefined) return undefined;
    // Used again: it goes to the back of the line, so the one dropped when
    // it's full is the one unused for longest.
    this.values.delete(key);
    this.values.set(key, value);
    return value;
  }

  set(key: string, value: Value): Value {
    if (this.values.size >= this.most)
      this.values.delete(this.values.keys().next().value!);
    this.values.set(key, value);
    return value;
  }

  of(key: string, make: () => Value): Value {
    return this.get(key) ?? this.set(key, make());
  }
}

const MOST_PROGRAMS = 256;
const MOST_SHARED = 16;
const MOST_FAMILIES = 32;

/** The programs of one game's scripts, each made once and kept. */
export class ScriptPrograms {
  private readonly programs = new Kept<ScriptProgram>(MOST_PROGRAMS);
  /** The words each owner can use, by scriptOwnerKey: worked out once. */
  private readonly allowed = new Kept<ReadonlySet<string>>(MOST_PROGRAMS);
  /** The shared script's functions, as they are read and as they run. */
  private readonly sharedRead = new Kept<ParsedScript>(MOST_SHARED);
  private readonly sharedCode = new Kept<CompiledFunctions>(MOST_SHARED);
  private readonly families = new Kept<ReturnType<ScriptPrograms["read"]>>(
    MOST_FAMILIES,
  );
  /** The messages each program listens for, by its key. */
  private readonly heardByKey = new Map<number, ReadonlySet<string>>();
  /** The words that make a @variable of the script's own (`my @x is …`). */
  private readonly ownWords: ReadonlySet<string>;

  constructor(
    private readonly splat: SplatScript,
    private readonly marks: ScriptOwnerMarks = (owner) => ({
      before: scriptOwnerKey(owner),
      after: "",
    }),
    /** The scripts others can import, by name. */
    private readonly sources?: ScriptSources,
  ) {
    this.ownWords = new Set(
      splat.words.filter((word) => word.own).map((word) => word.id),
    );
  }

  /** Whether the program with this key has a rule for a message. */
  hears(program: number, name: string): boolean {
    return this.heardByKey.get(program)?.has(name) === true;
  }

  private allowedWords(owner: ScriptOwner): ReadonlySet<string> {
    return this.allowed.of(
      scriptOwnerKey(owner),
      () =>
        new Set(
          this.splat.words
            .filter((word) => scriptWordFits(this.splat, word, owner))
            .map((word) => word.id),
        ),
    );
  }

  private read(source: string, owner: ScriptOwner, scopes: ScriptScopes) {
    return this.splat.parse(source, { owner, scopes, sources: this.sources });
  }

  /**
   * The libraries a script needs, for the keys of what is made from it: ""
   * for one that imports nothing, so its key is what it always was.
   */
  private librariesKey(source: string | undefined): string {
    const libraries = source
      ? scriptLibrarySources(this.splat, source, this.sources)
      : [];
    return libraries.length ? `\n\u0006${JSON.stringify(libraries)}` : "";
  }

  private sharedKey(shared: NonNullable<ScriptProgramWith["shared"]>) {
    return (
      `${scriptOwnerKey(shared.owner)}\n${shared.source}` +
      this.librariesKey(shared.source)
    );
  }

  /** The shared script, for the functions it makes, read once. */
  private readShared(shared: NonNullable<ScriptProgramWith["shared"]>) {
    return this.sharedRead.of(this.sharedKey(shared), () =>
      this.read(shared.source, shared.owner, { lends: true }),
    );
  }

  private functionsOf(
    shared: NonNullable<ScriptProgramWith["shared"]>,
    words: readonly ScriptOwnWord[],
  ): CompiledFunctions {
    return this.sharedCode.of(this.sharedKey(shared), () => {
      const code: (readonly ScriptInstruction[])[] = [];
      const inside = linkLibraries(
        this.readShared(shared).imports ?? [],
        code,
        new Map(),
      );
      const from = code.length;
      const names = new Map(
        words.map((word, index) => [
          word.name,
          { fn: from + index, params: word.params },
        ]),
      );
      const known = new Map([...inside, ...names]);
      for (const word of words) code.push(compile(word.body, [], [], known));
      return { code, names };
    });
  }

  /** Whether a setting is a `my @x is …`. */
  private isOwnVariableLine(command: ScriptCommand): boolean {
    return (
      this.ownWords.has(command.word) && command.args.variable !== undefined
    );
  }

  /**
   * A family member's settings: the family's, each `my @x is …` swapped for
   * the member's own `my @x` line when it has one, so the family's later
   * lines (`my opacity is @opacity`) see the member's value; then the
   * member's other lines.
   */
  private familySetup(
    family: readonly ScriptCommand[],
    own: readonly ScriptCommand[],
  ): ScriptCommand[] {
    const mine = new Map<string, ScriptCommand>();
    for (const command of own)
      if (this.isOwnVariableLine(command) && !mine.has(command.args.variable!))
        mine.set(command.args.variable!, command);
    const used = new Set<ScriptCommand>();
    const setup = family.map((command) => {
      const swapped = this.isOwnVariableLine(command)
        ? mine.get(command.args.variable!)
        : undefined;
      if (!swapped) return command;
      used.add(swapped);
      return swapped;
    });
    return [...setup, ...own.filter((command) => !used.has(command))];
  }

  /** A script read and made ready to run; the same text is read only once. */
  program(
    source: string,
    owner: ScriptOwner,
    given: ScriptProgramWith = {},
  ): ScriptProgram {
    // A script that can call the shared script's functions is keyed by them.
    // (One that makes none still counts when it stops the game.)
    const shared =
      given.shared &&
      (scriptLearns(given.shared.source) ||
        this.splat.stops(given.shared.source, this.sources).length > 0)
        ? given.shared
        : undefined;
    const learns = shared?.source;
    const family = given.family?.trim() ? given.family : undefined;
    const { before, after } = this.marks(owner);
    const key =
      `compiler:${SCRIPT_COMPILER_VERSION}\n${before}\n${source}${after}` +
      (learns ? `\n\u0000${learns}` : "") +
      (family ? `\n\u0005${family}` : "") +
      // Text that holds one of the marks above could pass for another
      // script's parts: its own length tells them apart.
      (KEY_MARKS.test(source) ||
      (learns && KEY_MARKS.test(learns)) ||
      (family && KEY_MARKS.test(family))
        ? `\n\u0004${source.length}` + (family ? `,${learns?.length ?? 0}` : "")
        : "") +
      [source, learns, family].map((each) => this.librariesKey(each)).join("");
    return this.programs.of(key, () => {
      const program = this.make(source, owner, hashText(key), {
        shared,
        family,
        lends: given.lends,
      });
      if (this.heardByKey.size >= MOST_PROGRAMS * 4) this.heardByKey.clear();
      this.heardByKey.set(program.key, new Set(program.heard.keys()));
      return program;
    });
  }

  /** The program of a script that stops the game: it does nothing. */
  private idle(
    owner: ScriptOwner,
    key: number,
    stops: readonly ScriptProblem[],
  ): ScriptProgram {
    return {
      owner,
      key,
      stops,
      setup: [],
      rules: [],
      functions: [],
      rulesAt: 0,
      tellable: new Map(),
      learned: new Map(),
      tracks: false,
      listens: new Set(),
      heard: new Map(),
      allowed: this.allowedWords(owner),
      uses: new Set(),
    };
  }

  private make(
    source: string,
    owner: ScriptOwner,
    key: number,
    { shared, family, lends }: ScriptProgramWith,
  ): ScriptProgram {
    const scopes: ScriptScopes = {
      ...(shared ? { shared: this.readShared(shared).words } : {}),
      ...(lends ? { lends } : {}),
    };
    // The family's script, read as this owner's.
    const ofFamily = family
      ? this.families.of(
          `${scriptOwnerKey(owner)}\n${shared?.source ?? ""}\u0000${family}` +
            this.librariesKey(shared?.source) +
            this.librariesKey(family),
          () => this.read(family, owner, { ...scopes, isFamily: true }),
        )
      : undefined;
    const parsed = this.read(source, owner, {
      ...scopes,
      ...(family && ofFamily
        ? {
            family: {
              words: ofFamily.words,
              rules: new Set(ofFamily.rules.map(ruleKey)),
              variables: scriptOwnVariables(this.splat, family),
            },
          }
        : {}),
    });
    const stops = [
      ...parsed.problems,
      ...(ofFamily?.problems ?? []),
      ...(shared ? this.readShared(shared).problems : []),
    ].filter((problem) => problem.stops);
    if (stops.length) return this.idle(owner, key, stops);
    const familyWords = ofFamily?.words ?? [];
    // The shared functions call only each other; the script's own can call
    // the family's and the shared too, its own winning when they share a
    // name, and the family's over the shared.
    const common = shared
      ? this.functionsOf(shared, parsed.sharedWords)
      : { code: [], names: new Map() };
    const functions = [...common.code];
    const linked = new Map<string, FunctionNames>();
    const ofLibraries = linkLibraries(parsed.imports ?? [], functions, linked);
    const familyLibraries = linkLibraries(
      ofFamily?.imports ?? [],
      functions,
      linked,
    );
    const before = functions.length;
    const familyAt = (index: number) => before + index;
    const ownAt = (index: number) => before + familyWords.length + index;
    const names = new Map([...common.names, ...ofLibraries]);
    familyWords.forEach((word, index) => {
      if (!word.secret)
        names.set(word.name, { fn: familyAt(index), params: word.params });
    });
    parsed.words.forEach((word, index) =>
      names.set(word.name, { fn: ownAt(index), params: word.params }),
    );
    // The family's own code calls its secret functions too, and the
    // owner's functions in place of the family's others.
    const familyNames = new Map([...common.names, ...familyLibraries]);
    familyWords.forEach((word, index) =>
      familyNames.set(word.name, { fn: familyAt(index), params: word.params }),
    );
    parsed.words.forEach((word, index) => {
      if (!familyWords.some((each) => each.secret && each.name === word.name))
        familyNames.set(word.name, { fn: ownAt(index), params: word.params });
    });
    // Every rule has a place among the functions too, for the lines that
    // start one by name: the places are worked out before anything is
    // compiled, since a function may start a rule. A family's rule that the
    // member's own hides has a second place, for the family's own steps.
    const joined = joinRules(ofFamily?.rules ?? [], parsed.rules);
    const rulesAt = before + familyWords.length + parsed.words.length;
    const hidden = joined.filter((rule) => rule.family && rule.own);
    const started = {
      rules: new Map<string, number>(),
      familyRules: new Map<string, number>(),
      familyFunctions: new Map(
        familyWords.flatMap((word, index) =>
          word.secret
            ? []
            : [[word.name, { fn: familyAt(index), params: word.params }]],
        ),
      ),
    };
    joined.forEach((rule, index) => {
      const key = ruleKey(rule.first);
      if (!started.rules.has(key)) started.rules.set(key, rulesAt + index);
      if (rule.family && !started.familyRules.has(key))
        started.familyRules.set(
          key,
          rule.own
            ? rulesAt + joined.length + hidden.indexOf(rule)
            : rulesAt + index,
        );
    });
    functions.push(
      ...familyWords.map((word) =>
        compile(word.body, [], [], familyNames, undefined, started),
      ),
      ...parsed.words.map((word) =>
        compile(word.body, [], [], names, undefined, started),
      ),
    );
    const tellable = new Map<string, { fn: number; params: string[] }>();
    if (shared)
      for (const word of parsed.sharedWords) {
        const known = common.names.get(word.name);
        if (known && !word.secret) tellable.set(word.name, known);
      }
    familyWords.forEach((word, index) => {
      if (word.secret) tellable.delete(word.name);
      else
        tellable.set(word.name, { fn: familyAt(index), params: word.params });
    });
    for (const word of parsed.words) {
      const known = names.get(word.name);
      if (word.secret || !known) tellable.delete(word.name);
      else tellable.set(word.name, known);
    }
    const rules = joined.map(({ family: fromFamily, own, first }) => {
      const code: ScriptInstruction[] = [];
      if (own)
        compile(
          own.body,
          code,
          [],
          names,
          fromFamily
            ? { body: fromFamily.body, functions: familyNames }
            : undefined,
          started,
        );
      else if (fromFamily)
        compile(fromFamily.body, code, [], familyNames, undefined, started);
      return {
        event: first.event.word,
        args: first.event.args,
        code,
        ...(first.event.args.id === undefined
          ? {}
          : {
              idKey: scriptIdKey(first.event.args.id),
              thingKey: scriptThingKey(first.event.args.id),
            }),
        written: (own ?? first).written,
        ...(fromFamily?.log || own?.log ? { log: true as const } : {}),
      };
    });
    // (The same steps as the rules', so a started rule is its rule.)
    functions.push(
      ...rules.map((rule) => rule.code),
      ...hidden.map((rule) =>
        compile(rule.family!.body, [], [], familyNames, undefined, started),
      ),
    );
    const setup = compile(
      ofFamily ? this.familySetup(ofFamily.setup, parsed.setup) : parsed.setup,
      [],
    );
    const files = filesOf(setup);
    return {
      owner,
      key,
      setup,
      ...(files.length ? { files } : {}),
      rules,
      functions,
      rulesAt,
      tellable,
      learned: names,
      tracks: (this.splat.vocabulary.everyRule ?? []).some((test) =>
        scriptOwnerIs(owner, test),
      ),
      listens: new Set(rules.map((rule) => rule.event)),
      heard: heardRules(rules),
      allowed: this.allowedWords(owner),
      uses: new Set(
        [setup, ...rules.map((rule) => rule.code), ...functions].flatMap(
          (code) =>
            code.flatMap((instruction) =>
              instruction.op === "do" ? [instruction.word] : [],
            ),
        ),
      ),
    };
  }
}

type JoinedRule = { family?: ScriptRule; own?: ScriptRule; first: ScriptRule };

/**
 * A family's rules and its member's, as one script's. The member's rule for
 * the same event hides the family's, as a class's own method hides its
 * parent's; its `parent` lines run the family's steps where they
 * are.
 */
function joinRules(
  family: readonly ScriptRule[],
  own: readonly ScriptRule[],
): JoinedRule[] {
  const joined = new Map<string, JoinedRule>();
  const order: JoinedRule[] = [];
  for (const rule of family) {
    const entry: JoinedRule = { family: rule, first: rule };
    order.push(entry);
    if (!joined.has(ruleKey(rule))) joined.set(ruleKey(rule), entry);
  }
  for (const rule of own) {
    const entry = joined.get(ruleKey(rule));
    if (entry && !entry.own) entry.own = rule;
    else order.push({ own: rule, first: rule });
  }
  return order;
}
