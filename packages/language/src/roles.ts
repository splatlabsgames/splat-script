/**
 * The parts of a script line, for coloring it: what the reader reads each
 * letter as. The command keeps its kind's color ("chase", "when … touches
 * me"); the rest of the line shows what it is: a function ("the number
 * of", "sum with"), a @variable or a property read as a value ("my size"),
 * who ("my", "I", "{Guard}"), a comparison ("is at least"), an option
 * ("for 2 seconds", "to {Hero}"), a number with its unit ("3 blocks"),
 * words in quotes, or a # note.
 *
 * It reads one line on its own, by the vocabulary's words and the lexer,
 * so the colors follow the language without knowing the rest of the
 * script. Everything it knows of a game is the vocabulary's data: none of
 * the game's own code (its hooks) is asked, so a tool that holds only the
 * data colors a script the same way.
 */
import { isScriptCoreWord } from "./core-words";
import { scriptIdKey } from "./ids";
import type { SplatScript } from "./language";
import {
  commentStart,
  lexScript,
  scriptLongQuotes,
  scriptMaskedLines,
  type ScriptWritten,
  readPropertyVariable,
  readTheirVariable,
  readMessageVariable,
  scriptMessageValues,
  messageOwnOf,
  messageWrittenRead,
  messageWrittenSource,
} from "./lexer";
import { groupLines, isEndLine, scriptVariableLineWords } from "./lines";
import { readPathVariable } from "./paths";
import type { PhraseToken } from "./phrases";
import { scriptPhraseTrace } from "./phrases";
import { readLearnHeader } from "./read/names";
import {
  readScriptTree,
  type ScriptTreeBody,
  type ScriptTreeLine,
} from "./tree";
import { scriptReadWords, type ScriptWordKind } from "./words";

/** What a letter of a script line is. */
export type ScriptPartRole =
  | ScriptWordKind
  /** if, else, repeat, end: the script's shape. */
  | "block"
  /** "learn to", which makes a function. */
  | "learn"
  /** "repeat", its "end", "stop repeating": doing steps again and again. */
  | "loop"
  /** What sets: the "is" of "@count is 3", "goes up by", "starts at". */
  | "set"
  /** How a change goes: "slowly", "very quickly". */
  | "adverb"
  /** Works something out: "the number of", "sum with", "whether". */
  | "function"
  /**
   * A step that names no function the script can call, like a typo
   * ("wibble"): only when the callable functions are known (scriptRoles).
   */
  | "unknown"
  /** "is at least", "and", "<": a check's comparison. */
  | "compare"
  /** What a check compares by: "under", "at least", "more than", "<". */
  | "comparison"
  /** "and", "or": join checks. */
  | "join"
  /** After the command: "for 2 seconds", "slowly", "to {Hero}", "and go". */
  | "option"
  /** A @variable, in quotes too, unless it's written `\@name`. */
  | "variable"
  /** A value something has: "size" in "my size", "row" in "{Guard}'s row". */
  | "property"
  /** Who: "my", "I", "me". An {ID} is "id". */
  | "who"
  /** A number with its unit, and yes, no, nothing, and a setting's word ("dark"). */
  | "number"
  | "text"
  | "id"
  | "comment"
  /** A "log" line, all of it: for the builder's log, not the game. */
  | "log"
  | "plain";

/** Words that check two values, and join checks. */
const COMPARE_WORDS = new Set([
  "is",
  "are",
  "not",
  "equals",
  "at",
  "least",
  "most",
  "under",
  "over",
  "below",
  "above",
  "less",
  "more",
  "fewer",
  "greater",
  "than",
  "and",
  "or",
  "<",
  ">",
  "<=",
  ">=",
  "≤",
  "≥",
]);

/** The script's own owner. */
const WHO_WORDS = new Set(["my", "me", "i", "they"]);

/** The units every game's numbers can have: time, a share, and "repeat 20 times". */
const CORE_UNIT_WORDS = [
  "second",
  "seconds",
  "sec",
  "secs",
  "s",
  "minute",
  "minutes",
  "percent",
  "%",
  "time",
  "times",
];

/** Words that start an option: "for 2 seconds", "slowly", "with ease-in". */
const OPTION_WORDS = new Set([
  "for",
  "over",
  "with",
  "slowly",
  "quickly",
  "very",
  "ease",
  "ease-in",
  "ease-out",
  "ease-in-out",
  "linear",
]);

/** Words only a check has, in every game: "a 1 in 3 chance". */
const CORE_CHECK_WORDS = ["chance"];

/** Words that are values: yes, no, nothing. */
const VALUE_WORDS = new Set(["yes", "no", "nothing"]);

/** What sets a @variable, in every game: "is", "goes up by". */
const CORE_SET_WORDS = ["=", "goes", "up", "down", "by"];

/** What the colors know of one game: all of it from its vocabulary's data. */
type RoleTables = {
  /**
   * Words after a @variable that start a line about the @variable itself
   * ("@x is 3", "@x goes up by 1"), not a telling ("@boss attack").
   */
  toldVariableNot: ReadonlySet<string>;
  /** A number's unit, colored with the number before it. */
  unitWords: ReadonlySet<string>;
  /** The kind of word each step's, mode's or setting's first word starts. */
  firstWords: ReadonlyMap<string, ScriptPartRole>;
  /**
   * Every setting's words ("dark", "lobbed", "shot"), and what a message
   * brings ("speed boost" for `message power-up`): values.
   */
  choiceWords: ReadonlySet<string>;
  /** Words only a check has: "near", "within 5 blocks of", "out of sight". */
  checkWords: ReadonlySet<string>;
  /** Words in a check that work a value out, each as its words: "number of". */
  checkFunctions: readonly (readonly string[])[];
  /** What "is" sets with, on a line that sets: "is", "goes up by", "starts at". */
  setWords: ReadonlySet<string>;
  /** The first word of what sets, written on its own: "goes", "starts". */
  setLeads: ReadonlySet<string>;
  /** After the value on a line that sets a @variable: where it is from. */
  valueOptions: ReadonlySet<string>;
  /** An entity's plain word where a property says whose it is: "hero". */
  entityWords: ReadonlySet<string>;
  /** An entity's plain word where a word's pattern names it: "hero", "heroes". */
  plainWords: ReadonlySet<string>;
  /**
   * The entities whose ID starts a word's pattern, by key: "{Game} give
   * …" is the line's own step, not the game being told to give.
   */
  leadEntities: ReadonlySet<string>;
  /**
   * The first words of steps that have no pattern (the game's own code
   * reads them): the word is the step, the rest its options.
   */
  looseSteps: ReadonlySet<string>;
  /** The words of a property read as a value. */
  propertyWords: ReadonlySet<string>;
  /** "message @count" and the like inside math or words. */
  messageWritten: RegExp;
  /** Lines' colors read already (scriptLineRoles), by "end" kind and text. */
  lineRoles: Map<string, readonly ScriptPartRole[]>;
};

