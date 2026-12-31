/**
 * A script's shape as a tree: its rules
 * and functions, the "if"s and "repeat"s in them, and their steps. Every
 * written line belongs to exactly one place in the tree, comments and
 * lines that don't read included, and each keeps its text as written, so
 * writing the tree out gives back the script exactly (scriptTreeText).
 *
 * The shape follows the reader's rules: a rule runs from its
 * "when" (or "every", "after", "before", "learn") line to the next one, "repeat" and
 * "if" close with "end", and "else" ends an "if"'s branch. A stray "end"
 * or "else" is a line of its own. The tree only says where lines go; what
 * each line means is read elsewhere.
 */
import type { SplatScript } from "./language";
import { lexScript, type ScriptLexed } from "./lexer";
import {
  groupLines,
  isElseLine,
  isEndLine,
  isEventLine,
  isIfLine,
  isLearnLine,
  isRepeatLine,
  type ScriptLine,
} from "./lines";

/** One line in the tree: a written line, or a "my" line and those it carries on over. */
export type ScriptTreeLine = {
  /** Its (first) written line, counting from 1. */
  number: number;
  /** Exactly as written: indent, comment and all, its lines joined by "\n". */
  raw: string;
  /** The blank lines just above it, as written. */
  before: string[];
  /** The line as the reader takes it in: its tokens, whether it's broken. */
  read: ScriptLine;
  /** Past the longest a script can be: the reader stops before it. */
  cut?: true;
};

export type ScriptTreeBody = ScriptTreeNode[];

export type ScriptTreeNode =
  /** A "when", "every", "after" or "before" line and its steps, with the "end" it may close with. */
  | {
      kind: "rule";
      head: ScriptTreeLine;
      body: ScriptTreeBody;
      end?: ScriptTreeLine;
    }
  /** A "learn to …" line and its steps. */
  | {
      kind: "learn";
      head: ScriptTreeLine;
      body: ScriptTreeBody;
      end?: ScriptTreeLine;
    }
  | {
      kind: "if";
      /** "if …", then each "else if …", with their steps. */
      branches: { head: ScriptTreeLine; body: ScriptTreeBody }[];
      /** "else" and its steps. */
      otherwise?: { head: ScriptTreeLine; body: ScriptTreeBody };
      /** Its "end", which it needn't have at the end of its rule. */
      end?: ScriptTreeLine;
    }
  | {
      kind: "repeat";
      head: ScriptTreeLine;
      body: ScriptTreeBody;
      end?: ScriptTreeLine;
    }
  /** A step, a "my" line, or a line that doesn't read (a stray "end" too). */
  | { kind: "line"; line: ScriptTreeLine }
  /** A line that is only a "#" comment. */
  | { kind: "note"; line: ScriptTreeLine };

export type ScriptTree = {
  body: ScriptTreeBody;
  /** Blank lines after the last line, as written. */
  trailing: string[];
  /** What the lexer made of the script. */
  lexed: ScriptLexed;
  /** Its lines as the reader takes them in, "my" lines carried on joined. */
  lines: ScriptLine[];
};

/** Why a run of lines stopped. */
type Stop =
  | { by: "end"; line: ScriptTreeLine }
  | { by: "else"; line: ScriptTreeLine }
  | { by: "event" }
  | { by: "end-of-script" };

class TreeReader {
  private index = 0;
  /** Blank lines read since the last line that went into the tree. */
  private blanks: string[] = [];

  constructor(
    private readonly raws: readonly string[],
    private readonly lines: ReadonlyMap<number, ScriptLine>,
  ) {}

  read(): { body: ScriptTreeBody; trailing: string[] } {
    const body: ScriptTreeBody = [];
    for (;;) {
      this.skipBlanks();
      const read = this.peek();
      if (!read) break;
      if (this.isNote(read)) {
        body.push({ kind: "note", line: this.take() });
        continue;
      }
      if (this.isEvent(read)) {
        body.push(this.readRule(read));
        continue;
      }
      // Anything else outside a rule: a "my" line, or one the reader will
      // say needs a "when" above it.
      body.push(this.readStatement());
    }
    return { body, trailing: this.blanks };
  }

