/**
 * A script as blocks, for an editor that shows one as blocks you can drag
 * about. The script's text is still what's saved: `scriptToBlocks` reads
 * it into a tree of blocks and `blocksToScript` writes it back. Every line
 * of the text belongs to exactly one block, so nothing is lost going to
 * blocks and back: a comment is a note block, a line that doesn't read is
 * a block holding its own words, and a block that wasn't changed or moved
 * writes back exactly what was there.
 *
 * The blocks are the script's tree (tree.ts), which follows the same
 * lines as the script reader (parse.ts): a rule runs from its "when" line
 * to the next one, and "repeat" and "if" close with "end". The tree keeps
 * every line, even ones the reader leaves out, so they can be seen and
 * fixed. The reader's problems list says which lines are wrong.
 */
import { scriptIdKey } from "./ids";
import type { SplatScript } from "./language";
import {
  commentStart,
  readPropertyVariable,
  readTheirVariable,
  scriptLongQuoteIndents,
} from "./lexer";
import { isElseLine, isEndLine, scriptLogLead, type ScriptLine } from "./lines";
import {
  readScriptPhrase,
  SCRIPT_VALUE_WORDS,
  type PhraseToken,
} from "./phrases";
import type { ScriptProblem } from "./problems";
import {
  readScriptTree,
  type ScriptTreeBody,
  type ScriptTreeLine,
  type ScriptTreeNode,
} from "./tree";
import {
  SCRIPT_GLIDES,
  scriptListedWords,
  scriptWordOf,
  type ScriptOwner,
  type ScriptWordKind,
} from "./words";

/** One line of the script, as a block shows it and writes it back. */
export type BlockLine = {
  /** Its line in the script it was read from, counting from 1. */
  number: number;
  /** The line exactly as written, indent and comment and all. */
  raw: string;
  /** How deep in the tree it was read; moved deeper or out, it re-indents. */
  depth: number;
  /** Blank lines just above it, as written. */
  before: string[];
  /** Its words, numbers and quotes (none when it couldn't be read). */
  tokens: PhraseToken[];
  /** A quote was left open, or it's past the longest a script can be. */
  broken: boolean;
  /**
   * "log" (or "debug") is in front of its words: the block shows a log
   * badge instead of the word, and its words start after it.
   */
  logged?: true;
};

/** A run of steps: a rule's, a "repeat"'s, or one way of an "if". */
export type BlockBody<Id extends string = string> = ScriptBlock<Id>[];

/** One block. `Id` is the ids of the game's words, when they are known. */
export type ScriptBlock<Id extends string = string> =
  /** "when …" and its steps, with the "end" it may close with. */
  | {
      kind: "rule";
      head: BlockLine;
      /** The event its line reads as, if it reads: the word's id. */
      word?: Id;
      body: BlockBody<Id>;
      end?: BlockLine;
    }
  /** One step, mode or "my" line; with no `word`, a line that doesn't read. */
  | { kind: "step"; line: BlockLine; word?: Id }
  | {
      kind: "if";
      /** "if …", then each "else if …", with their steps. */
      branches: { head: BlockLine; body: BlockBody<Id> }[];
      /** "else" and its steps. */
      otherwise?: { head: BlockLine; body: BlockBody<Id> };
      /** Its "end", which it needn't have at the end of its rule. */
      end?: BlockLine;
    }
  | { kind: "repeat"; head: BlockLine; body: BlockBody<Id>; end?: BlockLine }
  /** A line that is only a "#" comment. */
  | { kind: "note"; line: BlockLine };

export type ScriptBlocks<Id extends string = string> = {
  blocks: BlockBody<Id>;
  /** Blank lines after the last block, as written. */
  trailing: string[];
};

/** Kinds a step can be, in the order the reader tries them. */
const STEP_KINDS: readonly ScriptWordKind[] = [
  "mode",
  "step",
  "look",
  "remember",
];

/** Turns the script's tree (tree.ts) into blocks, for its owner. */
class BlockMaker {
  constructor(
    private readonly splat: SplatScript,
    private readonly owner: ScriptOwner,
  ) {}