function tablesOf(splat: SplatScript): RoleTables {
  return splat.kept("roles", () => {
    const { vocabulary } = splat;
    const colors = vocabulary.colors ?? {};
    const read = scriptReadWords(splat);
    const entities = vocabulary.entities ?? [];
    const entityKeys = new Set(
      entities.map((entity) => scriptIdKey(entity.id)),
    );

    const firstWords = new Map<string, ScriptPartRole>();
    const looseSteps = new Set<string>();
    const leadEntities = new Set<string>();
    const setWords = new Set(CORE_SET_WORDS);
    const setLeads = new Set(["goes"]);
    for (const word of read) {
      // A step of the game's with no pattern: its example's first word
      // leads it. (The language reads its own, "test" and "log".)
      if (
        word.kind === "step" &&
        !word.patterns.length &&
        !isScriptCoreWord(word.id)
      ) {
        const lead = /^[a-z][a-z'-]*(?=\s)/i.exec(word.example)?.[0];
        if (lead) looseSteps.add(lead.toLowerCase());
      }
      for (const pattern of word.patterns) {
        const parts = pattern.split(" ");
        const braces = /^\{(.+)\}$/.exec(parts[0]!);
        if (braces && entityKeys.has(scriptIdKey(braces[1]!)))
          leadEntities.add(scriptIdKey(braces[1]!));
        // "@coins starts at 10": the words between the @variable and its
        // value are what sets it.
        if (word.declares && parts[0] === "{variable}") {
          const until = parts.findIndex(
            (part, at) => at > 0 && part.startsWith("{"),
          );
          const sets = parts.slice(1, until < 0 ? parts.length : until);
          for (const each of sets) setWords.add(each.toLowerCase());
          if (sets[0]) setLeads.add(sets[0].toLowerCase());
        }
        if (word.retired || word.kind === "event" || word.kind === "remember")
          continue;
        const first = parts[0]!.toLowerCase();
        if (!first.startsWith("{") && first !== "my" && first !== "i")
          if (!firstWords.has(first)) firstWords.set(first, word.kind);
      }
    }

    const unitWords = new Set([
      ...CORE_UNIT_WORDS,
      ...Object.values(vocabulary.argKinds ?? {}).flatMap((kind) =>
        kind.type === "number"
          ? [...(kind.units ?? []), ...(kind.unit ?? [])]
          : [],
      ),
      ...(colors.units ?? []),
    ]);

    // A property that has an owner ("my health", "{Guard}'s row") names
    // itself in math too; one led in by a word ("settings belt speed") is
    // read whole.
    const propertyWords = new Set(
      colors.properties ?? [
        ...(vocabulary.properties ?? []).flatMap((property) =>
          property.of && "lead" in property.of
            ? []
            : [...property.words, ...(property.to ?? [])],
        ),
        ...entities.flatMap((entity) =>
          entity.word ? [`${entity.word}'s`] : [],
        ),
      ],
    );

    return {
      toldVariableNot: new Set([...scriptVariableLineWords(splat), "are"]),
      unitWords,
      firstWords,
      choiceWords: new Set([
        ...read.flatMap((word) =>
          word.kind === "look"
            ? (word.choices ?? []).flatMap((choice) => choice.split(" "))
            : [],
        ),
        ...scriptMessageValues(splat).flatMap((value) =>
          (value.choices ?? []).flatMap((choice) => choice.split(" ")),
        ),
      ]),
      checkWords: new Set([...CORE_CHECK_WORDS, ...(colors.checks ?? [])]),
      checkFunctions: (colors.checkFunctions ?? []).map((words) =>
        words.toLowerCase().trim().split(/\s+/),
      ),
      setWords,
      setLeads,
      valueOptions: new Set(colors.valueOptions ?? []),
      entityWords: new Set(
        entities.flatMap((entity) => (entity.word ? [entity.word] : [])),
      ),
      plainWords: new Set(
        entities.flatMap((entity) =>
          entity.plainWord ? [entity.plainWord] : [],
        ),
      ),
      leadEntities,
      looseSteps,
      propertyWords,
      messageWritten: new RegExp(messageWrittenSource(splat), "gi"),
      lineRoles: new Map(),
    };
  });
}

/** What an "end" closes: a "repeat", an "if", a "learn to", or a rule. */
export type ScriptEndOf = "repeat" | "if" | "learn" | "rule";

/**
 * What each line's "end" closes, as the reader reads it (tree.ts):
 * the "repeat", "if", "learn to" or rule it ends, whatever its indent. A
 * stray "end" with nothing to close is colored as an if's. Undefined for
 * a line that isn't an "end".
 */
export function scriptEndsOf(
  splat: SplatScript,
  source: string,
): (ScriptEndOf | undefined)[] {
  const ends: (ScriptEndOf | undefined)[] = source
    .split("\n")
    .map(() => undefined);
  const mark = (line: ScriptTreeLine | undefined, of: ScriptEndOf) => {
    if (line) ends[line.number - 1] = of;
  };
  const walk = (body: ScriptTreeBody) => {
    for (const node of body)
      switch (node.kind) {
        case "line":
          if (!node.line.read.broken && isEndLine(node.line.read))
            mark(node.line, "if");
          break;
        case "note":
          break;
        case "rule":
        case "learn":
        case "repeat":
          walk(node.body);
          mark(node.end, node.kind);
          break;
        case "if":
          for (const branch of node.branches) walk(branch.body);
          if (node.otherwise) walk(node.otherwise.body);
          mark(node.end, "if");
          break;
      }
  };
  walk(readScriptTree(splat, source).body);
  return ends;
}

/**
 * Each line's roles (scriptLineRoles), each "end" by what it closes. With
 * `callable`, the functions the script can call besides its own (its
 * family's and the game script's), a step naming none of them, nor one
 * the script learns, is "unknown" instead of a function.
 */
export function scriptRoles(
  splat: SplatScript,
  source: string,
  callable?: readonly string[],
): ScriptPartRole[][] {
  const lines = source.split("\n");
  const ends = scriptEndsOf(splat, source);
  const known = callable && knownCalls(splat, source, callable);
  const quotes = scriptLongQuotes(lines);
  const masked = scriptMaskedLines(lines, quotes);
  const over = writtenRoles(splat, lines, quotes);
  return lines.map((line, index) => {
    const roles = markUnknownCall(
      scriptLineRoles(splat, masked[index]!, ends[index]),
      masked[index]!,
      known,
    );
    // Words over several lines are words on each line they are on, with
    // what is filled in in them. A list or a record written out has the
    // colors of its values, and a record's names are a property's.
    for (const { start, end } of quotes[index]!) {
      const painted = over[index]?.slice(start, end);
      if (painted && painted.length === end - start && painted[0]) {
        roles.splice(start, end - start, ...(painted as ScriptPartRole[]));
        continue;
      }
      roles.splice(
        start,
        end - start,
        ...quotedParts(
          line.slice(start, end),
          new Array<ScriptPartRole>(end - start).fill("text"),
        ),
      );
    }
    return roles;
  });
}

/** What stands for a value while what is round it is colored. */
const WRITTEN_LEAD = "@x = ";

/**
 * The colors of the lists and records written out in a script, for each
 * line they are on: undefined where there is none.
 */
function writtenRoles(
  splat: SplatScript,
  lines: readonly string[],
  quotes: ReturnType<typeof scriptLongQuotes>,
): (ScriptPartRole | undefined)[][] {
  const over: (ScriptPartRole | undefined)[][] = [];
  const set = (
    at: number,
    start: number,
    end: number,
    role: ScriptPartRole,
  ) => {
    const row = (over[at] ??= []);
    for (let each = start; each < end; each += 1) row[each] = role;
  };
  const paint = (value: ScriptWritten) => {
    for (let at = value.at; at <= value.endAt; at += 1) {
      const line = lines[at] ?? "";
      const start = at === value.at ? value.start : 0;
      const end = at === value.endAt ? value.end : line.length;
      set(at, start, end, "plain");
      // A comment that ends a line inside it.
      const rest = line.slice(start, end);
      const comment = commentStart(
        scriptMaskedLines([rest], scriptLongQuotes([rest]))[0] ?? rest,
      );
      if (comment >= 0 && at !== value.endAt)
        set(at, start + comment, end, "comment");
    }
    for (const part of value.parts) {
      const first = part.pieces[0];
      if (value.kind === "record" && part.colon) {
        const line = lines[part.at] ?? "";
        const to = first && first.at === part.at ? first.start : part.end;
        const name = /^\s*("(?:[^"\\]|\\.)*"|[^\s:]+)/.exec(
          line.slice(part.start, to),
        );
        if (name)
          set(
            part.at,
            part.start + name[0].length - name[1]!.length,
            part.start + name[0].length,
            "property",
          );
      }
      for (const piece of part.pieces) {
        let text = (lines[piece.at] ?? "").slice(piece.start, piece.end);
        // A list or record inside it is colored by itself: a 0 stands in.
        for (const inner of part.inside) {
          const from = inner.at === piece.at ? inner.start : piece.start;
          const to = inner.endAt === piece.at ? inner.end : piece.end;
          if (inner.at > piece.at || inner.endAt < piece.at || to <= from)
            continue;
          text =
            text.slice(0, from - piece.start) +
            "0".padEnd(to - from) +
            text.slice(to - piece.start);
        }
        const roles = scriptLineRoles(splat, WRITTEN_LEAD + text).slice(
          WRITTEN_LEAD.length,
        );
        roles.forEach((role, each) => {
          if (text[each] !== " " && text[each] !== "\t")
            set(piece.at, piece.start + each, piece.start + each + 1, role);
        });
      }
      part.inside.forEach(paint);
    }
  };
  for (const each of quotes)
    for (const quote of each) if (quote.value) paint(quote.value);
  return over;
}

