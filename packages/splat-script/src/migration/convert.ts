import {
  eachScriptStatement,
  scriptLearnedFunctions,
  type ScriptCommand,
  type ScriptTell,
} from "@splatlabsgames/splat-script-legacy";
import { commentStart, lexStrictScript, scriptQuotedParts } from "../lexer";
import {
  strictSyntaxProblems,
  type StrictSyntaxProblem,
} from "../strict-validation";
import {
  asLegacyReading,
  asPreviousReading,
  explicitBlockEndings,
  legacyMigrationTree,
  legacyMigrationLanguage,
  previousMigrationLanguage,
} from "./structure";
import { convertWords } from "./words";
import { readPropertyVariable } from "../lexer";
import { compactSettings } from "./settings";
import { migrationExecutionMatches } from "./equivalence";
import type { Vocabulary } from "../vocabulary";
import type { ScriptOwner } from "../words";
import type { ScriptReadContext } from "../reading";

export type MigrationContext = {
  vocabulary?: Vocabulary;
  /**
   * The syntax generation the script is of: 1 (before 0.4) or 2 (from 0.4
   * to 0.15). Absent: 2.
   */
  from?: 1 | 2;
  /**
   * The game's vocabulary as generation 2 had it: the one its last release
   * of that generation gave. Absent: today's, which does for a game whose
   * own words didn't change (see Vocabulary.was).
   */
  previous?: object;
  /**
   * The generation to stop at. 2, for a script of generation 1: only the
   * first step is taken. Absent: today's.
   */
  stop?: 2;
  /** Supply the same owner, IDs and shared functions used by the host. */
  reading?: { owner: ScriptOwner } & ScriptReadContext;
  /** Related scripts as generation 2 had them, when their scopes differ. */
  previousReading?: { owner: ScriptOwner } & ScriptReadContext;
  /** Original related scripts of generation 1, when their converted scopes differ. */
  legacyReading?: { owner: ScriptOwner } & ScriptReadContext;
};

export type MigrationEdit = {
  line: number;
  start: number;
  end: number;
  old: string;
  replacement: string;
  /**
   * The step that made it, for a script of generation 1: 1 is from 1 to
   * 2, and its place is in the original. 2 is from 2 to 3, and its place
   * is in what the first step wrote.
   */
  step?: 1 | 2;
  reason:
    | "comparison-operator"
    | "equality-operator"
    | "bare-end"
    | "review-required"
    | "explicit-end"
    | "assignment-expression"
    | "named-binding"
    | "list-separator"
    | "split-settings"
    | "call-with"
    | "test-label"
    | "message-words";
};

export type MigrationStatus =
  "current" | "converted" | "needs-review" | "invalid";

export type MigrationNote = {
  line: number;
  start: number;
  end: number;
  message: string;
  severity: "info" | "warning" | "error";
  /** Coordinates refer to the original or converted source. */
  target?: "source" | "converted";
};

export type MigrationResult = {
  status: MigrationStatus;
  /** Full contextual validation and, for changed source, execution-tree equivalence. */
  verified: boolean;
  source: string;
  converted: string;
  edits: MigrationEdit[];
  notes: MigrationNote[];
  strictProblems: StrictSyntaxProblem[];
};

const COMPARISON =
  /\bis\s+(not\s+)?(less\s+than|fewer\s+than|more\s+than|greater\s+than|at\s+least|at\s+most|under|below|over|above|within)\b/gi;
