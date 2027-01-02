import {
  commentStart,
  lexStrictScript,
  scriptLongQuotes,
  scriptMaskedLines,
  scriptQuotedParts,
} from "./lexer";
import type { ScriptProblem } from "./problems";

export type StrictSyntaxProblem = ScriptProblem & { code: string };

/** Mask data, keeping offsets and quote delimiters for value recognition. */
function codeOnly(line: string): string {
  const comment = commentStart(line);
  return scriptQuotedParts(comment < 0 ? line : line.slice(0, comment))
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

/** Retired syntax is an error; registered game predicates keep their words. */
export function strictSyntaxProblems(source: string): StrictSyntaxProblem[] {
  const lexed = lexStrictScript(source);
  const problems: StrictSyntaxProblem[] = [];
  const blocks: { line: number; start: number; word: string }[] = [];
  const add = (
    line: number,
    start: number,
    end: number,
    code: string,
    message: string,
  ) => {
    problems.push({ line, start, end, severity: "error", code, message });
  };
  const missing = (block: (typeof blocks)[number]) =>
    add(
      block.line,
      block.start,
      block.start + block.word.length,
      "strict.block.end",
      `Close this ${block.word} block with its own end.`,
    );
  // Words over several lines are data on every line they are on.
  const quotes = scriptLongQuotes(lexed.lines);
  for (const [index, raw] of scriptMaskedLines(lexed.lines, quotes).entries()) {
    const line = index + 1;
    // What follows their closing mark goes on with the line they opened
    // on: an "if" there starts no block.
    if (quotes[index]![0]?.opens === false) {
      for (const issue of lexed.problems.filter((each) => each.line === line))
        problems.push({ ...issue, severity: "error" });
      continue;
    }
    const code = codeOnly(raw).replace(
      /^(\s*)(?:log|debug)\s+(?=[^"\s])/i,
      (lead) => " ".repeat(lead.length),
    );
    const trimmed = code.trim();
    if (!trimmed) continue;
    const start = code.length - code.trimStart().length;
    const header =
      /^(when|whenever|every|after|before|(?:secret\s+)?learn|if|repeat)\b/i
        .exec(trimmed)?.[1]
        ?.toLowerCase();
    if (header) {
      if (
        /^(?:when|whenever|every|after|before|(?:secret\s+)?learn)$/.test(
          header,
        ) &&
        blocks.length
      ) {
        for (const block of blocks) missing(block);
        blocks.length = 0;
      }
      blocks.push({ line, start, word: header });
    }
    if (/^end\b/i.test(trimmed)) {
      if (trimmed.toLowerCase() !== "end")
        add(
          line,
          start,
          raw.length,
          "strict.end.label",
          "Use one bare end for each block.",
        );
      if (!blocks.pop())
        add(
          line,
          start,
          raw.length,
          "strict.end.stray",
          "This end has no open block.",
        );
      continue;
    }
    if (/^else\b/i.test(trimmed) && blocks.at(-1)?.word !== "if")
      add(
        line,
        start,
        raw.length,
        "strict.else.stray",
        "Else belongs inside an if block.",
      );
    if (/^(?:if|else\s+if)\b.*\bthen\s*$/i.test(trimmed))
      add(
        line,
        code.toLowerCase().lastIndexOf("then"),
        raw.length,
        "strict.header.then",
        "An if header ends at its condition; remove then.",
      );
    if (
      /^(?:(?:shared|my|local)\s+)?@\w+\s+goes\s+(?:up|down)\b/i.test(trimmed)
    )
      add(
        line,
        start,
        raw.length,
        "strict.assignment.increment",
        "Write the new value explicitly, for example @count = @count + 1.",
      );
    if (/^(?:(?:shared|my|local)\s+)?@\w+\s+starts\s+at\b/i.test(trimmed))
      add(
        line,
        start,
        raw.length,
        "strict.assignment.start",
        "Initial values use =, for example @count = 0.",
      );
    const assignment =
      /^(?:(?:secret\s+)?(?:(?:shared|my|local)\s+)?@\w+|(?:my|level|game)\s+[a-z][\w -]*)\s+is\b/i.exec(
        trimmed,
      );
    if (assignment)
      add(
        line,
        start + assignment[0].toLowerCase().lastIndexOf("is"),
        raw.length,
        "strict.assignment.is",
        "Assignments use = instead of is.",
      );
    if (
      /^my\s+[a-z][\w ]*\s*(?:=|is\b).*,\s*(?:my\s+)?[a-z][\w ]*\s*(?:=|is\b)/i.test(
        trimmed,
      )
    )
      add(
        line,
        start,
        raw.length,
        "strict.setting.compact",
        "Put each setting on its own line, using =.",
      );
    const condition =
      /^(?:if|else\s+if|repeat\s+until|when|whenever|every|test)\b/i.test(
        trimmed,
      ) || /\bwhether\b/i.test(trimmed);
    if (condition) {
      const from = /\bwhether\b/i.exec(code)?.index ?? 0;
      const text = code.slice(from);
      const retired =
        /\bis\s+(?:not\s+)?(?:less\s+than|fewer\s+than|more\s+than|greater\s+than|at\s+least|at\s+most|under|below|over|above)\b(?=\s+\S)|\bequals\b|\bis\s+(?:not\s+)?(?=(?:@|[\d"{]|-\d|yes\b|no\b|nothing\b))/i.exec(
          text,
        );
      if (retired)
        add(
          line,
          from + retired.index,
          from + retired.index + retired[0].length,
          "strict.condition.operator",
          "Compare values with ==, !=, <, <=, >, or >=.",
        );
      for (const token of lexed.tokens)
        if (
          token.line === line &&
          token.start >= from &&
          token.type === "operator" &&
          token.value === "="
        ) {
          // A named call argument uses = even inside a condition operand.
          const before = lexed.tokens.filter(
            (part) => part.line === line && part.end <= token.start,
          );
          const last = before.at(-1);
          let withAt = -1;
          let separatorAt = -1;
          before.forEach((part, index) => {
            if (part.type === "word" && part.value === "with") withAt = index;
            if (
              (part.type === "operator" && part.value !== "=") ||
              (part.type === "word" && ["and", "or"].includes(part.value))
            )
              separatorAt = index;
          });
          if (last?.type === "variable" && withAt > separatorAt) continue;
          add(
            line,
            token.start,
            token.end,
            "strict.condition.assignment",
            "Use == to compare values; = assigns a value.",
          );
        }
    }
    for (const issue of lexed.problems.filter((issue) => issue.line === line))
      problems.push({ ...issue, severity: "error" });
  }
  // Words that are never closed take the rest of the script with them, so
  // an "end" after them wasn't read: only the words are reported. A list or
  // a record that is never closed is the same.
  const open = lexed.problems.some(
    (issue) =>
      issue.code === "strict.open-long-quote" ||
      issue.code === "strict.open-written",
  );
  if (!open) for (const block of blocks) missing(block);
  return problems;
}
