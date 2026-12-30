/**
 * Formats a script the standard way: two spaces of indent per level,
 * single spaces between words, no spaces at the ends of lines, one blank
 * line between the rules at the top, the lines that set things up ("my
 * @count = 0") kept together, a blank line inside a rule only after a
 * step that ends a beat (a word's or a property's `beat`), a comment kept
 * right above the line it heads, and nothing trailing. The words
 * themselves are left alone, so a script that doesn't read still formats;
 * only its lines move.
 *
 * Which steps end a beat is the vocabulary's data, so a tool that holds
 * only the data formats a script the same way.
 */
import {
  blocksToScript,
  scriptToBlocks,
  type BlockBody,
  type BlockLine,
  type ScriptBlock,
} from "./blocks";
import type { SplatScript } from "./language";
import {
  scriptLongQuoteIndents,
  scriptLongQuotes,
  scriptQuotedParts,
} from "./lexer";
import { scriptReadWords, type ScriptOwner } from "./words";

/** Runs of spaces outside quotes become one; the ends are trimmed. */
function tidyWords(text: string): string {
  return scriptQuotedParts(text)
    .map((part) =>
      part.quoted ? part.text : part.text.replace(/[ \t]+/g, " "),
    )
    .join("")
    .trim();
}

/** How long a step's words can be before its parts go one to a line. */
export const SCRIPT_WRAP_LETTERS = 60;

/**
 * A long step's parts, one to a line: split after each comma between them
 * (none in quotes or a comment), the first part's line ending in its comma
 * so the rest carry it on. A short line, or one with no commas,
 * stays as it is.
 */
function wrapLongLine(text: string): string[] {
  if (text.length <= SCRIPT_WRAP_LETTERS) return [text];
  const parts: string[] = [];
  let from = 0;
  let at = 0;
  outside: for (const part of scriptQuotedParts(text)) {
    if (!part.quoted)
      for (let index = 0; index < part.text.length; index++) {
        const char = part.text[index];
        if (char === "#") break outside;
        if (char === ",") {
          parts.push(text.slice(from, at + index + 1).trim());
          from = at + index + 1;
        }
      }
    at += part.text.length;
  }
  if (parts.length === 0) return [text];
  parts.push(text.slice(from).trim());
  return parts.filter((part) => part !== "");
}

/** Stands in for words over several lines while the rest of a line is tidied. */
const WORDS_HERE = '""';

/**
 * A line written at `depth`, its carried-on lines one level deeper. Words
 * over several lines stay as they are written, and their lines move
 * together, so they say what they said.
 */
function formatLine(line: BlockLine, depth: number, wrap = false): BlockLine {
  const lines = line.raw.split("\n");
  // One long line of parts is wrapped; one already carried on stays so.
  const written =
    wrap && lines.length === 1 ? wrapLongLine(tidyWords(lines[0]!)) : lines;
  const quotes = scriptLongQuotes(written);
  const indents = scriptLongQuoteIndents(written, quotes);
  // Words that are never closed take every line after them: those stay
  // where they are, as nothing says which of them are words.
  const open = quotes.findIndex((each) =>
    each.some((quote) => quote.opens && quote.closed === false),
  );
  const raw = written
    .map((each, at) => {
      if (open >= 0 && at > open) return each;
      const own = "  ".repeat(at === 0 ? depth : depth + 1);
      const first = quotes[at]![0];
      const last = quotes[at]!.at(-1);
      // The words that go on over this line, up to their closing mark.
      const lead = first?.opens === false ? first : undefined;
      // And those that open on it and go on over the next.
      const tail = last?.opens && !last.closes ? last : undefined;
      if (!lead && !tail) return own + tidyWords(each);
      const inside = lead
        ? " ".repeat(
            (depth + 1) * 2 +
              (each.length - each.trimStart().length) -
              indents[at]!,
          ) + each.slice(0, lead.end).trim()
        : "";
      if (lead && !lead.closes) return inside.trimEnd();
      const code = tidyWords(
        (lead ? WORDS_HERE : "") +
          each.slice(lead?.end ?? 0, tail?.start) +
          (tail ? WORDS_HERE : ""),
      );
      return (
        (lead ? inside : own) +
        code.slice(
          lead ? WORDS_HERE.length : 0,
          tail ? -WORDS_HERE.length : undefined,
        ) +
        (tail ? each.slice(tail.start).trimEnd() : "")
      );
    })
    .join("\n");
  return { ...line, raw, depth, before: [] };
}