/** The functions a script can call, each as its words: its own and `callable`. */
function knownCalls(
  splat: SplatScript,
  source: string,
  callable: readonly string[],
): string[][] {
  const own = readScriptTree(splat, source).body.flatMap((node) => {
    if (node.kind !== "learn") return [];
    const head = readLearnHeader(splat, node.head.read);
    return "error" in head ? [] : [head.name];
  });
  return [...own, ...callable].map((name) =>
    name.toLowerCase().trim().split(/\s+/),
  );
}

/**
 * A step read as a call to a function of the kid's own whose name isn't
 * one the script can call (`known`): its name's words become "unknown".
 * Telling someone else ("{Baker} wave") is left alone: their functions
 * aren't known here.
 */
function markUnknownCall(
  roles: ScriptPartRole[],
  line: string,
  known: readonly (readonly string[])[] | undefined,
): ScriptPartRole[] {
  if (!known) return roles;
  const comment = commentStart(line);
  const code = comment < 0 ? line : line.slice(0, comment);
  const lead = /^(\s*)([a-z][a-z'-]*(?:[ \t]+[a-z][a-z'-]*)*)/i.exec(code);
  if (!lead) return roles;
  const start = lead[1]!.length;
  if (roles[start] !== "function") return roles;
  const words = lead[2]!.toLowerCase().split(/[ \t]+/);
  const withAt = words.indexOf("with");
  const name = withAt < 0 ? words : words.slice(0, withAt);
  if (name[0] === "all") return roles;
  const calls = (each: readonly string[]) =>
    each.length <= name.length && each.every((word, at) => word === name[at]);
  if (known.some(calls)) return roles;
  // The name's letters: its words and the spaces between them.
  const end =
    start +
    (/^[a-z][a-z'-]*(?:[ \t]+[a-z][a-z'-]*)*/i.exec(
      code.slice(start).split(/[ \t]+with\b/i)[0]!,
    )?.[0].length ?? 0);
  return roles.map((role, at) =>
    at >= start && at < end && role === "function" ? "unknown" : role,
  );
}

/**
 * Each letter's role on one line of a script (`line` as written, without
 * its newline). `endOf` is what an "end" on it closes (scriptEndsOf): a
 * "repeat"'s end is the loop's color, an "if"'s the shape's.
 */
export function scriptLineRoles(
  splat: SplatScript,
  line: string,
  endOf?: ScriptEndOf,
): ScriptPartRole[] {
  // The editor colors the whole script at every key, so each line's
  // colors are kept: only a line that changed is read again.
  const kept = tablesOf(splat).lineRoles;
  const key = `${endOf ?? ""}\u0000${line}`;
  let roles = kept.get(key);
  if (!roles) {
    roles = readLineRoles(splat, line, endOf);
    if (kept.size >= MAX_LINE_ROLES) kept.clear();
    kept.set(key, roles);
  }
  return [...roles];
}

/** How many lines' colors are kept before they are read afresh. */
const MAX_LINE_ROLES = 5000;

function readLineRoles(
  splat: SplatScript,
  line: string,
  endOf?: ScriptEndOf,
): ScriptPartRole[] {
  // "my health is under 50", "@count is at least 3": a check written on its
  // own (the help shows them so), read as an if's check.
  const indent = /^\s*/.exec(line)![0].length;
  const comment = commentStart(line);
  const named = NAMED_WITH.exec(comment < 0 ? line : line.slice(0, comment));
  const roles = named
    ? namedValueRoles(splat, line, named.index, endOf)
    : (startRoles(splat, line, endOf) ??
      (CHECK_ALONE.test(line) &&
      !NOT_ALONE.test(line) &&
      !/\bwhether\b/i.test(line)
        ? lineRoles(
            splat,
            `${line.slice(0, indent)}if ${line.slice(indent)}`,
            endOf,
          ).slice(3)
        : lineRoles(splat, line, endOf)));
  // Operators retain one role across their complete source span, including
  // the normalized tokens used internally for a symbolic comparison.
  for (const token of lexScript(splat, line).tokens) {
    if (token.type !== "word") continue;
    const role =
      token.value === ","
        ? "plain"
        : token.comparison
          ? "comparison"
          : token.binding
            ? "set"
            : undefined;
    if (role)
      for (let at = token.start; at < token.end; at += 1) roles[at] = role;
  }
  // "log …", "debug …", "dump …": the word is dimmed; the rest keeps its
  // colors.
  const logged = /^(\s*)(?:log|debug|dump)\b/i.exec(line);
  if (!logged) return roles;
  const start = logged[1].length;
  return roles.map((role, at) =>
    at >= start && at < logged[0].length ? "log" : role,
  );
}