  body(nodes: ScriptTreeBody, depth: number): BlockBody {
    return nodes.map((node) => this.block(node, depth));
  }

  private block(node: ScriptTreeNode, depth: number): ScriptBlock {
    switch (node.kind) {
      case "note":
        return { kind: "note", line: this.line(node.line, depth) };
      case "line": {
        const { read } = node.line;
        // A stray "end" or "else" is a line that doesn't read, like any other.
        const word =
          !read.broken && (isEndLine(read) || isElseLine(read))
            ? undefined
            : this.wordOf(read, STEP_KINDS);
        return {
          kind: "step",
          line: this.line(node.line, depth),
          ...(word ? { word } : {}),
        };
      }
      // A function's "learn" line is shown as a rule's.
      case "rule":
      case "learn": {
        const word = this.wordOf(node.head.read, ["event"]);
        return {
          kind: "rule",
          head: this.line(node.head, depth),
          ...(word ? { word } : {}),
          body: this.body(node.body, depth + 1),
          ...(node.end ? { end: this.line(node.end, depth) } : {}),
        };
      }
      case "repeat":
        return {
          kind: "repeat",
          head: this.line(node.head, depth),
          body: this.body(node.body, depth + 1),
          ...(node.end ? { end: this.line(node.end, depth) } : {}),
        };
      case "if":
        return {
          kind: "if",
          branches: node.branches.map((branch) => ({
            head: this.line(branch.head, depth),
            body: this.body(branch.body, depth + 1),
          })),
          ...(node.otherwise
            ? {
                otherwise: {
                  head: this.line(node.otherwise.head, depth),
                  body: this.body(node.otherwise.body, depth + 1),
                },
              }
            : {}),
          ...(node.end ? { end: this.line(node.end, depth) } : {}),
        };
    }
  }

  private line(line: ScriptTreeLine, depth: number): BlockLine {
    return {
      number: line.number,
      raw: line.raw,
      depth,
      // The tree is shared (readScriptTree): blocks get their own list.
      before: [...line.before],
      tokens: line.read.tokens,
      broken: line.read.broken,
      ...(line.read.logged ? { logged: true as const } : {}),
    };
  }

  /** The word a line reads as, or undefined when it doesn't read. */
  private wordOf(
    read: ScriptLine,
    kinds: readonly ScriptWordKind[],
  ): string | undefined {
    if (read.broken || !read.tokens.length) return undefined;
    // `broadcast "alarm" with @count = 5 and go`: values and "and go" are
    // the message's own, past what its pattern says.
    if (
      kinds.includes("step") &&
      read.tokens[0]?.type === "word" &&
      read.tokens[0].value === "broadcast" &&
      read.tokens[1]?.type === "text"
    )
      return "broadcast";
    // "test if …" and `test "A name" if …`.
    if (
      kinds.includes("step") &&
      read.tokens[0]?.type === "word" &&
      read.tokens[0].value === "test" &&
      ((read.tokens[1]?.type === "word" && read.tokens[1].value === "if") ||
        (read.tokens[1]?.type === "text" &&
          read.tokens[2]?.type === "word" &&
          read.tokens[2].value === "if"))
    )
      return "test";
    // "log @count": what the @variable holds, in the log.
    if (
      kinds.includes("step") &&
      read.logged &&
      read.tokens.length === 1 &&
      read.tokens[0].type === "variable"
    )
      return "log_value";
    const problems: ScriptProblem[] = [];
    const call = readScriptPhrase(
      this.splat,
      // A list or a record written out is a value the reader makes before
      // the line: here it stands as one already made.
      read.tokens.map((token) =>
        token.type === "written"
          ? {
              type: "result" as const,
              value: 0,
              line: token.line,
              start: token.start,
              end: token.end,
            }
          : token,
      ),
      { ...read.text, number: read.number },
      kinds,
      this.owner,
      problems,
    );
    return call?.word;
  }
}

