/**
 * The converter's second step: a script of generation 2, whose rules heard
 * "triggers", made one of generation 3, whose rules get messages. It is
 * read with the reader of generation 2, kept only for this, and its old
 * words are changed where that reader found them.
 */
import {
  lexScript as lexPrevious,
  readScriptTree as readPreviousTree,
  triggerOwnSource,
} from "@splatlabsgames/splat-script-2";

import { createSplatScript, type SplatScript } from "../language";
import {
  commentStart,
  MESSAGE_TARGET_KEY,
  MESSAGE_VARIABLE,
  messageWrittenSource,
  PROPERTY_VARIABLE,
  SCRIPT_PLAIN_WORD,
  scriptLongQuotes,
  scriptQuotedParts,
  SENDER_ID_KEY,
  THEIR_VARIABLE,
} from "../lexer";
import { strictSyntaxProblems } from "../strict-validation";
import type { Vocabulary } from "../vocabulary";
import type {
  MigrationContext,
  MigrationEdit,
  MigrationNote,
  MigrationResult,
  MigrationStatus,
} from "./convert";
import { migrationExecutionMatches } from "./equivalence";
import { asPreviousReading, previousMigrationLanguage } from "./structure";

/** The old word, and the start of what the old reader made of it. */
const OLD_WORD = "trigger";
const OLD_VARIABLE = `${OLD_WORD}:`;
const OLD_ID = new RegExp(String.raw`\{\s*${OLD_WORD}\s+id\s*\}`, "gi");
/** In words in quotes, outside code: only before another's @variable. */
const OLD_ID_BEFORE_VARIABLE = new RegExp(
  String.raw`${OLD_ID.source}(?=(?:'s)?[ \t]*@[a-z0-9_])`,
  "gi",
);
const OLD_ID_WORDS = new RegExp(String.raw`${OLD_WORD}\s+id`, "gi");
/** The names the language itself gave things in generation 2, old to new. */
const OLD_NAMES: Readonly<Record<string, string>> = {
  [OLD_WORD]: "broadcast",
  stopTriggering: "stopMessage",
  stop_triggering: "stop_message",
};
/** What a problem says of a name the new words took: it needs a person. */
const TAKEN_CODES = new Set(["learn.name-shape-word", "id.family-taken"]);
/** A function's name that the new words don't allow. */
const TAKEN_NAME =
  /^(?:broadcast|parent)\b|^do(?:$|\s+(?:when|whenever|every|after|before)\b)/i;

type Old = ReturnType<typeof previousMigrationLanguage>;
type Change = {
  start: number;
  end: number;
  replacement: string;
  said?: string;
};

/** Today's readers made so far, by the vocabulary they are for. */
const languages = new WeakMap<object, SplatScript>();
const PLAIN: Vocabulary = { name: "migration" };

function languageFor(vocabulary: Vocabulary = PLAIN): SplatScript {
  let made = languages.get(vocabulary);
  if (!made) languages.set(vocabulary, (made = createSplatScript(vocabulary)));
  return made;
}

/** What the old reader joined after its word: `trigger @count`, `trigger name`. */
function oldValues(old: Old): RegExp {
  return new RegExp(
    String.raw`(?<!\{\s*)\b${OLD_WORD}(?=\s+(?:@[a-z0-9_]+|\d+(?:st|nd|rd|th)?\s+value\b|(${triggerOwnSource(old)})\b))`,
    "gi",
  );
}

/** The new word for a match of oldValues: who sent it, or what it brought. */
const newWord = (own: string | undefined) =>
  own !== undefined && /^(?:name|id)$/i.test(own) ? "sender" : "message";