const EQUALITY =
  /\b(?:is|equals)\s+(not\s+)?(?=(?:@[_a-z\d]+|-?\d+(?:\.\d+)?%?|"|\{|(?:yes|no|nothing)\b))/gi;
const ASSIGNMENT =
  /^(\s*(?:(?:shared|my)\s+)?(?:@[_a-z\d]+|(?:the\s+)?\{[^}]*\}(?:'s)?\s+@[_a-z\d]+|[a-z][a-z\d]*(?:\s+[a-z][a-z\d]*)*))\s+is\b/i;
const BARE_END = /^([ \t]*)end\s+(?:if|repeat|when|every|after|learn)\s*$/i;
const IF_THEN = /\bthen\s*$/i;
function unquotedLine(line: string): string {
  const comment = commentStart(line);
  const code = comment < 0 ? line : line.slice(0, comment);
  return scriptQuotedParts(code)
    .map((part) =>
      part.quoted
        ? `"${" ".repeat(Math.max(0, part.text.length - 2))}"`
        : part.text.replace(
            /\{[^}]*\}/g,
            (id) => `{${" ".repeat(id.length - 2)}}`,
          ),
    )
    .join("");
}

function isConditionLine(code: string): boolean {
  return /^\s*(?:if|else\s+if|repeat\s+until|every\b|when\b|test\b)/i.test(
    code,
  );
}

function isAssignmentLine(code: string): boolean {
  return ASSIGNMENT.test(code);
}

/** The worse of two steps' statuses. */
const STATUS_ORDER: readonly MigrationStatus[] = [
  "current",
  "converted",
  "needs-review",
  "invalid",
];

/**
 * Converts a script of an older syntax generation to today's. One of
 * generation 2 has its words changed (convertWords). One of generation 1
 * is first made one of generation 2, and then goes the same way.
 */
export function convertScript(
  source: string,
  context: MigrationContext = {},
): MigrationResult {
  if (context.from !== 1) return convertWords(source, context);
  const first = convertGrammar(source, context);
  if (context.stop === 2) return first;
  const second = convertWords(first.converted, context);
  return {
    status:
      STATUS_ORDER[
        Math.max(
          STATUS_ORDER.indexOf(first.status),
          STATUS_ORDER.indexOf(second.status),
        )
      ]!,
    verified: first.verified && second.verified,
    source,
    converted: second.converted,
    edits: [
      ...first.edits.map((edit) => ({ ...edit, step: 1 as const })),
      ...second.edits.map((edit) => ({ ...edit, step: 2 as const })),
    ],
    notes: [
      ...first.notes,
      // (The second step's "source" is what the first step wrote.)
      ...second.notes.map((note) => ({
        ...note,
        target: "converted" as const,
      })),
    ],
    strictProblems: second.strictProblems,
  };
}

/**
 * The first step: the unambiguous, span-preserving part of generation 1's
 * grammar made generation 2's, and checked with the reader of generation 2.
 */
function convertGrammar(
  source: string,
  context: MigrationContext,
): MigrationResult {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const current = context.reading
    ? previousMigrationLanguage(context.vocabulary, context.previous)
    : undefined;
  const reading = context.reading
    ? asPreviousReading(context.previousReading ?? context.reading)
    : undefined;
  if (current && reading) {
    const parsed = current.parseStrict(source, reading);
    if (!parsed.problems.some((problem) => problem.severity === "error")) {
      return {
        verified: true,
        status: parsed.problems.some(
          (problem) => problem.severity === "warning",
        )
          ? "needs-review"
          : "current",
        source,
        converted: source,
        edits: [],
        notes: parsed.problems.map((problem) => ({
          ...problem,
          severity: problem.severity === "tip" ? "info" : problem.severity,
        })),
        strictProblems: [],
      };
    }
  }
  const legacy = legacyMigrationLanguage(context.vocabulary, context.previous);
  const tree = legacyMigrationTree(
    source,
    context.vocabulary,
    context.previous,
  );
  const before = context.reading
    ? legacy.parse(
        source,
        asLegacyReading(context.legacyReading ?? context.reading),
      )
    : undefined;
  const commands = new Map<number, ScriptCommand | ScriptTell>();
  if (before) {
    const visit = (
      statement: Parameters<Parameters<typeof eachScriptStatement>[1]>[0],
    ) => {
      if (statement.type === "command" || statement.type === "tell")
        commands.set(statement.line, statement);
    };
    eachScriptStatement(before.setup, visit);
    for (const rule of before.rules) eachScriptStatement(rule.body, visit);
    for (const word of before.words) eachScriptStatement(word.body, visit);
  }
  const learned = [
    ...scriptLearnedFunctions(legacy, source),
    ...(context.reading?.scopes?.shared ?? []),
    ...(context.reading?.scopes?.family?.words ?? []),
    ...(context.reading?.scopes?.own ?? []),
    ...[...commands.values()].flatMap((statement) =>
      statement.type === "tell" &&
      !statement.command &&
      statement.name &&
      statement.values?.length
        ? [
            {
              name: statement.name,
              params: statement.values.map((_, index) => String(index)),
            },
          ]
        : [],
    ),
    ...[...(context.reading?.ids?.values() ?? [])].flatMap(
      (id) => id.words ?? [],
    ),
  ]
    .filter((word) => word.params.length > 0)
    .sort((a, b) => b.name.length - a.name.length);
  const edits: MigrationEdit[] = [];
  const notes: MigrationNote[] = [];
  const settings = compactSettings(source, context, edits, notes);
  const output = lines.map((line, lineIndex) => {
    const lineNumber = lineIndex + 1;
    const tokens =
      tree.lines.find((part) => part.number === lineNumber)?.tokens ?? [];
    const statement = commands.get(lineNumber);
    const command = statement?.type === "tell" ? statement.command : statement;
    const definition = current?.words.find((word) => word.id === command?.word);
    if (settings.has(lineNumber)) return settings.get(lineNumber)!;
    const code = unquotedLine(line).replace(
      /^(\s*)(?:log|debug)\s+/i,
      (prefix) => " ".repeat(prefix.length),
    );
    const bareEnd = BARE_END.exec(code);
    if (bareEnd) {
      const start = bareEnd[1]!.length;
      const end = code.trimEnd().length;
      const old = line.slice(start, end);
      edits.push({
        line: lineNumber,
        start,
        end,
        old,
        replacement: "end",
        reason: "bare-end",
      });
      return `${line.slice(0, start)}end${line.slice(end)}`;
    }

    const namedBindings = [...code.matchAll(/@[_a-z\d]+\s+(is)\b/gi)]
      .filter((match) => code.slice(0, match.index).match(/\bwith\b/i))
      .map((match) => ({
        start: match.index + match[0].lastIndexOf(match[1]!),
        end: match.index + match[0].length,
      }));
    const replacements: {
      start: number;
      end: number;
      replacement: string;
      reason: MigrationEdit["reason"];
    }[] = [];
    // An unnamed test's displayed label is its original condition text.
    // Make that label explicit so conversion preserves results and saved reports.
    const unnamedTest = /^(\s*)test\s+(?=if\b)/i.exec(code);
    if (
      unnamedTest &&
      command?.word === "test" &&
      typeof command.args.text === "string"
    ) {
      const at = unnamedTest[0].length;
      replacements.push({
        start: at,
        end: at,
        replacement: `${JSON.stringify(command.args.text)} `,
        reason: "test-label",
      });
    }
    const increment =
      /^(\s*)((?:(?:shared|my)\s+)?@[_a-z\d]+|(?:the\s+)?\{[^}]*\}(?:'s)?\s+@[_a-z\d]+|my\s+[a-z][a-z\d ]*)\s+goes\s+(up|down)\s+by\s+(.+?)\s*$/i.exec(
        code,
      );
    if (
      increment &&
      (!/^my\s+[a-z]/i.test(increment[2]!) ||
        command?.word === "goes_up_by" ||
        command?.word === "goes_down_by")
    ) {
      const start = increment[1]!.length;
      const valueStart = code.indexOf(
        increment[4]!,
        start + increment[2]!.length,
      );
      const value = line.slice(valueStart, valueStart + increment[4]!.length);
      const variable = line.slice(start, start + increment[2]!.length);
      replacements.push({
        start,
        end: valueStart + increment[4]!.length,
        replacement: `${variable} = ${variable} ${increment[3]!.toLowerCase() === "up" ? "+" : "-"} (${value})`,
        reason: "assignment-expression",
      });
    }
    const initializer =
      /^(\s*(?:(?:shared|my)\s+)?@[_a-z\d]+)\s+(starts\s+at)\b/i.exec(code);
    if (initializer)
      replacements.push({
        start: initializer[1]!.length,
        end: initializer[0].length,
        replacement: " =",
        reason: "assignment-expression",
      });
    const setting =
      /^(\s*(?:secret\s+(?:my\s+)?@[_a-z\d]+|\{[^}]*\}\s+(?:boss music|win music|starting lives)))\s+is\b/i.exec(
        code,
      );
    if (setting)
      replacements.push({
        start: setting[1]!.length,
        end: setting[0].length,
        replacement: " =",
        reason: "assignment-expression",
      });
    if (isConditionLine(code) || /\bwhether\b/i.test(code)) {
      for (const match of code.matchAll(COMPARISON)) {
        // A registered game predicate can also contain "is above/within".
        // Only the pinned lexer can tell a readable property from an ID.
        const left = [...tokens]
          .reverse()
          .find((token) => token.end <= match.index);
        // Some vocabularies read a count directly from an ID rather than
        // folding it into a property token. Full old/new tree equivalence
        // below still has to prove that the rewritten count means the same.
        const count = /\b(?:the\s+)?remaining\s+\{[^}]*\}\s*$/i.exec(
          code.slice(0, match.index),
        );
        if (
          !left ||
          (!count &&
            !["variable", "math", "group", "result", "number", "text"].includes(
              left.type,
            ))
        )
          continue;
        const phrase = match[2]!.toLowerCase().replace(/\s+/g, " ");
        const operator =
          phrase === "less than" ||
          phrase === "fewer than" ||
          phrase === "under" ||
          phrase === "below"
            ? "<"
            : phrase === "at least"
              ? ">="
              : phrase === "at most" || phrase === "within"
                ? "<="
                : ">";
        if (match[1])
          replacements.push({
            start: count?.index ?? left.start,
            end: count?.index ?? left.start,
            replacement: "not ",
            reason: "comparison-operator",
          });
        replacements.push({
          start: match.index,
          end: match.index + match[0].length,
          replacement: operator,
          reason: "comparison-operator",
        });
      }
      const conditionStart = /\bwhether\b/i.exec(code)?.index ?? 0;
      for (const match of code.matchAll(EQUALITY)) {
        if (
          match.index < conditionStart ||
          namedBindings.some((binding) => binding.start === match.index)
        )
          continue;
        replacements.push({
          start: match.index,
          end: match.index + match[0].length,
          replacement: match[1] ? "!= " : "== ",
          reason: "equality-operator",
        });
      }
    }
    // The pinned reader resolves readable properties to value tokens. This
    // covers comparisons such as "the {Hero} column is my column" without
    // treating a registered predicate such as "{Door} is open" as equality.
    if (isConditionLine(code) || /\bwhether\b/i.test(code)) {
      const conditionStart = /\bwhether\b/i.exec(code)?.index ?? 0;

      tokens.forEach((token, index) => {
        if (
          token.type !== "word" ||
          !["is", "equals"].includes(token.value) ||
          !/^(?:is|equals)$/i.test(line.slice(token.start, token.end)) ||
          token.start < conditionStart ||
          namedBindings.some((binding) => binding.start === token.start)
        )
          return;
        if (
          replacements.some(
            (part) => part.start <= token.start && part.end > token.start,
          )
        )
          return;
        const before = tokens[index - 1];
        const next = tokens[index + 1];
        const negative = next?.type === "word" && next.value === "not";
        const after = tokens[index + (negative ? 2 : 1)];
        if (after?.type === "word" && ["in", "empty"].includes(after.value))
          return;
        const valueAfter =
          after &&
          ["variable", "math", "result", "number", "text", "id"].includes(
            after.type,
          );
        const propertyBefore =
          before?.type === "variable" && readPropertyVariable(before.value);
        const variableBefore = before?.type === "variable";
        if (!valueAfter && !propertyBefore && !variableBefore) return;
        const end = negative ? tokens[index + 1]!.end : token.end;
        replacements.push({
          start: token.start,
          end,
          replacement: negative ? "!=" : "==",
          reason: "equality-operator",
        });
      });
    }
    if (
      statement?.type === "tell" &&
      definition?.patterns.some((pattern) => pattern.includes(" = "))
    ) {
      const binding = /\bis\b/i.exec(code);
      if (binding)
        replacements.push({
          start: binding.index,
          end: binding.index + binding[0].length,
          replacement: "=",
          reason: "assignment-expression",
        });
    }
    // Two jump directions are separate clauses. Only change a command the
    // pinned parser actually recognized, never similarly named custom words.
    if (
      command &&
      ["jump_toward", "jump_away", "jump_direction"].includes(command.word)
    ) {
      const clause = /^\s*jump\s+up\b/i.test(code)
        ? /\s+(?=toward\b|away\b|at\b|left\b|right\b)/i.exec(code)
        : /\s+(?=up\b)/i.exec(code);
      if (clause && code[clause.index - 1] !== ",")
        replacements.push({
          start: clause.index,
          end: clause.index + clause[0].length,
          replacement: ", ",
          reason: "list-separator",
        });
    }
    if (!isConditionLine(code) && isAssignmentLine(code)) {
      const assignment = ASSIGNMENT.exec(code);
      if (assignment) {
        replacements.push({
          start: assignment[1]!.length,
          end: assignment[0].length,
          replacement: " =",
          reason: "equality-operator",
        });
      }
    }

    for (const binding of namedBindings)
      replacements.push({
        ...binding,
        replacement: "=",
        reason: "named-binding",
      });
    // Function names come from declarations and supplied host context. Never
    // infer an unknown word's arity from its spelling.
    if (!/^\s*(?:secret\s+)?learn\b/i.test(code)) {
      const tokens = lexStrictScript(line).tokens;
      for (let at = 0; at < tokens.length; at += 1) {
        for (const word of learned) {
          const parts = word.name.split(" ");
          if (
            !parts.every((part, index) => {
              const token = tokens[at + index];
              return token?.type === "word" && token.value === part;
            })
          )
            continue;
          const next = tokens[at + parts.length];
          if (
            !next ||
            next.type === "newline" ||
            next.type === "end-of-script" ||
            (next.type === "word" && next.value === "with")
          )
            break;
          const end = tokens[at + parts.length - 1]!.end;
          if (/^\s+$/.test(line.slice(end, next.start)))
            replacements.push({
              start: end,
              end: next.start,
              replacement: " with ",
              reason: "call-with",
            });
          break;
        }
      }
    }
    // Only value-to-value separators: never the words in a game choice such
    // as "black and white", nor boolean operators in a condition.
    if (!isConditionLine(code) && !/\bwhether\b/i.test(code)) {
      const tokens = lexStrictScript(line).tokens;
      tokens.forEach((token, index) => {
        if (token.type !== "word" || !["and", "or"].includes(token.value))
          return;
        const before = tokens[index - 1];
        const next = tokens[index + 1];
        const value = (part: typeof before) =>
          part &&
          (["text", "number", "variable", "id"].includes(part.type) ||
            (part.type === "word" &&
              ["yes", "no", "nothing"].includes(part.value)));
        if (!value(before) || !value(next)) return;
        const start = before!.end;
        replacements.push({
          start,
          end: token.end,
          replacement: ",",
          reason: "list-separator",
        });
      });
    }

    if (/^\s*(?:if|else\s+if)\b/i.test(code) && IF_THEN.test(code)) {
      const start = code.search(/then\s*$/i);
      replacements.push({
        start,
        end: code.length,
        replacement: "",
        reason: "bare-end",
      });
    }

    if (replacements.length === 0) return line;

    replacements.sort((a, b) => a.start - b.start);
    if (
      replacements.some(
        (part, index) => index > 0 && replacements[index - 1]!.end > part.start,
      )
    ) {
      notes.push({
        line: lineNumber,
        start: 0,
        end: line.length,
        severity: "warning",
        message:
          "This line has overlapping syntax changes. Review it manually; it has been left unchanged.",
      });
      return line;
    }
    let next = line;
    let shift = 0;
    for (const replacement of replacements) {
      const start = replacement.start + shift;
      const end = replacement.end + shift;
      const old = next.slice(start, end);
      next = `${next.slice(0, start)}${replacement.replacement}${next.slice(end)}`;
      shift += replacement.replacement.length - old.length;
      edits.push({
        line: lineNumber,
        start: replacement.start,
        end: replacement.end,
        old,
        replacement: replacement.replacement,
        reason: replacement.reason,
      });
    }
    return next;
  });

  const converted = explicitBlockEndings(
    lines.join("\n"),
    output,
    edits,
    notes,
    tree,
  );
  const strictProblems = strictSyntaxProblems(converted);
  let verified = false;
  if (current && context.reading && before) {
    for (const problem of before.problems) {
      if (problem.severity === "tip") continue;
      notes.push({
        ...problem,
        target: "source",
        severity: "warning",
        message: `Original script: ${problem.message}`,
      });
    }
    if (!strictProblems.length && reading) {
      const after = current.parseStrict(converted, reading);
      for (const problem of after.problems) {
        if (problem.severity !== "tip")
          notes.push({
            ...problem,
            target: "converted",
            severity: problem.severity,
          });
      }
      if (
        !before.problems.some((problem) => problem.severity === "error") &&
        !after.problems.some((problem) => problem.severity === "error")
      ) {
        verified = migrationExecutionMatches(before, after);
        if (!verified)
          notes.push({
            line: 1,
            start: 0,
            end: 1,
            target: "converted",
            severity: "warning",
            message:
              "The converted script parses, but its execution tree differs from the original. Review the behavior before using it.",
          });
      }
    }
  }
  const status: MigrationStatus =
    strictProblems.length || notes.some((note) => note.severity === "error")
      ? "invalid"
      : notes.some((note) => note.severity === "warning")
        ? "needs-review"
        : edits.length
          ? "converted"
          : "current";
  return { status, verified, source, converted, edits, notes, strictProblems };
}