/** What ends a beat in one game's scripts. */
type FormatTables = {
  /**
   * Steps with a blank line after them, when more steps follow: the words
   * that take their time (waiting, moving). The last step before an "end"
   * or "else" never has one.
   */
  beatWords: ReadonlySet<string>;
  /**
   * "my column = 4", "my row += 1": a step that sets a property
   * of the script's own that ends a beat. One right after another makes
   * one move, so they stay together.
   */
  beatProperty: RegExp | undefined;
};

function tablesOf(splat: SplatScript): FormatTables {
  return splat.kept("format", () => {
    const names = (splat.vocabulary.properties ?? [])
      .filter((property) => property.beat)
      .map((property) =>
        property.words
          .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
          .join("\\s+"),
      );
    return {
      beatWords: new Set(
        scriptReadWords(splat)
          .filter((word) => word.beat)
          .map((word) => word.id),
      ),
      beatProperty: names.length
        ? new RegExp(
            `^\\s*(?:(?:log|debug)\\s+)?my\\s+(?:${names.join("|")})\\s`,
            "i",
          )
        : undefined,
    };
  });
}

/** A step that sets a property that ends a beat: "my row = 4". */
function isPropertyBeat(t: FormatTables, block: ScriptBlock): boolean {
  return (
    block.kind === "step" &&
    block.word !== undefined &&
    t.beatProperty !== undefined &&
    t.beatProperty.test(block.line.raw)
  );
}

/** Whether a blank line goes between a step in a rule and what follows it. */
function endsBeat(
  t: FormatTables,
  above: ScriptBlock,
  below: ScriptBlock,
): boolean {
  return (
    above.kind === "step" &&
    above.word !== undefined &&
    (t.beatWords.has(above.word) || isPropertyBeat(t, above)) &&
    !(isPropertyBeat(t, above) && isPropertyBeat(t, below))
  );
}

function formatBody(
  t: FormatTables,
  body: BlockBody,
  depth: number,
): BlockBody {
  return body.map((block, index) => {
    const formatted = formatBlock(t, block, depth);
    const above = body[index - 1];
    if (!above) return formatted;
    // At the top, a blank line before each rule but the first, unless a
    // comment heads it (the comment sits right above it). Setup lines in a
    // row ("my @count = 0") stay together.
    const apart =
      depth === 0
        ? above.kind !== "note" &&
          !(above.kind === "step" && block.kind === "step")
        : endsBeat(t, above, block);
    if (apart) firstLineOf(formatted).before = [""];
    return formatted;
  });
}

function firstLineOf(block: ScriptBlock): BlockLine {
  switch (block.kind) {
    case "rule":
    case "repeat":
      return block.head;
    case "if":
      return block.branches[0]!.head;
    case "step":
    case "note":
      return block.line;
  }
}

function formatBlock(
  t: FormatTables,
  block: ScriptBlock,
  depth: number,
): ScriptBlock {
  switch (block.kind) {
    case "rule":
      return {
        ...block,
        head: formatLine(block.head, depth),
        body: formatBody(t, block.body, depth + 1),
        ...(block.end ? { end: formatLine(block.end, depth) } : {}),
      };
    case "repeat":
      return {
        ...block,
        head: formatLine(block.head, depth),
        body: formatBody(t, block.body, depth + 1),
        ...(block.end ? { end: formatLine(block.end, depth) } : {}),
      };
    case "if":
      return {
        ...block,
        branches: block.branches.map((branch) => ({
          head: formatLine(branch.head, depth),
          body: formatBody(t, branch.body, depth + 1),
        })),
        ...(block.otherwise
          ? {
              otherwise: {
                head: formatLine(block.otherwise.head, depth),
                body: formatBody(t, block.otherwise.body, depth + 1),
              },
            }
          : {}),
        ...(block.end ? { end: formatLine(block.end, depth) } : {}),
      };
    case "step":
      return { ...block, line: formatLine(block.line, depth, true) };
    case "note":
      return { ...block, line: formatLine(block.line, depth) };
  }
}

/** The script laid out the standard way; see the top of this file. */
export function formatScript(
  splat: SplatScript,
  source: string,
  owner: ScriptOwner,
): string {
  const read = scriptToBlocks(splat, source, owner);
  return blocksToScript({
    blocks: formatBody(tablesOf(splat), read.blocks, 0),
    trailing: [],
  });
}