  private readRule(read: ScriptLine): ScriptTreeNode {
    const head = this.take();
    const { body, stop } = this.readBody(false);
    return {
      kind: isLearnLine(read) ? "learn" : "rule",
      head,
      body,
      ...(stop.by === "end" ? { end: stop.line } : {}),
    };
  }

  /**
   * Lines up to an "end", the next rule or the end of the script; in an
   * "if" (`inIf`), up to an "else" too.
   */
  private readBody(inIf: boolean): { body: ScriptTreeBody; stop: Stop } {
    const body: ScriptTreeBody = [];
    for (;;) {
      this.skipBlanks();
      const read = this.peek();
      if (!read) return { body, stop: { by: "end-of-script" } };
      if (this.isEvent(read) || this.isNoteBeforeRule(read))
        return { body, stop: { by: "event" } };
      if (this.isNote(read)) {
        body.push({ kind: "note", line: this.take() });
        continue;
      }
      if (!read.broken && isEndLine(read))
        return { body, stop: { by: "end", line: this.take() } };
      if (inIf && !read.broken && isElseLine(read))
        return { body, stop: { by: "else", line: this.take() } };
      body.push(this.readStatement());
    }
  }

  /** One statement: a "repeat", an "if", or a line. */
  private readStatement(): ScriptTreeNode {
    const read = this.peek()!;
    if (!read.broken && isRepeatLine(read)) {
      const head = this.take();
      const { body, stop } = this.readBody(false);
      return {
        kind: "repeat",
        head,
        body,
        ...(stop.by === "end" ? { end: stop.line } : {}),
      };
    }
    if (!read.broken && isIfLine(read)) return this.readIf();
    return { kind: "line", line: this.take() };
  }

  private readIf(): ScriptTreeNode {
    const branches: { head: ScriptTreeLine; body: ScriptTreeBody }[] = [];
    let head = this.take();
    let otherwise: { head: ScriptTreeLine; body: ScriptTreeBody } | undefined;
    let stop: Stop;
    for (;;) {
      const read = this.readBody(true);
      branches.push({ head, body: read.body });
      stop = read.stop;
      if (stop.by !== "else") break;
      const second = stop.line.read.tokens[1];
      if (second?.type === "word" && second.value === "if") {
        head = stop.line;
        continue;
      }
      const tail = this.readBody(true);
      otherwise = { head: stop.line, body: tail.body };
      stop = tail.stop;
      // Another "else" after the last one can't run; keep it, as a line
      // that doesn't read, with what follows it.
      while (stop.by === "else") {
        otherwise.body.push({ kind: "line", line: stop.line });
        const more = this.readBody(true);
        otherwise.body.push(...more.body);
        stop = more.stop;
      }
      break;
    }
    return {
      kind: "if",
      branches,
      ...(otherwise ? { otherwise } : {}),
      ...(stop.by === "end" ? { end: stop.line } : {}),
    };
  }

  private skipBlanks() {
    for (;;) {
      const raw = this.raws[this.index];
      if (raw === undefined || raw.trim() !== "") return;
      this.blanks.push(raw);
      this.index += 1;
    }
  }

  /** The next line, as the reader sees it (no tokens past the cut-off). */
  private peek(): ScriptLine | undefined {
    if (this.index >= this.raws.length) return undefined;
    const number = this.index + 1;
    return (
      this.lines.get(number) ?? {
        number,
        tokens: [],
        broken: true,
        text: { text: "", start: 0, end: 0 },
      }
    );
  }