/** Reads a script into blocks, for its owner. */
export function scriptToBlocks(
  splat: SplatScript,
  source: string,
  owner: ScriptOwner,
): ScriptBlocks {
  const tree = readScriptTree(splat, source);
  return {
    blocks: new BlockMaker(splat, owner).body(tree.body, 0),
    trailing: tree.trailing,
  };
}

/** A line written `depth` deep: as it was, or re-indented if it moved. */
function lineText(line: BlockLine, depth: number): string {
  if (depth === line.depth) return line.raw;
  const lines = line.raw.split("\n");
  const [first, ...rest] = lines;
  const was = first.length - first.trimStart().length;
  const moved = depth * 2 - was;
  // The lines of words over several lines move together, and never so far
  // left that one of them would lose its place among the others.
  const inside = scriptLongQuoteIndents(lines);
  return [
    "  ".repeat(depth) + first.trimStart(),
    ...rest.map((each, at) => {
      const indent = each.length - each.trimStart().length;
      const least = inside[at + 1];
      const by = least === undefined ? moved : Math.max(moved, -least);
      return " ".repeat(Math.max(0, indent + by)) + each.trimStart();
    }),
  ].join("\n");
}

/**
 * Where a token's text starts in its block's `raw`: on a block of one
 * line, its own start; on a "my" line carried on over "and" lines, that
 * line's start in the joined text plus its own.
 */
export function blockTokenStart(line: BlockLine, token: PhraseToken): number {
  if (!line.raw.includes("\n")) return token.start;
  let offset = 0;
  for (let number = line.number; number < token.line; number += 1)
    offset = line.raw.indexOf("\n", offset) + 1;
  return offset + token.start;
}

class Writer {
  readonly out: string[] = [];

  constructor(
    private readonly onLine?: (line: BlockLine, number: number) => void,
  ) {}

  body(body: BlockBody, depth: number) {
    body.forEach((block, index) =>
      this.block(block, depth, index === body.length - 1),
    );
  }

  line(line: BlockLine, depth: number) {
    this.out.push(...line.before, lineText(line, depth));
    this.onLine?.(line, this.out.length);
  }

  /**
   * An "if" or "repeat" with no "end" of its own needs one when steps come
   * after it, or it would take them in. (One that was read from a script
   * is always last in its rule, so a script read and written back is
   * unchanged.)
   */
  private end(end: BlockLine | undefined, depth: number, last: boolean) {
    if (end) this.line(end, depth);
    else if (!last) this.out.push(`${"  ".repeat(depth)}end`);
  }

  block(block: ScriptBlock, depth: number, last: boolean) {
    switch (block.kind) {
      case "rule":
        this.line(block.head, depth);
        this.body(block.body, depth + 1);
        if (block.end) this.line(block.end, depth);
        return;
      case "repeat":
        this.line(block.head, depth);
        this.body(block.body, depth + 1);
        this.end(block.end, depth, last);
        return;
      case "if":
        for (const branch of block.branches) {
          this.line(branch.head, depth);
          this.body(branch.body, depth + 1);
        }
        if (block.otherwise) {
          this.line(block.otherwise.head, depth);
          this.body(block.otherwise.body, depth + 1);
        }
        this.end(block.end, depth, last);
        return;
      case "step":
      case "note":
        this.line(block.line, depth);
    }
  }
}

/**
 * Writes blocks back as a script. `onLine` hears where each line went
 * (counting from 1), so a moved block can be found again.
 */
export function blocksToScript(
  script: ScriptBlocks,
  onLine?: (line: BlockLine, number: number) => void,
): string {
  const writer = new Writer(onLine);
  writer.body(script.blocks, 0);
  writer.out.push(...script.trailing);
  return writer.out.join("\n");
}

