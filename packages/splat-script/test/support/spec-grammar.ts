/**
 * A reader for the grammar in the language specification, so the grammar
 * on the page can be run on real scripts. It is written from the page's
 * words (01-text.md and 02-shape.md), not from the package's own code: it
 * shares nothing with the parser it is compared with.
 */

/** A script's text in the pieces the grammar is written in. */
export type SpecToken = {
  type:
    | "WORD"
    | "NUMBER"
    | "PERCENT"
    | "TEXT"
    | "VARIABLE"
    | "NAME"
    | "ID"
    | "SIGN"
    | "NEWLINE";
  value: string;
};

/** Words that are left out wherever they stand. */
const LEFT_OUT = new Set(["the", "a", "an"]);
const SAME_WORDS: Readonly<Record<string, string>> = {
  whenever: "when",
  towards: "toward",
};
// (A dot is a path's when it is right after a piece of one. A number's own
// dot is read with the number, and a sentence's is in quotes.)
const PIECE =
  /(?<=[A-Za-z0-9_")])(?<dot>\.)(?<name>[A-Za-z0-9_]*)(?=["@(]|(?<=[A-Za-z0-9_]))|(?<space>[^\S\n]+)|(?<key>[A-Za-z0-9_]+)(?=[^\S\n]*:)|(?<brace>\{\{|\}\})|"(?<text>(?:\\.|[^"\\\n])*)"|\{(?<id>[^}\n]*)\}(?:'s\b)?|@(?<variable>[A-Za-z0-9_]+)|(?<number>(?:\d+(?:\.\d+)?|\.\d+))(?<percent>%?)(?:(?:st|nd|rd|th)\b)?|(?<word>[A-Za-z][A-Za-z']*(?:-[A-Za-z][A-Za-z']*)*)|(?<compare>==|!=|<=|>=|[=<>])|(?<sign>[-+*/×÷(),[\]:])|(?<other>.)/gu;

/** A script as the grammar's tokens, one `NEWLINE` after each line. */
export function specTokens(source: string): SpecToken[] {
  return joinedLines(source).flatMap((line) => {
    const tokens = lineTokens(line);
    return tokens.length ? [...tokens, { type: "NEWLINE", value: "\n" }] : [];
  });
}

/**
 * A script with each of its words over several lines (between `"""` marks)
 * as plain words in quotes on one line: the grammar has them as one `TEXT`,
 * whatever they say. A mark in a comment or in plain quotes opens nothing.
 */
function withoutLongWords(source: string): string {
  let out = "";
  let at = 0;
  while (at < source.length) {
    const char = source[at]!;
    if (char === "#") {
      const end = source.indexOf("\n", at);
      const to = end < 0 ? source.length : end;
      out += source.slice(at, to);
      at = to;
    } else if (source.startsWith('"""', at)) {
      const close = source.indexOf('"""', at + 3);
      if (close < 0) {
        // Never closed: the rest of the script is theirs.
        out += '"';
        break;
      }
      let end = close + 3;
      while (source[end] === '"') end += 1;
      out += '"words"';
      at = end;
    } else if (char === '"') {
      const quoted = /^"(?:\\.|[^"\\\n])*(?:"|$|(?=\n))/.exec(
        source.slice(at),
      )![0];
      out += quoted;
      at += quoted.length;
    } else {
      out += char;
      at += 1;
    }
  }
  return out;
}

/**
 * The grammar on the page, and the list with bare commas that scripts
 * written before 0.10 have: `@months = "Jan", "Feb"`. It still reads, so
 * the old scripts the grammar is run on must fit, but the page no longer
 * has it. It goes after `=` and `give back`, where it always went.
 */
export function withOldLists(grammar: string): string {
  const places: readonly [string, string][] = [
    ['"=" ( value | empty-list', '"=" ( value | old-list | empty-list'],
    ['"back" value', '"back" ( value | old-list )'],
  ];
  let out = grammar;
  for (const [page, old] of places) {
    if (!out.includes(page))
      throw new Error(`The grammar no longer has: ${page}`);
    out = out.replaceAll(page, old);
  }
  return `${out}\nold-list = value "," value { "," value }\n`;
}

/** The brackets of lists and records, and what could hide one. */
const BRACKET = /"(?:\\.|[^"\\])*"?|\{\{|\}\}|\{[^}\n]*\}?|\[|\]/g;

/** How many lists and records a line leaves open, after `open` before it. */
function openAfter(line: string, open: number): number {
  let now = open;
  for (const [piece] of line.matchAll(BRACKET))
    if (piece === "[" || piece === "{{") now += 1;
    else if (piece === "]" || piece === "}}") now = Math.max(0, now - 1);
  return now;
}

/**
 * Its lines, without comments. One carried on by a comma is one line, and
 * so is a list or a record from its opening bracket to its closing one.
 */
