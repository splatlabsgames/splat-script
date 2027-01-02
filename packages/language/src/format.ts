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
  commentStart,
  scriptLongQuoteIndents,
  scriptLongQuotes,
  scriptMaskedLines,
  scriptQuotedParts,
  type ScriptWritten,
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

/** Stands in for a written list or record while what is round it is tidied. */
const VALUE_HERE = "\uE014";

/**
 * A step with lists in square brackets or records in two braces, laid out:
 * one written on a single line stays on it, with one space after each comma
 * and colon; one written over several lines, or too long for its line, has
 * a value to a line, one level deeper, and its closing bracket back under
 * the line it opens on. Comments keep their lines. Undefined when the step
 * has none, or has something this can't move safely (words over several
 * lines among them, or one that is never closed): it is then laid out as
 * any step is.
 */
function layWritten(
  lines: readonly string[],
  depth: number,
): string | undefined {
  if (!lines.some((line) => line.includes("[") || line.includes("{{")))
    return undefined;
  const quotes = scriptLongQuotes(lines);
  const top = quotes.flatMap((each) =>
    each.flatMap((quote) => (quote.value ? [quote.value] : [])),
  );
  if (!top.length) return undefined;
  const within = (at: number) =>
    top.find((value) => value.at < at && at <= value.endAt);
  // Words over several lines aren't moved by this.
  if (
    top.some(
      (value) =>
        !value.closed ||
        value.quotes
          .slice(value.at, value.endAt + 1)
          .some((each) => each.some((quote) => !quote.opens || !quote.closes)),
    ) ||
    quotes.some(
      (each, at) =>
        !within(at) &&
        each.some((quote) => !quote.value && (!quote.opens || !quote.closes)),
    )
  )
    return undefined;
  const masked = scriptMaskedLines(lines, quotes);
  const comments = lines.map((line, at) => {
    const from = commentStart(masked[at]!);
    return from < 0 ? "" : line.slice(from).trimEnd();
  });
  /** The lines whose comment has been put somewhere. */
  const used = new Set<number>();
  const comment = (at: number) => {
    if (used.has(at) || !comments[at]) return "";
    used.add(at);
    return ` ${comments[at]}`;
  };
  const indent = (level: number) => "  ".repeat(level);

  type Piece = { at: number; start: number; end: number };
  const pieces = (
    all: readonly Piece[],
    inside: readonly ScriptWritten[],
    level: number,
    long?: ScriptWritten,
  ): string => {
    const values: string[] = [];
    const text = all
      .map((piece) => {
        let out = "";
        let from = piece.start;
        for (const inner of inside) {
          if (inner.at !== piece.at || inner.start < from) continue;
          out += `${lines[piece.at]!.slice(from, inner.start)}"${VALUE_HERE}${values.length}"`;
          values.push(
            value(inner, level, inner.endAt > inner.at || inner === long),
          );
          from = inner.endAt === piece.at ? inner.end : piece.end;
        }
        return out + lines[piece.at]!.slice(from, piece.end);
      })
      .join(" ");
    return tidyWords(text).replace(
      new RegExp(`"${VALUE_HERE}(\\d+)"`, "g"),
      (_all, at: string) => values[Number(at)]!,
    );
  };
  const value = (
    written: ScriptWritten,
    level: number,
    spread: boolean,
  ): string => {
    const [open, close] = written.kind === "list" ? ["[", "]"] : ["{{", "}}"];
    const named = (part: ScriptWritten["parts"][number], deep: number) => {
      const first = part.pieces[0];
      const name = lines[part.at]!.slice(
        part.start,
        first && first.at === part.at ? first.start : part.end,
      ).trim();
      const held = pieces(part.pieces, part.inside, deep);
      return written.kind === "record" && part.colon
        ? `${name.replace(/\s*:$/, "")}: ${held}`
        : `${name && !first ? name : ""}${held}`;
    };
    if (!spread) {
      const all = written.parts.map((part) => named(part, level)).join(", ");
      return written.kind === "list"
        ? `[${all}]`
        : all
          ? `{{ ${all} }}`
          : "{{}}";
    }
    const rows: string[] = [];
    const ends = new Set(written.parts.map((part) => part.endAt));
    let line = open + (ends.has(written.at) ? "" : comment(written.at));
    rows.push(line);
    let before = written.at;
    const notes = (to: number) => {
      for (let at = before + 1; at < to; at += 1) {
        const note = comment(at);
        if (note) rows.push(indent(level + 1) + note.trim());
      }
    };
    written.parts.forEach((part, index) => {
      notes(part.at);
      const text = named(part, level + 1);
      const last = written.parts[index + 1]?.endAt !== part.endAt;
      rows.push(
        `${indent(level + 1)}${text},${
          last && part.endAt !== written.endAt ? comment(part.endAt) : ""
        }`,
      );
      before = Math.max(before, part.endAt);
    });
    notes(written.endAt);
    line = indent(level) + close;
    rows.push(line);
    return rows.join("\n");
  };

  const lay = (long?: ScriptWritten) => {
    used.clear();
    const all: Piece[] = [];
    lines.forEach((line, at) => {
      const open = within(at);
      if (open && open.endAt !== at) return;
      const from = commentStart(masked[at]!);
      all.push({
        at,
        start: open ? open.end : 0,
        end: from < 0 ? line.length : from,
      });
    });
    const text = pieces(all, top, depth, long).trim();
    const tail = comment(lines.length - 1);
    return indent(depth) + text + tail;
  };
  let laid = lay();
  // A single line that is too long has its first list or record spread.
  if (!laid.includes("\n") && laid.length > SCRIPT_WRAP_LETTERS)
    laid = lay(top[0]);
  // A comment this found no place for stays where it is: nothing is lost.
  return comments.some((each, at) => each && !used.has(at)) ? undefined : laid;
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
  const laid = layWritten(lines, depth);
  if (laid !== undefined) return { ...line, raw: laid, depth, before: [] };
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