/** A piece of a block's line, as the block shows it. */
export type BlockSegment =
  /** Words of the line's own, from `start` on it. */
  | { type: "words"; text: string; start: number }
  /** Something the kid fills in: a number, words in quotes, a variable… */
  | {
      /** "value": yes, no or nothing. */
      type: "number" | "text" | "variable" | "choice" | "value";
      text: string;
      /** Where it is on the line, end exclusive. */
      start: number;
      end: number;
    }
  /**
   * Words in quotes that name one of a catalog's things (an item), picked
   * from the catalog: `kind` is the slot, "item".
   */
  | { type: "catalog"; kind: string; text: string; start: number; end: number }
  /** How a change goes, "slowly", "very quickly": picked from the glides. */
  | { type: "adverb"; text: string; start: number; end: number }
  /**
   * A property read as one value: "my row", "{Guard}'s column", "my
   * distance to {Door}".
   */
  | { type: "property"; text: string; start: number; end: number }
  /**
   * The `{ID}` a line starts with, when it tells that one what to do
   * ("{Baker} wave hello"): picked from the game's things.
   */
  | { type: "who"; text: string; start: number; end: number };

/** Whether the token at `index` is yes, no or nothing as a value. */
function isValueWord(tokens: readonly PhraseToken[], index: number): boolean {
  const token = tokens[index];
  return token?.type === "word" && SCRIPT_VALUE_WORDS.has(token.value);
}