function joinedLines(source: string): string[] {
  const lines: string[] = [];
  let depth = 0;
  let open = 0;
  for (const raw of withoutLongWords(
    source.replace(/\r\n?/g, "\n").replace(/[“”„]/g, '"').replace(/[‘’]/g, "'"),
  ).split("\n")) {
    const line = withoutComment(raw).replace(/\t/g, "  ").trimEnd();
    if (open > 0) {
      lines[lines.length - 1] = `${lines.at(-1)!} ${line.trim()}`;
      open = openAfter(line, open);
      continue;
    }
    if (!line.trim()) {
      depth = Infinity;
      continue;
    }
    const indent = line.length - line.trimStart().length;
    const last = lines.at(-1);
    if (last !== undefined && indent > depth && carriesOn(last))
      lines[lines.length - 1] = `${last} ${line.trim()}`;
    else {
      lines.push(line);
      depth = indent;
    }
    open = openAfter(line, 0);
  }
  return lines;
}

function carriesOn(last: string): boolean {
  const first = /^\s*([a-z]+)/i.exec(last)?.[1]?.toLowerCase() ?? "";
  if (
    /^(when|whenever|every|after|before|if|else|repeat|learn|secret)$/.test(
      first,
    )
  )
    return false;
  return last.endsWith(",");
}

function withoutComment(line: string): string {
  const inQuotes = /^(?:[^"#]|"(?:\\.|[^"\\])*(?:"|$))*/.exec(line)?.[0];
  return inQuotes ?? line;
}

function lineTokens(line: string): SpecToken[] {
  const tokens: SpecToken[] = [];
  const word = (value: string) => tokens.push({ type: "WORD", value });
  const sign = (value: string) => tokens.push({ type: "SIGN", value });
  for (const { groups, index } of line.matchAll(PIECE)) {
    const piece = groups!;
    const last = tokens.at(-1);
    if (piece.dot !== undefined) {
      sign(".");
      if (piece.name)
        tokens.push({
          type: /^\d+$/.test(piece.name) ? "NUMBER" : "NAME",
          value: piece.name,
        });
    } else if (piece.key !== undefined)
      // A record's name for a value, kept as written: "a" and "the" too.
      tokens.push({ type: "NAME", value: piece.key });
    else if (piece.brace !== undefined) sign(piece.brace);
    else if (piece.text !== undefined)
      tokens.push({ type: "TEXT", value: piece.text });
    else if (piece.id !== undefined)
      tokens.push({ type: "ID", value: piece.id });
    else if (piece.variable !== undefined)
      tokens.push({ type: "VARIABLE", value: piece.variable.toLowerCase() });
    else if (piece.number !== undefined) {
      // "-3" is one number, unless something stands before the "-" for it
      // to be taken from.
      const before = tokens.at(-2);
      const negative =
        last?.value === "-" &&
        last.type === "SIGN" &&
        line[index - 1] === "-" &&
        !endsValue(before);
      if (negative) tokens.pop();
      tokens.push({
        type: piece.percent ? "PERCENT" : "NUMBER",
        value: `${negative ? "-" : ""}${piece.number}`,
      });
    } else if (piece.word !== undefined) {
      const value = piece.word.toLowerCase().replace(/'+$/, "");
      if (!LEFT_OUT.has(value)) word(SAME_WORDS[value] ?? value);
    } else if (piece.compare !== undefined) {
      sign(piece.compare);
    } else if (piece.sign !== undefined) {
      // "1-in-3": between a letter or digit and a letter, only a gap.
      const gap =
        piece.sign === "-" &&
        /[\p{L}\d]/u.test(line[index - 1] ?? "") &&
        /\p{L}/u.test(line[index + 1] ?? "");
      if (!gap)
        sign(piece.sign === "×" ? "*" : piece.sign === "÷" ? "/" : piece.sign);
    }
  }
  return tokens;
}

function endsValue(token: SpecToken | undefined): boolean {
  return (
    token !== undefined &&
    (["NUMBER", "PERCENT", "VARIABLE", "NAME", "ID"].includes(token.type) ||
      token.value === ")")
  );
}

type Part =
  | { kind: "word"; value: string }
  | { kind: "token"; type: SpecToken["type"] }
  | { kind: "rule"; name: string }
  | { kind: "all"; parts: readonly Part[] }
  | { kind: "one"; parts: readonly Part[] }
  | { kind: "maybe"; part: Part }
  | { kind: "many"; part: Part }
  | { kind: "but"; part: Part; not: Part };

/** The rules of a grammar, by name. */
export type SpecGrammar = ReadonlyMap<string, Part>;

/** Reads a grammar as 02-shape.md says one is written. */
export function readSpecGrammar(text: string): SpecGrammar {
  const rules = new Map<string, Part>();
  for (const written of text.split(/^(?=[a-z][a-z-]* +=)/m)) {
    if (!written.trim()) continue;
    const tokens = written.match(/"[^"]*"|[A-Za-z][A-Za-z-]*|[=|(){}[\]-]/g)!;
    const [name, equals] = tokens;
    if (equals !== "=" || rules.has(name!))
      throw new Error(`The grammar can't be read at: ${written.trim()}`);
    let at = 2;
    const choice = (): Part => {
      const parts = [row()];
      while (tokens[at] === "|") {
        at += 1;
        parts.push(row());
      }
      return parts.length === 1 ? parts[0]! : { kind: "one", parts };
    };
    const row = (): Part => {
      const parts: Part[] = [];
      while (at < tokens.length && !/^[|)}\]]$/.test(tokens[at]!)) {
        const part = single();
        if (tokens[at] === "-") {
          at += 1;
          parts.push({ kind: "but", part, not: single() });
        } else parts.push(part);
      }
      return parts.length === 1 ? parts[0]! : { kind: "all", parts };
    };
    const single = (): Part => {
      const token = tokens[at++]!;
      const closed = (part: Part, close: string): Part => {
        if (tokens[at++] !== close)
          throw new Error(`"${name}" has no "${close}" where one goes.`);
        return part;
      };
      if (token === "(") return closed(choice(), ")");
      if (token === "[") return closed({ kind: "maybe", part: choice() }, "]");
      if (token === "{") return closed({ kind: "many", part: choice() }, "}");
      if (token.startsWith('"'))
        return { kind: "word", value: token.slice(1, -1) };
      if (/^[A-Z]+$/.test(token))
        return { kind: "token", type: token as SpecToken["type"] };
      if (/^[a-z]/.test(token)) return { kind: "rule", name: token };
      throw new Error(`"${name}" has a "${token}" that means nothing.`);
    };
    const part = choice();
    if (at < tokens.length)
      throw new Error(`"${name}" goes on after its end: ${tokens[at]}`);
    rules.set(name!, part);
  }
  return rules;
}

