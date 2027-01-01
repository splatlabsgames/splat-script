import {
  groupLines,
  lexScript,
  readScriptPhrase,
  type ScriptCall,
  type ScriptCommand,
  type ScriptProblem,
} from "@splatlabsgames/splat-script-legacy";
import { commentStart } from "../lexer";
import type { MigrationContext, MigrationEdit, MigrationNote } from "./convert";
import { asLegacyReading, legacyMigrationLanguage } from "./structure";

/** Expand valid legacy clauses using their parsed commands and inherited timing. */
export function compactSettings(
  source: string,
  context: MigrationContext,
  edits: MigrationEdit[],
  notes: MigrationNote[],
): Map<number, string> {
  const result = new Map<number, string>();
  if (!context.reading) return result;
  const legacy = legacyMigrationLanguage(context.vocabulary, context.previous);
  const parsed = legacy.parse(
    source,
    asLegacyReading(context.legacyReading ?? context.reading),
  );
  const commands = new Map<number, ScriptCommand[]>();
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!value || typeof value !== "object") return;
    if (
      "type" in value &&
      value.type === "command" &&
      "part" in value &&
      value.part
    ) {
      const command = value as ScriptCommand;
      const list = commands.get(command.line) ?? [];
      list.push(command);
      commands.set(command.line, list);
    }
    Object.values(value).forEach(visit);
  };
  visit(parsed);
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const read = (text: string): ScriptCall | null => {
    const lexed = lexScript(legacy, text);
    const line = groupLines(legacy, lexed.tokens, lexed.lines)[0];
    if (!line || lexed.problems.length) return null;
    const problems: ScriptProblem[] = [];
    const call = readScriptPhrase(
      legacy,
      line.tokens,
      { ...line.text, number: 1 },
      ["look"],
      context.reading!.owner,
      problems,
    );
    return problems.some((problem) => problem.severity === "error")
      ? null
      : call;
  };
  for (const [number, calls] of commands) {
    if (calls.length < 2) continue;
    const original = lines[number - 1]!;
    const fail = () =>
      notes.push({
        line: number,
        start: 0,
        end: original.length,
        severity: "warning",
        message:
          "These combined settings need review before they can be split into separate assignments.",
      });
    if (
      calls.some((call) => call.part?.line !== number) ||
      parsed.problems.some(
        (problem) => problem.line === number && problem.severity === "error",
      )
    ) {
      fail();
      continue;
    }
    const first = original.slice(calls[0]!.part!.start, calls[0]!.part!.end);
    const lead = first
      .slice(0, first.search(/\s+is\b/i))
      .trim()
      .split(/\s+/);
    if (lead[0]?.toLowerCase() !== "my") {
      fail();
      continue;
    }
    const last = calls.at(-1)!;
    const finalClause = original.slice(last.part!.start, last.part!.end);
    const timed =
      /\s+(?:over\s+|(?:very\s+)?(?:slowly|quickly)\b)[\s\S]*$/i.exec(
        finalClause,
      )?.[0];
    const output: string[] = [];
    for (const call of calls) {
      const clause = original.slice(call.part!.start, call.part!.end).trim();
      const candidates = /^my\b/i.test(clause)
        ? [clause]
        : lead.map(
            (_, index) =>
              `${lead.slice(0, lead.length - index).join(" ")} ${clause}`,
          );
      let found: string | undefined;
      for (const candidate of candidates) {
        const read1 = read(candidate);
        if (!read1 || read1.word !== call.word) continue;
        const needsTiming =
          (call.args.overSeconds !== undefined &&
            read1.args.overSeconds === undefined) ||
          (call.args.timing !== undefined && read1.args.timing === undefined);
        const full = needsTiming && timed ? candidate + timed : candidate;
        const read2 = read(full);
        if (!read2 || JSON.stringify(read2.args) !== JSON.stringify(call.args))
          continue;
        found = full.replace(/\s+is\b/i, " =");
        break;
      }
      if (!found) break;
      const prefix = /^\s*(?:(?:log|debug)\s+)?/i.exec(original)![0];
      output.push(prefix + found);
    }
    if (output.length !== calls.length) {
      fail();
      continue;
    }
    const comment = commentStart(original);
    if (comment >= 0)
      output[output.length - 1] += ` ${original.slice(comment)}`;
    const replacement = output.join("\n");
    result.set(number, replacement);
    edits.push({
      line: number,
      start: 0,
      end: original.length,
      old: original,
      replacement,
      reason: "split-settings",
    });
  }
  return result;
}