  /** Takes the next line into the tree. */
  private take(): ScriptTreeLine {
    const read = this.peek()!;
    // A "my" line carried on over the "and" lines under it is one line
    // over all of them (see groupLines).
    const over = read.continued ? Object.keys(read.continued).length : 0;
    const line: ScriptTreeLine = {
      number: read.number,
      raw: this.raws.slice(this.index, this.index + 1 + over).join("\n"),
      before: this.blanks,
      read,
      ...(this.lines.has(read.number) ? {} : { cut: true as const }),
    };
    this.blanks = [];
    this.index += 1 + over;
    return line;
  }

  private isEvent(line: ScriptLine): boolean {
    return !line.broken && (isEventLine(line) || isLearnLine(line));
  }

  /** A line that is only a comment. */
  private isNote(line: ScriptLine): boolean {
    return (
      !line.broken &&
      line.tokens.length === 0 &&
      this.raws[line.number - 1]!.trim().startsWith("#")
    );
  }

  /**
   * A comment at the left edge, with only comments and blank lines between
   * it and the next rule (or the end): it's about what comes next, so it
   * isn't the last step of the rule above.
   */
  private isNoteBeforeRule(line: ScriptLine): boolean {
    if (!this.isNote(line)) return false;
    const raw = this.raws[line.number - 1]!;
    if (raw.trimStart() !== raw) return false;
    for (let index = line.number; index < this.raws.length; index += 1) {
      const next = this.lines.get(index + 1);
      if (this.raws[index]!.trim() === "") continue;
      if (next && this.isNote(next)) continue;
      return !!next && this.isEvent(next);
    }
    return true;
  }
}

const MAX_trees = 16;

/**
 * Reads a script's shape into a tree. The reader, the colors and Blocks
 * often read the same text one after another, so the last few trees are
 * kept and shared: a tree is never changed once it's read.
 */
export function readScriptTree(splat: SplatScript, source: string): ScriptTree {
  // The trees read last, by their scripts' text.
  const trees = splat.kept("trees", () => new Map<string, ScriptTree>());
  const kept = trees.get(source);
  if (kept) {
    // Used again: to the back, so the one dropped is the one unused longest.
    trees.delete(source);
    trees.set(source, kept);
    return kept;
  }
  const tree = readTree(splat, source);
  if (trees.size >= MAX_trees) trees.delete(trees.keys().next().value!);
  trees.set(source, tree);
  return tree;
}

function readTree(splat: SplatScript, source: string): ScriptTree {
  const lexed = lexScript(splat, source);
  const lines = groupLines(splat, lexed.tokens, lexed.lines);
  const { body, trailing } = new TreeReader(
    source.split("\n"),
    new Map(lines.map((line) => [line.number, line])),
  ).read();
  return { body, trailing, lexed, lines };
}

/** A node's first line: its "when", "if" or "repeat" line, or the line itself. */
export function scriptTreeHead(node: ScriptTreeNode): ScriptTreeLine {
  switch (node.kind) {
    case "line":
    case "note":
      return node.line;
    case "if":
      return node.branches[0]!.head;
    default:
      return node.head;
  }
}

/** Every line in some of the tree, in the order written. */
export function* scriptTreeLines(
  body: ScriptTreeBody,
): Generator<ScriptTreeLine> {
  for (const node of body) {
    switch (node.kind) {
      case "line":
      case "note":
        yield node.line;
        break;
      case "rule":
      case "learn":
      case "repeat":
        yield node.head;
        yield* scriptTreeLines(node.body);
        if (node.end) yield node.end;
        break;
      case "if":
        for (const branch of node.branches) {
          yield branch.head;
          yield* scriptTreeLines(branch.body);
        }
        if (node.otherwise) {
          yield node.otherwise.head;
          yield* scriptTreeLines(node.otherwise.body);
        }
        if (node.end) yield node.end;
        break;
    }
  }
}

/** The script the tree was read from, exactly as written. */
export function scriptTreeText(tree: ScriptTree): string {
  const out: string[] = [];
  for (const line of scriptTreeLines(tree.body))
    out.push(...line.before, line.raw);
  out.push(...tree.trailing);
  return out.join("\n");
}