/** Every rule a grammar's rules name. */
export function specGrammarNames(grammar: SpecGrammar): Set<string> {
  const names = new Set<string>();
  const look = (part: Part): void => {
    if (part.kind === "rule") names.add(part.name);
    else if (part.kind === "all" || part.kind === "one")
      part.parts.forEach(look);
    else if (part.kind === "maybe" || part.kind === "many") look(part.part);
    else if (part.kind === "but") {
      look(part.part);
      look(part.not);
    }
  };
  for (const part of grammar.values()) look(part);
  return names;
}

/**
 * Whether a script is one the grammar allows. When it isn't, `line` is the
 * furthest line, counting only ones with something on, that was reached.
 */
export function specGrammarAllows(
  grammar: SpecGrammar,
  tokens: readonly SpecToken[],
): { allowed: true } | { allowed: false; line: number } {
  const known = new Map<string, readonly number[]>();
  let furthest = 0;
  const ends = (part: Part, from: number): readonly number[] => {
    furthest = Math.max(furthest, from);
    switch (part.kind) {
      case "word": {
        const at = from;
        const token = tokens[at];
        return (token?.type === "WORD" || token?.type === "SIGN") &&
          token.value === part.value
          ? [at + 1]
          : [];
      }
      case "token": {
        if (tokens[from]?.type === part.type) return [from + 1];
        return [];
      }
      case "rule": {
        const key = `${part.name} ${from}`;
        const before = known.get(key);
        if (before) return before;
        const rule = grammar.get(part.name);
        if (!rule) throw new Error(`The grammar has no "${part.name}".`);
        const found = ends(rule, from);
        known.set(key, found);
        return found;
      }
      case "all":
        return part.parts.reduce<readonly number[]>(
          (at, each) => unique(at.flatMap((here) => ends(each, here))),
          [from],
        );
      case "one":
        return unique(part.parts.flatMap((each) => ends(each, from)));
      case "maybe":
        return unique([from, ...ends(part.part, from)]);
      case "many": {
        const all = new Set([from]);
        for (const here of all)
          for (const next of ends(part.part, here)) all.add(next);
        return [...all];
      }
      case "but": {
        const not = new Set(ends(part.not, from));
        return ends(part.part, from).filter((end) => !not.has(end));
      }
    }
  };
  if (ends({ kind: "rule", name: "script" }, 0).includes(tokens.length))
    return { allowed: true };
  const line = tokens
    .slice(0, furthest)
    .filter(({ type }) => type === "NEWLINE").length;
  return { allowed: false, line: line + 1 };
}

const unique = (all: readonly number[]) =>
  all.length < 2 ? all : [...new Set(all)];
