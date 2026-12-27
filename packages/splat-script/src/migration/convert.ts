import { commentStart, lexStrictScript, scriptQuotedParts } from "../lexer";
import type { StrictScriptLexProblem } from "../tokens";

export type MigrationEdit = {
  line: number;
  start: number;
  end: number;
  old: string;
  replacement: string;
  reason:
    | "comparison-operator"
    | "equality-operator"
    | "bare-end"
    | "review-required";
};

export type MigrationStatus =
  "current" | "converted" | "needs-review" | "invalid";

export type MigrationNote = {
  line: number;
  start: number;
  end: number;
  message: string;
  severity: "info" | "warning" | "error";
};

export type MigrationResult = {
  status: MigrationStatus;
  source: string;
  converted: string;
  edits: MigrationEdit[];
  notes: MigrationNote[];
  strictProblems: StrictScriptLexProblem[];
};

const COMPARISON =
  /\b(?:is\s+)?(less\s+than|fewer\s+than|more\s+than|greater\s+than|at\s+least|at\s+most|under|below|over|above)\b/gi;
const EQUALITY =
  /\b(?:is|equals)\s+(not\s+)?(?=(?:@[_a-z\d]+|\d+(?:\.\d+)?%?|"|\{|(?:yes|no|nothing)\b))/gi;
const ASSIGNMENT =
  /^(\s*(?:(?:shared|my)\s+)?(?:@[_a-z\d]+|[a-z][a-z\d]*(?:\s+[a-z][a-z\d]*)*))\s+is\b/i;
const BARE_END = /^([ \t]*)end\s+(?:if|repeat|when|every|after|learn)\s*$/i;

function unquotedLine(line: string): string {
  const comment = commentStart(line);
  const code = comment < 0 ? line : line.slice(0, comment);
  return scriptQuotedParts(code)
    .map((part) => (part.quoted ? " ".repeat(part.text.length) : part.text))
    .join("");
}

function noteFor(
  line: number,
  start: number,
  end: number,
  message: string,
  severity: MigrationNote["severity"],
): MigrationNote {
  return { line, start, end, message, severity };
}

function isConditionLine(code: string): boolean {
  return /^\s*(?:if|else\s+if|repeat\s+until|every\b|test\b)/i.test(code);
}

function isAssignmentLine(code: string): boolean {
  return /^\s*(?:(?:shared|my)\s+)?(?:@[_a-z\d]+|[a-z][a-z\d]*(?:\s+[a-z][a-z\d]*)*)\s+is\b/i.test(
    code,
  );
}

/** Convert the unambiguous, span-preserving part of the legacy grammar. */
export function convertScript(source: string): MigrationResult {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const edits: MigrationEdit[] = [];
  const notes: MigrationNote[] = [];
  const output = lines.map((line, lineIndex) => {
    const lineNumber = lineIndex + 1;
    const code = unquotedLine(line);
    const bareEnd = BARE_END.exec(code);
    if (bareEnd) {
      const start = bareEnd[1]!.length;
      const old = line.slice(start);
      edits.push({
        line: lineNumber,
        start,
        end: line.length,
        old,
        replacement: "end",
        reason: "bare-end",
      });
      return `${line.slice(0, start)}end`;
    }

    const replacements: {
      start: number;
      end: number;
      replacement: string;
      reason: MigrationEdit["reason"];
    }[] = [];
    if (isConditionLine(code)) {
      for (const match of code.matchAll(COMPARISON)) {
        const phrase = match[1]!.toLowerCase().replace(/\s+/g, " ");
        const operator =
          phrase === "less than" ||
          phrase === "fewer than" ||
          phrase === "under" ||
          phrase === "below"
            ? "<"
            : phrase === "at least"
              ? ">="
              : phrase === "at most"
                ? "<="
                : ">";
        replacements.push({
          start: match.index,
          end: match.index + match[0].length,
          replacement: operator,
          reason: "comparison-operator",
        });
      }
      for (const match of code.matchAll(EQUALITY)) {
        replacements.push({
          start: match.index,
          end: match.index + match[0].length,
          replacement: match[1] ? "!= " : "== ",
          reason: "equality-operator",
        });
      }
    } else if (isAssignmentLine(code)) {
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

    if (replacements.length === 0) {
      if (/\bis\b|\bequals\b|\b(?:under|over|above|below)\b/i.test(code)) {
        notes.push(
          noteFor(
            lineNumber,
            0,
            line.length,
            "This line contains an old comparison or predicate that needs review.",
            "warning",
          ),
        );
      }
      return line;
    }

    replacements.sort((a, b) => a.start - b.start);
    let next = line;
    let shift = 0;
    for (const replacement of replacements) {
      const start = replacement.start + shift;
      const end = replacement.end + shift;
      const old = next.slice(start, end);
      if (!old || /["']/u.test(line.slice(replacement.start, replacement.end)))
        continue;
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

  const converted = output.join("\n");
  const strictProblems = lexStrictScript(converted).problems;
  const status: MigrationStatus = strictProblems.length
    ? "invalid"
    : notes.some((note) => note.severity === "warning")
      ? "needs-review"
      : edits.length
        ? "converted"
        : "current";
  return { status, source, converted, edits, notes, strictProblems };
}