/** "@spy = spy on", with "local" or "log" in front or not, up to the rule. */
const SPY_LINE =
  /^\s*(?:(?:log|debug|local)\s+)?@[a-z0-9_.@]+\s*=\s*spy\s+on\s+(?=\S)/i;

/**
 * "do" before a rule's first line or a spy, and "parent" before anything
 * or nothing: the word, with "log" in front or not, up to what it starts.
 */
const START_LINE =
  /^(\s*(?:(?:log|debug)\s+)?)(?:do\s+(?=(?:when|whenever|every|after|before)\b|@)|parent\b\s*)/i;

/**
 * The roles of a line in two parts, or undefined when it is in one:
 * "@spy = spy on when I start" is what sets @spy and then a rule's first
 * line, and "do when I start" and "parent cheer" are a step and then what
 * it starts. Each part is read as it would be on a line of its own.
 */
function startRoles(
  splat: SplatScript,
  line: string,
  endOf?: ScriptEndOf,
): ScriptPartRole[] | undefined {
  const comment = commentStart(line);
  const code = comment < 0 ? line : line.slice(0, comment);
  const spy = SPY_LINE.exec(code);
  if (spy)
    return [
      ...lineRoles(splat, spy[0], endOf),
      ...lineRoles(splat, line.slice(spy[0].length), endOf),
    ];
  const start = START_LINE.exec(code);
  if (!start) return undefined;
  const head = lineRoles(splat, start[0], endOf).map((role, at) =>
    at >= start[1]!.length && /\S/.test(start[0][at]!) ? "step" : role,
  );
  const rest = line.slice(start[0].length);
  return [...head, ...(rest ? lineRoles(splat, rest, endOf) : [])];
}

/** "… with @count is 5, @word is "hi"": values given by name. */
const NAMED_WITH = /\bwith\s+@[a-z0-9_]+\s*=(?!=)/i;

/**
 * A call, a broadcast or a started rule with values given by name: the words before "with" as
 * the line would read on its own, then "with" (extra), each @value's name,
 * the "is" that sets it, and the value.
 */
function namedValueRoles(
  splat: SplatScript,
  line: string,
  withAt: number,
  endOf?: ScriptEndOf,
): ScriptPartRole[] {
  const t = tablesOf(splat);
  const before = line.slice(0, withAt);
  const head =
    startRoles(splat, before, endOf) ?? lineRoles(splat, before, endOf);
  const roles: (ScriptPartRole | undefined)[] = [
    ...head,
    ...Array.from({ length: line.length - withAt }, () => undefined),
  ];
  const fill = (start: number, end: number, role: ScriptPartRole) => {
    for (let at = Math.max(0, start); at < Math.min(end, line.length); at += 1)
      roles[at] = role;
  };
  const comment = commentStart(line);
  if (comment >= 0) fill(comment, line.length, "comment");
  const tail = line.slice(withAt, comment < 0 ? line.length : comment);
  const tokens = lexScript(splat, tail).tokens;
  tokens.forEach((token, index) => {
    const start = withAt + token.start;
    const end = withAt + token.end;
    if (token.type === "number") fill(start, end, "number");
    else if (token.type === "text") fill(start, end, "text");
    else if (token.type === "id") fill(start, end, "id");
    else if (token.type === "variable")
      variableParts(t, line, { ...token, start, end }, fill);
    else if (token.type === "math") mathParts(splat, t, line, start, end, fill);
    else if (token.type === "word") {
      const word = token.value;
      const previous = tokens[index - 1];
      fill(
        start,
        end,
        word === "with"
          ? "option"
          : word === "is"
            ? "set"
            : VALUE_WORDS.has(word) ||
                (t.unitWords.has(word) && previous?.type === "number")
              ? "number"
              : "plain",
      );
    }
  });
  return finish(t, line, roles, "plain");
}