/** The parts of words in quotes that are code: "(@count + 1)", "({Baker} @x)". */
function codeInWords(text: string): { start: number; end: number }[] {
  const found: { start: number; end: number }[] = [];
  for (let at = 0; at < text.length; at += 1) {
    if (text[at] === "\\") at += 1;
    else if (text[at] === "(" && /[@{]/.test(text[at + 1] ?? "")) {
      let depth = 0;
      let end = at;
      for (; end < text.length; end += 1) {
        if (text[end] === "\\") end += 1;
        else if (text[end] === "(") depth += 1;
        else if (text[end] === ")" && (depth -= 1) === 0) break;
      }
      found.push({ start: at, end: Math.min(end + 1, text.length) });
      at = end;
    }
  }
  return found;
}

/** A line's parts outside quotes and comments, and its words in quotes. */
function lineParts(
  line: string,
  long: ReturnType<typeof scriptLongQuotes>[number],
): { start: number; end: number; quoted: boolean }[] {
  const parts: { start: number; end: number; quoted: boolean }[] = [];
  const code = (from: number, to: number, last: boolean) => {
    const text = line.slice(from, to);
    const comment = last ? commentStart(text) : -1;
    let at = from;
    for (const part of scriptQuotedParts(
      comment < 0 ? text : text.slice(0, comment),
    )) {
      parts.push({
        start: at,
        end: at + part.text.length,
        quoted: part.quoted,
      });
      at += part.text.length;
    }
  };
  // Words over several lines are words on each of them. (A list or a
  // record written over lines is code.)
  const words = long.filter((quote) => quote.value === undefined);
  let from = 0;
  for (const quote of words) {
    if (quote.start > from) code(from, quote.start, false);
    parts.push({ start: quote.start, end: quote.end, quoted: true });
    from = quote.end;
  }
  if (from < line.length) code(from, line.length, true);
  return parts;
}

/** Whether the old tree is a rule that happened at one thing. */
type Rules = { from: number; to: number; target: boolean }[];

function changesOnLine(
  line: string,
  parts: ReturnType<typeof lineParts>,
  tokens: readonly {
    type: string;
    value?: unknown;
    start: number;
    end: number;
  }[],
  id: string,
  old: Old,
  current: SplatScript,
  phrases: readonly { was: RegExp; now: string }[],
  /** The old reader took the line for one that starts a spy. */
  spy: boolean,
): Change[] {
  const changes: Change[] = [];
  const word = (index: number) => {
    const token = tokens[index];
    return token?.type === "word" ? String(token.value) : undefined;
  };
  // The line's own first word, past "log" or "debug".
  const at = word(0) === "log" || word(0) === "debug" ? 1 : 0;
  const first = tokens[at];
  // "log trigger @spy": after "log" the old lexer took the two for a value.
  if (
    spy &&
    at === 1 &&
    first?.type === "variable" &&
    String(first.value).startsWith(OLD_VARIABLE)
  )
    changes.push({
      start: first.start,
      end: first.start + OLD_WORD.length,
      replacement: "do",
    });
  else if (first && word(at) === OLD_WORD) {
    const next = tokens[at + 1];
    const family =
      word(at + 1) === "my" &&
      word(at + 2) === "family" &&
      tokens.length === at + 3;
    changes.push(
      family
        ? {
            start: first.start,
            end: tokens[at + 2]!.end,
            replacement: "parent",
          }
        : {
            start: first.start,
            end: first.end,
            // A spy is started, and a name is broadcast.
            replacement: next?.type === "variable" ? "do" : "broadcast",
          },
    );
  } else if (
    first &&
    word(at) === "stop" &&
    word(at + 1) === "triggering" &&
    tokens.length === at + 2
  )
    changes.push({
      start: tokens[at + 1]!.start,
      end: tokens[at + 1]!.end,
      replacement: "the message",
    });
  const lineStart = changes[0]?.start;
  const values = oldValues(old);
  const written = new RegExp(messageWrittenSource(current), "gi");
  for (const part of parts) {
    const text = line.slice(part.start, part.end);
    const inPart = (
      found: RegExpMatchArray,
      replacement: string,
      said?: string,
    ) =>
      changes.push({
        start: part.start + found.index!,
        end: part.start + found.index! + found[0].length,
        replacement,
        ...(said ? { said } : {}),
      });
    if (!part.quoted) {
      for (const found of text.matchAll(OLD_ID)) inPart(found, `{${id}}`);
      for (const found of text.matchAll(values))
        if (part.start + found.index !== lineStart)
          inPart(found, newWord(found[1]));
      for (const phrase of phrases)
        for (const found of text.matchAll(phrase.was))
          inPart(found, phrase.now);
      continue;
    }
    // Words in quotes. What already says "message @count" there was plain
    // words, and stays so after a backslash.
    for (const found of text.matchAll(written))
      changes.push({
        start: part.start + found.index,
        end: part.start + found.index,
        replacement: "\\",
        said: `"${found[0]}" in quotes now reads a message, so a backslash keeps it as words.`,
      });
    for (const found of text.matchAll(values)) {
      const now = newWord(found[1]);
      const rest =
        /^\s+(?:@[a-z0-9_]+|\d+[a-z]*\s+value|[a-z]+(?:[- ][a-z]+)*?(?=\W|$))/i.exec(
          text.slice(found.index + found[0].length),
        )![0];
      inPart(
        found,
        now,
        `"${found[0]}${rest}" in quotes is now "${now}${rest}".`,
      );
    }
    // The ID is read in code, and before another's @variable.
    const code = codeInWords(text);
    for (const found of text.matchAll(OLD_ID)) {
      const end = found.index + found[0].length;
      if (
        code.some((each) => each.start <= found.index && end <= each.end) ||
        /^(?:'s)?[ \t]*@[a-z0-9_]/i.test(text.slice(end))
      )
        inPart(found, `{${id}}`, `"${found[0]}" in quotes is now "{${id}}".`);
    }
  }
  return changes.sort((a, b) => a.start - b.start || a.end - b.end);
}

/**
 * The old reader's tree with the old names changed to the new ones, so it
 * can be compared with the new reader's. `id` is what `{trigger id}` is
 * now in this part of the script.
 */
function renamed(
  value: unknown,
  id: string,
  ids: Readonly<Record<string, string>>,
  values: RegExp,
  written: RegExp,
): unknown {
  const walk = (each: unknown, key?: string): unknown => {
    if (Array.isArray(each)) return each.map((one) => walk(one));
    if (typeof each === "string") {
      if (key === "type" || key === "op" || key === "word" || key === "kind")
        return ids[each] ?? OLD_NAMES[each] ?? each;
      if (each.startsWith(OLD_VARIABLE))
        return MESSAGE_VARIABLE + each.slice(OLD_VARIABLE.length);
      if (each.startsWith(THEIR_VARIABLE) || each.startsWith(PROPERTY_VARIABLE))
        return each.replace(OLD_ID_WORDS, id);
      if (key === "id" && /^\s*trigger\s+id\s*$/i.test(each)) return id;
      return (
        each
          .replace(written, (found) => SCRIPT_PLAIN_WORD + found)
          // (A game may keep a line's words with a capital: "Trigger @words".)
          .replace(values, (found: string, own?: string) => {
            const word = newWord(own);
            return /^[A-Z]/.test(found)
              ? word[0]!.toUpperCase() + word.slice(1)
              : word;
          })
          .replace(OLD_ID_BEFORE_VARIABLE, `{${id}}`)
      );
    }
    if (each === null || typeof each !== "object") return each;
    return Object.fromEntries(
      Object.entries(each).map(([name, entry]) => [name, walk(entry, name)]),
    );
  };
  return walk(value);
}

/** The second step: the words of generation 2 made those of generation 3. */
export function convertWords(
  source: string,
  context: MigrationContext = {},
): MigrationResult {
  const current = languageFor(context.vocabulary);
  const old = previousMigrationLanguage(context.vocabulary, context.previous);
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const reading = context.reading;
  const oldReading = context.previousReading ?? reading;
  const before = oldReading
    ? old.parseStrict(source, asPreviousReading(oldReading))
    : undefined;

  // Which lines are in a rule that happened at one thing: there the old
  // ID is the thing, and everywhere else it is who sent the message.
  const rules: Rules = [];
  const tree = readPreviousTree(old, source);
  let ruleAt = 0;
  for (const node of tree.body) {
    if (node.kind !== "rule") continue;
    const event = before?.rules[ruleAt]?.event.word;
    ruleAt += 1;
    const next = tree.body[tree.body.indexOf(node) + 1];
    rules.push({
      from: node.head.number,
      to: node.end?.number ?? (next ? scriptHeadLine(next) - 1 : lines.length),
      target: current.words.some((word) => word.id === event && word.target),
    });
  }
  const sameRules = before !== undefined && before.rules.length === ruleAt;
  const idOn = (number: number) =>
    sameRules &&
    rules.some(
      (rule) => rule.target && rule.from <= number && number <= rule.to,
    )
      ? MESSAGE_TARGET_KEY
      : SENDER_ID_KEY;

  const byLine = new Map<number, ReturnType<typeof lexPrevious>["tokens"]>();
  for (const token of lexPrevious(old, source).tokens) {
    if (token.type === "newline" || token.type === "end-of-script") continue;
    const list = byLine.get(token.line) ?? [];
    list.push(token);
    byLine.set(token.line, list);
  }
  const phrases = (context.vocabulary?.was?.phrases ?? []).map((phrase) => ({
    was: new RegExp(
      String.raw`\b${phrase.was
        .trim()
        .split(/\s+/)
        .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join(String.raw`\s+`)}\b`,
      "gi",
    ),
    now: phrase.now,
  }));
  // The lines the old reader took for ones that start a spy.
  const spies = new Set<number>();
  const find = (each: unknown): void => {
    if (Array.isArray(each)) return each.forEach(find);
    if (each === null || typeof each !== "object") return;
    const { type, spy, line } = each as Record<string, unknown>;
    if (type === OLD_WORD && spy !== undefined && typeof line === "number")
      spies.add(line);
    Object.values(each).forEach(find);
  };
  find([before?.rules, before?.words]);
  const long = scriptLongQuotes(lines);
  const edits: MigrationEdit[] = [];
  const notes: MigrationNote[] = [];
  let oldWords = 0;
  const changed = lines.map((line, index) => {
    const number = index + 1;
    const changes = changesOnLine(
      line,
      lineParts(line, long[index] ?? []),
      byLine.get(number) ?? [],
      idOn(number),
      old,
      current,
      phrases,
      spies.has(number),
    );
    if (
      changes.some(
        (change, at) => at > 0 && changes[at - 1]!.end > change.start,
      )
    ) {
      notes.push({
        line: number,
        start: 0,
        end: line.length,
        severity: "warning",
        message:
          "This line has overlapping syntax changes. Review it manually; it has been left unchanged.",
      });
      return { line, changes: [] };
    }
    oldWords += changes.filter((change) => change.replacement !== "\\").length;
    return { line, changes };
  });

  const strict = (text: string) =>
    reading ? current.parseStrict(text, reading) : undefined;
  // Nothing old in it: it is of this generation already, or it isn't a
  // script of either.
  if (oldWords === 0) {
    const parsed = strict(source);
    const failed = parsed?.problems.some((each) => each.severity === "error");
    const strictProblems = strictSyntaxProblems(source);
    return {
      verified: parsed !== undefined && !failed && !strictProblems.length,
      status:
        failed || strictProblems.length
          ? "invalid"
          : parsed?.problems.some((each) => each.severity === "warning")
            ? "needs-review"
            : "current",
      source,
      converted: source,
      edits: [],
      notes: (parsed?.problems ?? []).map((problem) => ({
        ...problem,
        severity: problem.severity === "tip" ? "info" : problem.severity,
      })),
      strictProblems,
    };
  }

  const converted = changed
    .map(({ line, changes }, index) => {
      let next = line;
      for (const change of [...changes].reverse()) {
        next =
          next.slice(0, change.start) +
          change.replacement +
          next.slice(change.end);
      }
      for (const change of changes) {
        edits.push({
          line: index + 1,
          start: change.start,
          end: change.end,
          old: line.slice(change.start, change.end),
          replacement: change.replacement,
          reason: "message-words",
        });
        if (change.said)
          notes.push({
            line: index + 1,
            start: change.start,
            end: change.end,
            severity: "info",
            target: "source",
            message: change.said,
          });
      }
      return next;
    })
    .join("\n");

  const strictProblems = strictSyntaxProblems(converted);
  let verified = false;
  if (reading && before) {
    for (const problem of before.problems) {
      if (problem.severity === "tip") continue;
      notes.push({
        ...problem,
        target: "source",
        severity: "warning",
        message: `Original script: ${problem.message}`,
      });
    }
    // A function the new words took the name of: a person renames it.
    const taken = before.words.filter((word) => TAKEN_NAME.test(word.name));
    for (const word of taken)
      notes.push({
        line: (word as { line?: number }).line ?? 1,
        start: 0,
        end: 1,
        target: "source",
        severity: "warning",
        message: `A function's name can't start with "${word.name.split(" ")[0]}" now. Give it another name, here and where it is called.`,
      });
    if (!strictProblems.length && !taken.length) {
      const after = current.parseStrict(converted, reading);
      for (const problem of after.problems) {
        if (problem.severity === "tip") continue;
        notes.push({
          ...problem,
          target: "converted",
          severity:
            problem.code && TAKEN_CODES.has(problem.code)
              ? "warning"
              : problem.severity,
        });
      }
      if (
        !before.problems.some((problem) => problem.severity === "error") &&
        !after.problems.some((problem) => problem.severity === "error")
      ) {
        const ids = context.vocabulary?.was?.ids ?? {};
        const values = oldValues(old);
        const written = new RegExp(messageWrittenSource(current), "gi");
        const now = (part: unknown, id: string) =>
          renamed(part, id, ids, values, written);
        verified = migrationExecutionMatches(
          {
            ...(now({ ...before, rules: [] }, SENDER_ID_KEY) as object),
            rules: before.rules.map((rule, index) =>
              now(
                rule,
                sameRules && rules[index]?.target
                  ? MESSAGE_TARGET_KEY
                  : SENDER_ID_KEY,
              ),
            ),
          },
          after,
        );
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
        : "converted";
  return { status, verified, source, converted, edits, notes, strictProblems };
}

/** The first line of a part of the old reader's tree. */
function scriptHeadLine(
  node: ReturnType<typeof readPreviousTree>["body"][number],
): number {
  switch (node.kind) {
    case "line":
    case "note":
      return node.line.number;
    case "if":
      return node.branches[0]!.head.number;
    default:
      return node.head.number;
  }
}
