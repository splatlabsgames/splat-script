/**
 * Checks on paths, "@people.@who.met": where one can't go, and what a
 * record can't hold.
 */
import type {
  ScriptCommand,
  ScriptOwnWord,
  ScriptRule,
  ScriptStatement,
} from "../ast";
import { SCRIPT_ME_ID, variableOfScriptId } from "../ids";
import type { SplatScript } from "../language";
import { scriptVariableShown } from "../lexer";
import { readPathVariable } from "../paths";
import type { ScriptArgs, ScriptValueArg } from "../phrases";
import { type ScriptProblem, scriptSaid } from "../problems";
import { scriptWordOf } from "../words";
import { eachScriptStatement } from "./steps";

/** The thing or family a value is written as, `{Baker}`, if it's one. */
function thingWritten(value: ScriptValueArg | undefined): string | undefined {
  if (typeof value !== "object" || value === null || !("id" in value))
    return undefined;
  if (value.id === SCRIPT_ME_ID) return "me";
  return variableOfScriptId(value.id) === undefined ? value.id : undefined;
}

export function pathProblems(
  splat: SplatScript,
  setup: readonly ScriptCommand[],
  rules: readonly Pick<ScriptRule, "body">[],
  words: readonly ScriptOwnWord[],
  lines: readonly string[],
): ScriptProblem[] {
  const problems: ScriptProblem[] = [];
  const error = (
    line: number,
    code: string,
    data: Record<string, string | number>,
  ) => {
    const written = lines[line - 1] ?? "";
    problems.push({
      line,
      start: written.length - written.trimStart().length,
      end: written.trimEnd().length,
      severity: "error",
      ...scriptSaid(splat, code, data),
    });
  };
  const check = (word: string, args: ScriptArgs, line: number) => {
    if (args.variable === undefined) return;
    const path = readPathVariable(args.variable);
    if (word === "remove_item" && !path) {
      error(line, "remove.needs-path", {
        variable: scriptVariableShown(splat, args.variable),
      });
      return;
    }
    if (!path) return;
    const { own, declares } = scriptWordOf(splat, word);
    if (own || declares) {
      error(line, "path.not-here", {
        path: scriptVariableShown(splat, args.variable),
        variable: scriptVariableShown(splat, path.base),
      });
      return;
    }
    // A name on the way: what it's in is a record, all the way down.
    const thing = thingWritten(args.value);
    if (
      thing !== undefined &&
      path.steps.some((step) => typeof step === "string")
    )
      error(line, "record.no-things", { id: thing });
  };
  const visit = (statement: ScriptStatement) => {
    if (statement.type === "command")
      check(statement.word, statement.args, statement.line);
    else if (statement.type === "tell" && statement.command)
      check(statement.command.word, statement.command.args, statement.line);
  };
  eachScriptStatement(setup, visit);
  for (const { body } of [...rules, ...words]) eachScriptStatement(body, visit);
  return problems;
}