function lineRoles(
  splat: SplatScript,
  line: string,
  endOf?: ScriptEndOf,
): ScriptPartRole[] {
  const t = tablesOf(splat);
  const roles: (ScriptPartRole | undefined)[] = Array.from({
    length: line.length,
  });
  const fill = (start: number, end: number, role: ScriptPartRole) => {
    for (let at = Math.max(0, start); at < Math.min(end, line.length); at += 1)
      roles[at] = role;
  };
  const comment = commentStart(line);
  const code = comment < 0 ? line : line.slice(0, comment);
  if (comment >= 0) fill(comment, line.length, "comment");

  const lexed = lexScript(splat, code);
  const [read] = groupLines(splat, lexed.tokens, lexed.lines);
  if (!read || read.broken) return finish(t, line, roles, "plain");
  // "log" in front: a step of its own.
  if (read.logged && read.loggedAt !== undefined)
    fill(read.loggedAt, read.loggedAt + 3, "step");
  // "local" in front: its function's, like "secret".
  if (read.localAt !== undefined)
    fill(read.localAt, read.localAt + "local".length, "learn");
  const tokens = read.tokens;

  /** A value token's own role; undefined for a word. */
  const value = (token: PhraseToken) => {
    switch (token.type) {
      case "number":
        return (fill(token.start, token.end, "number"), "number");
      case "text":
        return (fill(token.start, token.end, "text"), "text");
      case "id":
        return (fill(token.start, token.end, "id"), "id");
      case "variable":
        return (variableParts(t, line, token, fill), "variable");
      case "math":
        return (
          mathParts(splat, t, line, token.start, token.end, fill),
          "variable"
        );
      case "function":
        return (fill(token.start, token.end, "option"), "option");
      case "group":
        for (const inner of token.tokens as PhraseToken[])
          if (inner.type === "word") fill(inner.start, inner.end, "function");
          else value(inner);
        return "function";
      case "result":
        return (fill(token.start, token.end, "function"), "function");
      case "written":
        return undefined;
      default:
        if (VALUE_WORDS.has(token.value))
          return (fill(token.start, token.end, "number"), "number");
        return undefined;
    }
  };
  /** Words and values from `from` on, as a check reads them. */
  const check = (from: number, base: ScriptPartRole) => {
    for (let index = from; index < tokens.length; index += 1) {
      const token = tokens[index];
      const own = value(token);
      if (own) {
        unitAfter(index, own);
        continue;
      }
      if (token.type !== "word" || roles[token.start] !== undefined) continue;
      const word = token.value;
      const role: ScriptPartRole = WHO_WORDS.has(word)
        ? "who"
        : t.entityWords.has(word)
          ? "id"
          : COMPARE_WORDS.has(word)
            ? "compare"
            : word === "whether" || inCheckFunction(index)
              ? "function"
              : base;
      fill(token.start, token.end, role);
    }
  };
  /**
   * Whether the word at `index` is one of a function a check can have
   * ("the number of", "remaining"), with the function's other words
   * round it.
   */
  const inCheckFunction = (index: number) =>
    t.checkFunctions.some((words) =>
      words.some(
        (_, offset) =>
          index - offset >= 0 &&
          words.every((each, at) => {
            const token = tokens[index - offset + at];
            return token?.type === "word" && token.value === each;
          }),
      ),
    );
  /** A unit after a value takes its role: "3 blocks", "@far blocks". */
  const unitAfter = (index: number, role: string) => {
    const next = tokens[index + 1];
    if (next?.type === "word" && t.unitWords.has(next.value))
      fill(next.start, next.end, role as ScriptPartRole);
  };
  /** The tokens from `from` to `to` as words after a command: options. */
  const options = (from: number, to = tokens.length) => {
    for (let index = from; index < to; index += 1) {
      const token = tokens[index];
      const own = value(token);
      if (own) {
        unitAfter(index, own);
        continue;
      }
      if (token.type !== "word" || roles[token.start] !== undefined) continue;
      const after = tokens[index + 1];
      const before = tokens[index - 1];
      // "2 turns a second", "per second": the number's.
      const unit =
        before !== undefined &&
        roles[before.start] === "number" &&
        (t.unitWords.has(token.value) ||
          ((token.value === "a" || token.value === "per") &&
            after?.type === "word" &&
            t.unitWords.has(after.value)));
      fill(
        token.start,
        token.end,
        unit ? "number" : WHO_WORDS.has(token.value) ? "who" : "option",
      );
    }
  };

  const first = tokens[0];
  const firstWord = first?.type === "word" ? first.value : undefined;
  const second = tokens[1];
  const word = (index: number) => {
    const token = tokens[index];
    return token?.type === "word" ? token.value : undefined;
  };

  // The script's shape.
  if (firstWord === "if" || firstWord === "else") {
    fill(first.start, first.end, "block");
    const at = word(1) === "if" ? 2 : 1;
    if (at === 2) fill(second.start, second.end, "block");
    check(at, "block");
    return finish(t, line, roles, "block");
  }
  // "test if the {Hero} is near", or `test "A name" if …`: a step, then
  // a check, as an "if" has.
  if (firstWord === "test") {
    const at = word(1) === "if" ? 1 : second?.type === "text" ? 2 : -1;
    if (at > 0 && word(at) === "if") {
      fill(first.start, first.end, "step");
      if (at === 2) value(second);
      fill(tokens[at].start, tokens[at].end, "block");
      check(at + 1, "block");
      return finish(t, line, roles, "step");
    }
  }
  // "repeat until the {Hero} is near": the loop's words, then a check,
  // as an "if" has.
  if (firstWord === "repeat" && word(1) === "until") {
    fill(first.start, first.end, "loop");
    fill(second.start, second.end, "loop");
    check(2, "loop");
    return finish(t, line, roles, "loop");
  }
  // "repeat 20 times": the loop, and how many times, one value.
  if (
    firstWord === "repeat" ||
    (firstWord === "stop" &&
      !(word(1) === "message" || (word(1) === "the" && word(2) === "message")))
  ) {
    tokens.forEach((token, index) => {
      const own = value(token);
      if (own) {
        unitAfter(index, own);
        return;
      }
      if (roles[token.start] === undefined)
        fill(token.start, token.end, "loop");
    });
    return finish(t, line, roles, "loop");
  }
  if (firstWord === "end") {
    const role: ScriptPartRole =
      endOf === "repeat"
        ? "loop"
        : endOf === "learn"
          ? "learn"
          : endOf === "rule"
            ? "event"
            : "block";
    fill(first.start, first.end, role);
    return finish(t, line, roles, role);
  }
  if (firstWord === "import" && tokens[1]?.type === "text") {
    fill(first.start, first.end, "learn");
    tokens.slice(1).forEach(value);
    return finish(t, line, roles, "learn");
  }
  if (firstWord === "learn" || firstWord === "secret") {
    let index = 0;
    while (["learn", "secret", "to"].includes(word(index) ?? "")) {
      fill(tokens[index].start, tokens[index].end, "learn");
      index += 1;
    }
    // "secret my @x is 5": a setting line, its "secret" as "learn"'s.
    if (word(index) !== "my") {
      for (; index < tokens.length; index += 1) {
        const token = tokens[index];
        if (!value(token)) fill(token.start, token.end, "function");
      }
      return finish(t, line, roles, "learn");
    }
  }

  // "when", "every", "after", "before": an event, or "when" and a check.
  if (
    firstWord === "when" ||
    firstWord === "every" ||
    firstWord === "after" ||
    firstWord === "before"
  ) {
    const trace = scriptPhraseTrace(splat, tokens, ["event"]);
    if (trace && (trace.matched === tokens.length || firstWord !== "when")) {
      traced(t, tokens, trace, "event", fill, value, unitAfter);
      // "every 3 seconds and @count is 3": its check, colored as a "when"'s.
      const joined =
        firstWord === "every"
          ? tokens.findIndex(
              (token, index) =>
                index >= trace.matched &&
                token.type === "word" &&
                token.value === "and",
            )
          : -1;
      options(trace.matched, joined < 0 ? tokens.length : joined);
      if (joined >= 0) check(joined, "event");
      return finish(t, line, roles, "event");
    }
    fill(first.start, first.end, "event");
    check(1, "event");
    return finish(t, line, roles, "event");
  }

  // "{Baker} jump back": who, then the step. "{Game} give …" is the
  // line's own step, read whole below: a word's pattern starts with it.
  let from = 0;
  if (first?.type === "id" && !t.leadEntities.has(scriptIdKey(first.value))) {
    fill(first.start, first.end, "id");
    from = 1;
  }
  // "all {Ghosts} attack": "all" is the telling's.
  if (firstWord === "all" && second?.type === "id") {
    fill(first.start, first.end, "step");
    fill(second.start, second.end, "id");
    from = 2;
  }
  // "@boss attack", "all @ghosts attack": a telling through a @variable,
  // as "{Baker} attack" is told; not "@x is 3".
  const toldAt = firstWord === "all" ? 1 : 0;
  const toldBy = tokens[toldAt];
  const toldWord = word(toldAt + 1);
  if (
    from === 0 &&
    toldBy?.type === "variable" &&
    toldWord !== undefined &&
    !t.toldVariableNot.has(toldWord)
  ) {
    if (toldAt) fill(tokens[0].start, tokens[0].end, "step");
    value(toldBy);
    from = toldAt + 1;
  }
  const rest = tokens.slice(from);
  const lead = rest[0];

  // "@count is 3", "@x goes up by 1", "@seen is whether …", "@x is sum
  // with 1, 2": a @variable, what sets it, then the value.
  if (lead?.type === "variable" || lead?.type === "math") {
    value(lead);
    let index = from + 1;
    while (t.setWords.has(word(index) ?? "")) {
      fill(tokens[index].start, tokens[index].end, "set");
      index += 1;
    }
    // "@count goes up": a step of one, so "goes up" is the value.
    if (
      index === tokens.length &&
      word(from + 1) === "goes" &&
      (word(from + 2) === "up" || word(from + 2) === "down")
    )
      fill(tokens[from + 1].start, tokens[from + 2].end, "number");
    if (word(index) === "whether") {
      fill(tokens[index].start, tokens[index].end, "function");
      check(index + 1, "block");
      return finish(t, line, roles, "remember");
    }
    for (; index < tokens.length; index += 1) {
      const token = tokens[index];
      const own = value(token);
      if (own) {
        unitAfter(index, own);
        continue;
      }
      if (token.type === "word" && roles[token.start] === undefined)
        fill(
          token.start,
          token.end,
          WHO_WORDS.has(token.value)
            ? "who"
            : token.value === "s" || t.valueOptions.has(token.value)
              ? "option"
              : "function",
        );
    }
    return finish(t, line, roles, "remember");
  }

  // A step the game's own code reads, `offer "Health egg" to {Hero} for 10
  // coins`: its first word is the step.
  if (t.looseSteps.has(word(from) ?? "")) {
    fill(tokens[from].start, tokens[from].end, "step");
    options(from + 1);
    return finish(t, line, roles, "step");
  }

  // A "my" line's parts, after commas: "my look is dark, size is 50%".
  // Each part reads as a "my" line of its own; a carried line ("size is
  // 50%" under a "my" line ending in a comma) too.
  const commas = rest.flatMap((token, index) =>
    token.type === "word" && token.value === "," ? [index] : [],
  );
  if (commas.length || (lead?.type === "word" && lead.value !== "my")) {
    const clauses: [number, number][] = [];
    let start = 0;
    for (const comma of [...commas, rest.length]) {
      clauses.push([start, comma]);
      start = comma + 1;
    }
    const settings = clauses
      .filter(([begin, end]) => end > begin)
      .map(([begin, end]) => {
        const clause = rest.slice(begin, end);
        const mine =
          clause[0]?.type === "word" && clause[0].value === "my"
            ? clause
            : [
                {
                  ...clause[0]!,
                  type: "word",
                  value: "my",
                  start: -1,
                  end: -1,
                } as PhraseToken,
                ...clause,
              ];
        return {
          begin,
          end,
          mine,
          trace: clause.length
            ? scriptPhraseTrace(splat, mine, ["look"])
            : undefined,
        };
      });
    // A part whose start is on the line above ("size is small" under "my
    // shot speed is fast,"): its words before "is" are the setting.
    const asSetting = (begin: number, end: number) => {
      const at = rest
        .slice(begin, end)
        .findIndex((token) => token.type === "word" && token.value === "is");
      if (at < 1) return false;
      for (let index = begin; index < end; index += 1) {
        const token = rest[index];
        if (value(token)) continue;
        fill(
          token.start,
          token.end,
          index < begin + at
            ? "property"
            : index === begin + at
              ? "set"
              : "number",
        );
      }
      return true;
    };
    const firstIsMy = lead?.type === "word" && lead.value === "my";
    if (
      settings.every(
        (setting, index) =>
          setting.trace ||
          ((index > 0 || !firstIsMy) && asSetting(setting.begin, setting.end)),
      )
    ) {
      for (const setting of settings) {
        if (!setting.trace) continue;
        const shift =
          from +
          setting.begin -
          (setting.mine.length - (setting.end - setting.begin));
        traced(
          t,
          tokens,
          {
            ...setting.trace!,
            parts: setting.trace!.parts.map((part) => ({
              ...part,
              from: part.from + shift,
              to: part.to + shift,
            })),
          },
          "look",
          fill,
          value,
          unitAfter,
        );
        options(
          from +
            setting.begin +
            setting.trace!.matched -
            (setting.mine.length - (setting.end - setting.begin)),
          from + setting.end,
        );
      }
      // The commas between the parts are marks, not who.
      for (const comma of commas)
        fill(rest[comma].start, rest[comma].end, "plain");
      return finish(t, line, roles, "look");
    }
  }

  // A step, a keep-doing word or a setting, by the words table.
  const trace = scriptPhraseTrace(splat, rest, [
    "mode",
    "step",
    "look",
    "remember",
  ]);
  if (trace) {
    const shifted = {
      ...trace,
      parts: trace.parts.map((part) => ({
        ...part,
        from: part.from + from,
        to: part.to + from,
      })),
    };
    // "give back" ends a function, so it takes "learn to"'s teal.
    const kind = trace.word.id === "give_back" ? "learn" : trace.word.kind;
    traced(t, tokens, shifted, kind, fill, value, unitAfter);
    options(from + trace.matched);
    return finish(t, line, roles, kind);
  }

  // Not a whole line, as the help writes in passing: a command's start
  // ("say", "wait"), or a check's ("is under 3", "near").
  const leadWord = word(from);
  // "goes up by 20%", "starts at 5": what sets, on its own.
  if (leadWord !== undefined && t.setLeads.has(leadWord)) {
    let index = from;
    while (t.setWords.has(word(index) ?? "")) {
      fill(tokens[index].start, tokens[index].end, "set");
      index += 1;
    }
    options(index);
    return finish(t, line, roles, "set");
  }
  // "for 2 seconds", "slowly": an option on its own.
  // "over" alone, in the help: what a check compares by.
  if (leadWord === "over" && rest.length === 1) {
    fill(tokens[from].start, tokens[from].end, "comparison");
    return finish(t, line, roles, "plain");
  }
  if (leadWord && OPTION_WORDS.has(leadWord)) {
    options(from);
    return finish(t, line, roles, "option");
  }
  // "dark", "lobbed shot": a setting's word, a value.
  if (
    rest.length > 0 &&
    rest.every(
      (token) => token.type === "word" && t.choiceWords.has(token.value),
    )
  ) {
    for (const token of rest) fill(token.start, token.end, "number");
    return finish(t, line, roles, "number");
  }
  const commandKind = leadWord ? t.firstWords.get(leadWord) : undefined;
  if (commandKind) {
    fill(tokens[from].start, tokens[from].end, commandKind);
    options(from + 1);
    return finish(t, line, roles, commandKind);
  }
  if (
    (leadWord && (COMPARE_WORDS.has(leadWord) || t.checkWords.has(leadWord))) ||
    (lead && lead.type !== "word" && lead.type !== "id")
  ) {
    check(from, "plain");
    return finish(t, line, roles, "plain");
  }

  // A function of the kid's own: "greet with 2, "Hi"", "{Baker} wave hello".
  // After its values, "is 3" checks what it gave back.
  let given = false;
  for (let index = from; index < tokens.length; index += 1) {
    const token = tokens[index];
    const own = value(token);
    if (own) {
      unitAfter(index, own);
      given = true;
      continue;
    }
    if (token.type !== "word") continue;
    if (given && COMPARE_WORDS.has(token.value)) {
      fill(token.start, token.end, "compare");
      continue;
    }
    const after = word(index + 1);
    fill(
      token.start,
      token.end,
      token.value === "and" && after === "go"
        ? "option"
        : token.value === "go" && word(index - 1) === "and"
          ? "option"
          : WHO_WORDS.has(token.value)
            ? "who"
            : "function",
    );
  }
  return finish(t, line, roles, "plain");
}

