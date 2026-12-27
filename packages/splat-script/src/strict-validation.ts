import type { ScriptProblem } from "./problems";

export type StrictSyntaxProblem = ScriptProblem & {
  code: string;
};

const COMPARISON_WORDS =
  /\b(?:is\s+)?(?:less\s+than|fewer\s+than|more\s+than|greater\s+than|at\s+least|at\s+most|under|below|over|above|equals)\b/i;
const ASSIGNMENT =
  /^\s*(?:(?:shared|my)\s+)?(?:@[_a-z\d]+|[a-z][a-z\d]*(?:\s+[a-z][a-z\d]*)*)\s+is\b/i;
const LABELED_END = /^\s*end\s+(?:if|repeat|when|every|after|learn)\b/i;

function codeOnly(line: string): string {
  let quote = false;
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === "\\") {
      index += 1;
      continue;
    }
    if (line[index] === '"') quote = !quote;
    else if (line[index] === "#" && !quote) return line.slice(0, index);
  }
  return line;
}

function problem(
  line: number,
  start: number,
  end: number,
  code: string,
  message: string,
): StrictSyntaxProblem {
  return { line, start, end, severity: "error", code, message };
}

/** Find retired spellings without attempting to infer game-specific predicates. */
export function strictSyntaxProblems(source: string): StrictSyntaxProblem[] {
  const problems: StrictSyntaxProblem[] = [];
  for (const [index, raw] of source
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .entries()) {
    const line = index + 1;
    const code = codeOnly(raw);
    const trimmed = code.trim();
    if (!trimmed) continue;
    if (/^(?:if|else\s+if)\b.*\bthen\s*$/i.test(trimmed))
      problems.push(
        problem(
          line,
          raw.toLowerCase().indexOf("then"),
          raw.length,
          "strict.header.then",
          "Strict Splat Script ends an if header at the condition; remove `then`.",
        ),
      );
    if (LABELED_END.test(code))
      problems.push(
        problem(
          line,
          raw.search(/end\s+/i),
          raw.length,
          "strict.end.label",
          "Strict Splat Script uses one bare `end` for every block.",
        ),
      );
    if (/\b(?:goes\s+up|goes\s+down)\b/i.test(code))
      problems.push(
        problem(
          line,
          0,
          raw.length,
          "strict.assignment.increment",
          "Write the new value explicitly, for example `@count = @count + 1`.",
        ),
      );
    if (ASSIGNMENT.test(code))
      problems.push(
        problem(
          line,
          Math.max(0, code.search(/\bis\b/i)),
          raw.length,
          "strict.assignment.is",
          "Strict assignments use `=` instead of `is`.",
        ),
      );
    if (/^(?:if|else\s+if|repeat\s+until|when)\b/i.test(trimmed)) {
      const match = COMPARISON_WORDS.exec(code);
      if (match)
        problems.push(
          problem(
            line,
            match.index,
            match.index + match[0].length,
            "strict.condition.operator",
            "Strict conditions use `==`, `!=`, `<`, `<=`, `>`, or `>=` between values.",
          ),
        );
    }
  }
  return problems;
}