/** What a block shows for its line: its words and the slots in them. */
export function blockSegments(
  splat: SplatScript,
  line: BlockLine,
  word?: string,
): { segments: BlockSegment[]; comment?: string } {
  const known = word === undefined ? undefined : scriptWordOf(splat, word);
  const joined = line.raw.includes("\n");
  const at = joined ? -1 : commentStart(line.raw);
  const code = (at < 0 ? line.raw : line.raw.slice(0, at)).trimEnd();
  const comment = at < 0 ? undefined : line.raw.slice(at + 1).trim();
  const indent = code.length - code.trimStart().length;
  // A "my" line with several settings: every "my" word's choices count.
  const several =
    line.tokens[0]?.type === "word" &&
    line.tokens[0].value === "my" &&
    line.tokens.some(
      (token) =>
        token.type === "word" && (token.value === "," || token.value === "and"),
    );
  const choices = several
    ? scriptListedWords(splat).flatMap((each) =>
        each.kind === "look" ? (each.choices ?? []) : [],
      )
    : known?.choices;
  // A word that takes one of a catalog's things: its words in quotes name
  // one.
  const catalog = Object.entries(splat.vocabulary.argKinds ?? {}).find(
    ([kind, def]) =>
      def.type === "catalog" &&
      known?.patterns.some((pattern) => pattern.includes(`{${kind}}`)),
  )?.[0];
  // Entities a pattern of the word names, where "the {Hero} @far" is the
  // hero and then a @variable.
  const split = (splat.vocabulary.entities ?? [])
    .filter(
      (entity) =>
        entity.splitsVariable &&
        known?.patterns.some((pattern) => pattern.includes(`{${entity.id}}`)),
    )
    .map((entity) => scriptIdKey(entity.id));
  const segments: BlockSegment[] = [];
  const words = (text: string, start: number) => {
    if (!text) return;
    const last = segments.at(-1);
    if (last?.type === "words") last.text += text;
    else segments.push({ type: "words", text, start });
  };
  // A choice of more than one word ("extra fast") is one slot: the
  // longest choice that starts at a token, and the token it ends on.
  const choiceEnd = (index: number): number | undefined => {
    if (!choices || line.tokens[index].type !== "word") return undefined;
    let end: number | undefined;
    let longest = 0;
    for (const choice of choices) {
      const parts = choice.split(" ");
      if (parts.length <= longest) continue;
      const fits = parts.every((part, offset) => {
        const token = line.tokens[index + offset];
        return token?.type === "word" && token.value === part;
      });
      if (fits) {
        longest = parts.length;
        end = line.tokens[index + parts.length - 1].end;
      }
    }
    return end;
  };
  // "log" in front shows as the block's log badge, not as a word.
  let position = line.logged
    ? indent + scriptLogLead(code.slice(indent))
    : indent;
  // The first of its words: an ID there is who the line tells. After
  // "all", a family's name is ("all {Ghosts} attack").
  let led = false;
  const first = line.tokens[0];
  const allOf = first?.type === "word" && first.value === "all";
  if (!line.broken)
    line.tokens.forEach((token, index) => {
      const start = blockTokenStart(line, token);
      if (start < position) return;
      const leads = !led || (allOf && index === 1);
      led = true;
      // "slowly", "very quickly" (SCRIPT_GLIDES): one slot.
      const glide =
        token.type === "word"
          ? SCRIPT_GLIDES.find((each) => {
              const parts = each.words.split(" ");
              return parts.every((part, offset) => {
                const at = line.tokens[index + offset];
                return at?.type === "word" && at.value === part;
              });
            })
          : undefined;
      if (glide) {
        const last = line.tokens[index + glide.words.split(" ").length - 1];
        const end = start + (last.end - token.start);
        words(code.slice(position, start), position);
        segments.push({
          type: "adverb",
          text: code.slice(start, end),
          start,
          end,
        });
        position = end;
        return;
      }
      const chosenEnd = choiceEnd(index);
      const slot =
        token.type === "id" && leads && line.tokens[index + 1]
          ? "who"
          : token.type === "number"
            ? "number"
            : token.type === "text"
              ? // Words between """ marks are only shown: a block's slot
                // is one line of words in plain quotes.
                token.long
                ? undefined
                : catalog !== undefined
                  ? "catalog"
                  : "text"
              : token.type === "variable"
                ? readPropertyVariable(token.value)
                  ? "property"
                  : "variable"
                : chosenEnd !== undefined
                  ? "choice"
                  : isValueWord(line.tokens, index)
                    ? "value"
                    : undefined;
      if (!slot) return;
      const end =
        chosenEnd === undefined
          ? start + (token.end - token.start)
          : start + (chosenEnd - token.start);
      // "move toward {Hero} @far blocks": the hero, then a @variable, not
      // the hero's own @far (as the reader reads it, phrases.ts).
      const theirs =
        token.type === "variable" ? readTheirVariable(token.value) : undefined;
      if (theirs && split.includes(scriptIdKey(theirs.id))) {
        const at = code.indexOf("@", start);
        if (at > start && at < end) {
          words(code.slice(position, at), position);
          segments.push({
            type: "variable",
            text: code.slice(at, end),
            start: at,
            end,
          });
          position = end;
          return;
        }
      }
      words(code.slice(position, start), position);
      const text = code.slice(start, end);
      segments.push(
        slot === "catalog"
          ? { type: slot, kind: catalog!, text, start, end }
          : { type: slot, text, start, end },
      );
      position = end;
    });
  words(code.slice(position), position);
  return {
    segments,
    ...(comment === undefined || comment === "" ? {} : { comment }),
  };
}

/**
 * "learn …" (or "secret learn …"): a word of your own, which wraps its
 * steps like a rule.
 */
function isLearnHead(line: BlockLine): boolean {
  const [first, second] = line.tokens;
  return (
    !line.broken &&
    first?.type === "word" &&
    (first.value === "learn" ||
      // "secret my @x = …" is a step: only "secret learn" wraps steps.
      (first.value === "secret" &&
        second?.type === "word" &&
        second.value === "learn"))
  );
}

/** The color family a block takes: its word's kind, or a shaping block's. */
export function blockKind(
  splat: SplatScript,
  block: ScriptBlock,
): ScriptWordKind | "block" | "loop" | "learn" | "note" | "unread" {
  switch (block.kind) {
    case "rule":
      // A "learn" is your own function, in the Learn drawer's teal.
      return block.word
        ? "event"
        : isLearnHead(block.head)
          ? "learn"
          : "unread";
    case "step":
      return block.word ? scriptWordOf(splat, block.word).kind : "unread";
    case "if":
      return "block";
    // Again and again: the loop's own color.
    case "repeat":
      return "loop";
    case "note":
      return "note";
  }
}