/**
 * A line's tokens as the pattern it matched took them: its words before
 * any value are the command (in `kind`'s color), its words after are
 * options, an event's words are all the event's. On a setting line ("my
 * size is 150%") "my" is who, "size" the setting, "is" sets.
 */
function traced(
  t: RoleTables,
  tokens: readonly PhraseToken[],
  trace: NonNullable<ReturnType<typeof scriptPhraseTrace>>,
  kind: ScriptPartRole,
  fill: (start: number, end: number, role: ScriptPartRole) => void,
  value: (token: PhraseToken) => string | undefined,
  unitAfter: (index: number, role: string) => void,
) {
  const look = kind === "look";
  const setAt = look
    ? trace.parts.findIndex(
        (part) =>
          part.want.type === "word" &&
          (part.want.value === "=" ||
            part.want.value === "are" ||
            part.want.value === "goes"),
      )
    : -1;
  const startsWithMy =
    trace.parts[0]?.want.type === "word" && trace.parts[0].want.value === "my";
  // "my shot speed goes up": a setting moving a step, so "goes up" (or
  // "goes down") is its value, like "1 second".
  const stepping =
    kind === "step" &&
    startsWithMy &&
    trace.parts.some(
      (part) => part.want.type === "word" && part.want.value === "goes",
    );
  let pastValue = false;
  trace.parts.forEach((part, at) => {
    const taken = tokens.slice(part.from, part.to);
    if (part.want.type === "word") {
      const word = part.want.value;
      const role: ScriptPartRole = WHO_WORDS.has(word)
        ? "who"
        : stepping
          ? "number"
          : t.plainWords.has(word)
            ? "id"
            : look && setAt >= 0 && at >= setAt && t.setWords.has(word)
              ? "set"
              : look && setAt >= 0 && at > setAt
                ? "number"
                : t.unitWords.has(word) &&
                    trace.parts[at - 1]?.want.type === "slot"
                  ? "number"
                  : look && startsWithMy && setAt > 0 && at < setAt
                    ? "property"
                    : kind === "event" || !pastValue
                      ? kind
                      : "option";
      for (const token of taken)
        if (token.type === "word") fill(token.start, token.end, role);
        else value(token);
      return;
    }
    // A slot: its value, and a unit after it.
    const slotKind = part.want.kind;
    if (slotKind === "choice") {
      // "my {choice} goes up": the setting; "my look is dark": a value;
      // "move left": part of the command.
      const role: ScriptPartRole =
        stepping || (look && setAt >= 0 && at < setAt)
          ? "property"
          : look
            ? "number"
            : pastValue
              ? "number"
              : kind;
      for (const token of taken)
        if (token.type === "word") fill(token.start, token.end, role);
        else value(token);
      return;
    }
    pastValue = true;
    let lastRole: string | undefined;
    taken.forEach((token, index) => {
      const own = value(token);
      if (own) {
        lastRole = own;
        if (index === taken.length - 1) unitAfter(part.from + index, own);
        return;
      }
      if (token.type !== "word") return;
      // "open all {Doors}": "all" is the step's.
      if (slotKind === "id" && token.value === "all") {
        fill(token.start, token.end, kind);
        return;
      }
      // A unit, or a name written as plain words: the value's.
      fill(
        token.start,
        token.end,
        (lastRole as ScriptPartRole | undefined) ?? "number",
      );
    });
  });
}

/** "{Guard} @blocks", "my size", "{Guard}'s row", "@x": each part's role. */
function variableParts(
  t: RoleTables,
  line: string,
  token: Extract<PhraseToken, { type: "variable" }>,
  fill: (start: number, end: number, role: ScriptPartRole) => void,
) {
  const text = line.slice(token.start, token.end);
  if (readPathVariable(token.value)) {
    words(t, text, token.start, fill, "variable");
    return;
  }
  if (readTheirVariable(token.value)) {
    const at = text.indexOf("@");
    fill(token.start, token.start + Math.max(0, at), "id");
    fill(token.start + Math.max(0, at), token.end, "variable");
    return;
  }
  if (readPropertyVariable(token.value)) {
    words(t, text, token.start, fill, "property");
    return;
  }
  const fromMessage = readMessageVariable(token.value);
  if (fromMessage !== undefined) {
    messageParts(text, token.start, fromMessage, fill);
    return;
  }
  fill(token.start, token.end, "variable");
}

/**
 * "message @count", "message 2nd value", "sender name", "message
 * power-up": "message" stands for the message, like "my"; then its @value,
 * its numbered value (a value, like "5 blocks"), or what it knows or
 * brings (like "my row").
 */
function messageParts(
  text: string,
  offset: number,
  name: string,
  fill: (start: number, end: number, role: ScriptPartRole) => void,
) {
  const lead = /^(message|sender)\s+/i.exec(text);
  const after = lead?.[0].length ?? 0;
  fill(offset, offset + (lead?.[1].length ?? 0), "who");
  fill(
    offset + after,
    offset + text.length,
    name.startsWith("#")
      ? "number"
      : messageOwnOf(name) !== undefined
        ? "property"
        : "variable",
  );
}

/** Math, "@a + my size * 2": each value's role, its signs plain. */
function mathParts(
  splat: SplatScript,
  t: RoleTables,
  line: string,
  start: number,
  end: number,
  fill: (start: number, end: number, role: ScriptPartRole) => void,
) {
  const text = line.slice(start, end);
  words(t, text, start, fill, "function");
  for (const match of text.matchAll(t.messageWritten))
    messageParts(
      match[0],
      start + match.index,
      messageWrittenRead(splat, match),
      fill,
    );
}

/**
 * Letters of some text, by what they look like: "{…}" an ID, "@x" a
 * variable, numbers numbers, "my" who, a setting's name a property, and
 * other words `words` (a function in math, a property in a place value).
 */
function words(
  t: RoleTables,
  text: string,
  offset: number,
  fill: (start: number, end: number, role: ScriptPartRole) => void,
  other: ScriptPartRole,
) {
  // (After a path's piece in quotes or brackets, its names go on: `".open`.)
  const pattern =
    /(\{[^{}]*\}(?:'s)?)|((?:(?:shared\s+)?@[a-z0-9_]+|(?<=[")])\.@?[a-z0-9_]+)(?:\.@?[a-z0-9_]+)*)|("(?:\\.|[^"\\])*")|(-?\d+(?:\.\d+)?%?)|([a-z][a-z'-]*)/gi;
  for (const match of text.matchAll(pattern)) {
    const start = offset + match.index;
    const end = start + match[0].length;
    const lower = match[0].toLowerCase();
    fill(
      start,
      end,
      match[1]
        ? "id"
        : match[2]
          ? "variable"
          : match[3]
            ? "text"
            : match[4]
              ? "number"
              : WHO_WORDS.has(lower)
                ? "who"
                : t.propertyWords.has(lower)
                  ? "property"
                  : t.unitWords.has(lower)
                    ? "number"
                    : other,
    );
  }
}

/**
 * The roles, with what's left: letters of a word nothing named take the
 * role of the next word ("the" in "the number of"), or the line's `base`;
 * spaces and marks are plain.
 */
function finish(
  t: RoleTables,
  line: string,
  roles: (ScriptPartRole | undefined)[],
  base: ScriptPartRole,
): ScriptPartRole[] {
  // "slowly", "very quickly": how a change goes, wherever it is; "and go"
  // at the end of a telling: how it's told.
  for (const match of line.matchAll(
    /\b(?:very\s+)?(?:slowly|quickly)\b|\band\s+go\b(?=\s*(?:#|$))/gi,
  )) {
    const at = match.index;
    if (roles[at] === "text" || roles[at] === "comment") continue;
    for (let fill = at; fill < at + match[0].length; fill += 1)
      roles[fill] = /\s/.test(line[fill]) ? undefined : "adverb";
  }
  const out: ScriptPartRole[] = Array.from({ length: line.length });
  let next: ScriptPartRole | undefined;
  // Whether the next word starts with a letter: "a second", not "a 1 in 3".
  let nextIsWord = false;
  for (let at = line.length - 1; at >= 0; at -= 1) {
    const role = roles[at];
    if (role !== undefined) {
      out[at] = role;
      if (/\S/.test(line[at])) {
        next = role;
        nextIsWord = /[a-z]/i.test(line[at]);
      }
      continue;
    }
    if (!/[a-z]/i.test(line[at])) {
      out[at] = "plain";
      continue;
    }
    // A word the reader left out: "the", "a", "any", "all".
    let wordStart = at;
    while (
      wordStart > 0 &&
      /[a-z]/i.test(line[wordStart - 1]) &&
      roles[wordStart - 1] === undefined
    )
      wordStart -= 1;
    const word = line.slice(wordStart, at + 1).toLowerCase();
    // "the number of" is the function's; "the {Baker}", "a 1 in 3" the line's.
    const left: ScriptPartRole =
      word === "the" && next === "id"
        ? "id"
        : (word === "a" || word === "per") && next === "number" && nextIsWord
          ? "number"
          : word !== "any" &&
              word !== "all" &&
              (next === "function" ||
                next === "property" ||
                next === "compare" ||
                next === "option")
            ? next
            : base;
    for (let fillAt = wordStart; fillAt <= at; fillAt += 1) out[fillAt] = left;
    next = left;
    at = wordStart;
  }
  return quotedParts(line, checkWords(t, line, out));
}

/**
 * What can be filled in inside quotes: `{Guard}'s` and a @variable, with the
 * names after its dots, or the names that go on after a path's piece in
 * quotes or brackets. A "\" keeps the letter after it, so `\@name` is none.
 */
const IN_QUOTES =
  /\\.|[()]|(?:(\{[^{}]+\}(?:'s)?)[ \t]*)?((?:\bshared[ \t]+)?@[a-z0-9_]+)((?:\.@?[a-z0-9_]+)*)|(?<=[")])((?:\.@?[a-z0-9_]+)+)/gi;

/**
 * The @variables in words in quotes, in the color they have outside them.
 * Only code, "(@baker.hello)", reads the names after a dot: in "I met
 * @baker." the dot is a full stop.
 */
function quotedParts(line: string, out: ScriptPartRole[]): ScriptPartRole[] {
  for (let from = 0; from < line.length; from += 1) {
    if (out[from] !== "text") continue;
    let to = from;
    while (out[to] === "text") to += 1;
    const text = line.slice(from, to);
    const fill = (start: number, length: number, role: ScriptPartRole) =>
      out.fill(role, from + start, from + start + length);
    /** How many brackets are open, from the one that starts code. */
    let code = 0;
    for (const match of text.matchAll(IN_QUOTES)) {
      const at = match.index;
      const [whole, whose, name, path = "", more] = match;
      if (whole === "(") {
        if (code || /[@{]/.test(text[at + 1] ?? "")) code += 1;
      } else if (whole === ")") code = Math.max(0, code - 1);
      else if (name) {
        if (whose) fill(at, whose.length, "id");
        const end = at + whole.length - path.length;
        fill(
          end - name.length,
          name.length + (code ? path.length : 0),
          "variable",
        );
      } else if (more && code) fill(at, more.length, "variable");
    }
    from = to;
  }
  return out;
}

/** "is" and then what it compares by: a check. */
const CHECK_ALONE =
  /\b(?:is|are)\s+(?:not|under|over|below|above|at\s+(?:least|most)|more|less|fewer|greater)\b/i;
/** Lines whose first word reads a check anyway. */
const NOT_ALONE =
  /^\s*(?:if|else|when|every|after|before|while|until|repeat|stop|log|debug)\b/i;

/** Words the check's "is" is made of; the other compare words compare. */
const IS_WORDS = new Set(["is", "are", "equals"]);

/**
 * A check's words split three ways: its "is" (slanted), what it compares
 * by ("under", "at least", "<": a color of their own), and "and" / "or"
 * between checks. And "to" between two numbers, "from 1 to 100", is the
 * numbers'.
 */
function checkWords(
  t: RoleTables,
  line: string,
  out: ScriptPartRole[],
): ScriptPartRole[] {
  // After a check's "is": a setting's or a message's words, "is dark", "is
  // a speed boost", are values, like words in quotes.
  let afterIs = false;
  for (const match of line.matchAll(/[a-z]+|==|!=|<=|>=|[<>]/gi)) {
    const at = match.index;
    const end = at + match[0].length;
    const word = match[0].toLowerCase();
    const role = out[at];
    let now: ScriptPartRole | undefined;
    if (role === "compare") {
      now = IS_WORDS.has(word)
        ? "compare"
        : word === "and" || word === "or"
          ? "join"
          : "comparison";
      afterIs = now === "compare" || /^(?:==|!=|<=|>=|<|>)$/.test(word);
    } else if (
      afterIs &&
      (role === "block" || role === "loop") &&
      t.choiceWords.has(word)
    )
      now = "number";
    else if (word === "to") {
      let before = at - 1;
      while (before >= 0 && /\s/.test(line[before])) before -= 1;
      let after = end;
      while (after < line.length && /\s/.test(line[after])) after += 1;
      if (out[before] === "number" && out[after] === "number") now = "number";
    }
    if (now) for (let fill = at; fill < end; fill += 1) out[fill] = now;
  }
  return out;
}

/** A run of a line's letters that have one role. */
export type ScriptRoleRun = { text: string; role: ScriptPartRole };

/** A line in runs of one role each (scriptLineRoles). */
export function scriptRoleRuns(
  splat: SplatScript,
  line: string,
): ScriptRoleRun[] {
  const roles = scriptLineRoles(splat, line);
  const parts: ScriptRoleRun[] = [];
  roles.forEach((role, at) => {
    const last = parts.at(-1);
    if (last && last.role === role) last.text += line[at];
    else parts.push({ text: line[at], role });
  });
  return parts;
}
