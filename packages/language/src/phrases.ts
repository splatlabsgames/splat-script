/**
 * Matches one line of a script against the vocabulary's words: "run away
 * 3 blocks" → run_away { blocks: 3 }. The parser decides a script's shape;
 * this reads the phrases inside it, and when a line says nothing it knows,
 * works out what the kid most likely meant.
 */
import {
  SCRIPT_ME_ID,
  scriptIdKey,
  scriptThingShown,
  scriptVariableId,
} from "./ids";
import type { ScriptCondition } from "./conditions";
import type { ScriptFileRead } from "./files";
import type { SplatScript } from "./language";
import {
  readPropertyVariable,
  readTheirVariable,
  SCRIPT_RESULT_MARK,
  scriptPropertyShown,
  scriptVariableShown,
} from "./lexer";
import {
  isScriptMath,
  scriptMathShown,
  type ScriptMath,
  type ScriptMathSide,
} from "./math";
import type { ScriptProblem, ScriptProblemData } from "./problems";
import {
  isTimingKeyword,
  readTimingFunction,
  SCRIPT_TIMING_KEYWORDS,
  type ScriptTiming,
} from "./timing";
import type { ScriptToken } from "./tokens";
import {
  NOTHING,
  isScriptList,
  isScriptPointer,
  isScriptRecord,
  scriptValueWritten,
  type ScriptLiteral,
  type ScriptValue,
} from "./values";
import { windowWordProblem } from "./window";
import {
  SCRIPT_ANSWER_MAX_LETTERS,
  SCRIPT_GLIDES,
  SCRIPT_GLIDE_LIMITS,
  SCRIPT_MODE_FOR_LIMITS,
  SCRIPT_VALUE_MAX_LETTERS,
  scriptArgLimits,
  scriptListedWords,
  scriptOwnerKey,
  scriptOwnerTraits,
  scriptReadWords,
  scriptWordFits,
  scriptWordReads,
  scriptWordWrongTrait,
  type ArgKindDef,
  type OwnerTraitDef,
  type ScriptArgLimits,
  type ScriptOwner,
  type ScriptWordKind,
  type WordDef,
} from "./words";

export type { ScriptProblem } from "./problems";

/** What a phrase's slots were filled with, for the slots every vocabulary has. */
export type ScriptCoreArgs = {
  seconds?: number;
  /**
   * The top of a range of seconds ("every 2 to 4 seconds"): a time
   * between `seconds` and this is picked each time it's used.
   */
  secondsTo?: number;
  percent?: number;
  text?: string;
  /** One of the word's choices ("dark" in "my look is dark"). */
  choice?: string;
  /** A mode's "for N seconds": how long it keeps doing it. */
  forSeconds?: number;
  /** The top of a mode's "for 2 to 4 seconds". */
  forSecondsTo?: number;
  /**
   * A glide's or a move's "over N seconds" or "slowly": how long it takes.
   * A move without one takes as long as its game says.
   */
  overSeconds?: number;
  /** The top of a glide's or a move's "over 2 to 4 seconds". */
  overSecondsTo?: number;
  /** A glide's or a move's "with ease-in": how it speeds up and slows down. */
  timing?: ScriptTiming;
  /** A `@variable`'s name, without the "@". */
  variable?: string;
  /** "local" in front: the @variable is its function's alone. */
  local?: true;
  /**
   * `@spy = spy on when I start`: the rule the spy is on (scriptRuleKey).
   * `text` is the rule's first line as the spy's line has it.
   */
  spies?: string;
  /** `@spy = spy on bake`: the function the spy is on, by its name. */
  learned?: string;
  /** A thing's or place's ID, as written in its braces. */
  id?: string;
  /**
   * "open all {Doors}", "hide all @bridges": the step is done to each
   * thing the ID or @variable names.
   */
  all?: true;
  /** "when" and a check: what to watch for. */
  condition?: ScriptCondition;
  /** A number, words, or another variable to read. */
  value?: ScriptValueArg;
  /** The top of a `{range}` ("from 1 to 100"); its bottom is `value`. */
  valueTo?: ScriptValueArg;
  /**
   * Number slots written as a @variable ("within @range blocks"): the
   * variable each reads, and what to times it by (60 for minutes). The
   * number in the slot stands in until the line runs and reads it.
   */
  refs?: Partial<Record<string, ScriptNumberRef>>;
  /** A question's answers to pick from, as their buttons say them. */
  answers?: string[];
  /**
   * What each answer stores, when one is a bare yes or no (which stores
   * the yes or no value, not the words). Absent: each stores its words.
   */
  answerValues?: ScriptLiteral[];
  /**
   * `with @answers`: the @variable whose list gives the answers, read
   * when the line runs. With `answers` too, a list was written among
   * other answers, which is a red note.
   */
  answersFrom?: string;
  /**
   * `@x is a list of words`: what an empty list is to hold. Absent for
   * `a list`, whose kind comes from what's added.
   */
  listOf?: string;
  /** `a list of apples`: a kind of list there isn't, for its red note. */
  listOfUnknown?: string;
  /** `my @x = the json of "x.json"` as a setting: the file it is read from. */
  file?: ScriptFileRead;
  /** `empty record of words`: a record has no kind, for its red note. */
  recordOf?: string;
  /** A plain number, like lives. */
  count?: number;
};

/**
 * What a phrase's slots were filled with: the language's own, and the
 * game's by the names its vocabulary gives them (`blocks` for `{blocks}`).
 */
export type ScriptArgs = ScriptCoreArgs & { [slot: string]: unknown };

/**
 * The kinds an empty list can be written to hold, `a list of words`, by
 * the names red notes give lists: words, numbers and things, then the
 * vocabulary's kinds of thing.
 */
export function scriptListOfNames(
  splat: SplatScript,
): ReadonlyMap<string, string> {
  return tablesOf(splat).listOf;
}

/**
 * `empty record`, with an "an" or without, from `at` to the end: how many
 * tokens it is, and the word after "of", which it can't have.
 */
export function readEmptyRecord(
  tokens: readonly PhraseToken[],
  at: number,
): { length: number; of?: string } | undefined {
  const words = tokens
    .slice(at)
    .map((token) => (token.type === "word" ? token.value : ""));
  const lead = words[0] === "a" || words[0] === "an" ? 1 : 0;
  if (words[lead] !== "empty" || words[lead + 1] !== "record") return undefined;
  const rest = words.slice(lead + 2);
  if (rest.length === 0) return { length: words.length };
  return rest.length === 2 && rest[0] === "of"
    ? { length: words.length, of: rest[1]! }
    : undefined;
}

/**
 * `a list`, `a list of words`, `an empty list` (and `… of words`) from
 * `at`: how many tokens it is, and the word after "of". The "a" or "an"
 * may be gone already, as lines are read without them. Undefined when
 * the tokens there aren't one, or more follow it.
 */
export function readEmptyList(
  tokens: readonly PhraseToken[],
  at: number,
): { length: number; of?: string } | undefined {
  const word = (index: number) => {
    const token = tokens[at + index];
    return token?.type === "word" ? token.value : undefined;
  };
  let length = word(0) === "a" || word(0) === "an" ? 1 : 0;
  if (word(length) === "empty") length += 1;
  if (word(length) !== "list") return undefined;
  length += 1;
  if (word(length) === "of") {
    const of = word(length + 1);
    if (of === undefined || tokens.length > at + length + 2) return undefined;
    return { length: length + 2, of };
  }
  return tokens.length > at + length ? undefined : { length };
}

export type ScriptNumberRef = (
  | { variable: string; math?: undefined }
  | { math: ScriptMath; variable?: undefined }
) & { times?: number };

/**
 * What a `{value}` holds: a number, words, yes or no, nothing, or a
 * variable to read then.
 */
export type ScriptPlainValue = ScriptLiteral | { variable: string };

/** The words that are values: yes, no and nothing. */
export const SCRIPT_VALUE_WORDS: ReadonlyMap<string, ScriptLiteral> = new Map<
  string,
  ScriptLiteral
>([
  ["yes", true],
  ["no", false],
  ["nothing", NOTHING],
]);

/**
 * A value a step can take: one as it is (written, or handed over at run
 * time, like a pointer a told function was given), a @variable, math
 * ("@a + 1"; see math.ts), or what a function gave back.
 */
export type ScriptValueArg<Kind extends string = string> =
  | ScriptValue<Kind>
  | { variable: string }
  | ScriptMath
  | { result: number }
  /** `{Baker}` as a value: a pointer to it, or a family's list. */
  | { id: string };

/** A value as it is: nothing to read or work out first. */
export function isScriptValueAsIs<Kind extends string>(
  value: ScriptValueArg<Kind>,
): value is ScriptValue<Kind> {
  return (
    value === null ||
    typeof value !== "object" ||
    isScriptList(value as ScriptValue) ||
    isScriptPointer(value as ScriptValue) ||
    isScriptRecord(value as ScriptValue)
  );
}

/** One use of a word: what it is, what was filled in, and its line (from 1). */
export type ScriptCall = { word: string; args: ScriptArgs; line: number };

/** The tokens of one line, without its newline. */
export type PhraseToken = Exclude<
  ScriptToken,
  { type: "newline" | "end-of-script" | "broken" }
>;

/** What the line says, as written, and where, for messages. */
export type LineText = {
  text: string;
  start: number;
  end: number;
  /**
   * Words read in front of the text that aren't written on it (a "my"
   * line's lead borrowed by a later clause; see parse.ts), so the same
   * text read with another lead is read again.
   */
  lead?: string;
};

export type PatternToken =
  | {
      type: "word";
      value: string;
      /**
       * The word stands for an entity of the vocabulary's (`{Hero}` in a
       * pattern): the key of the ID that reads as it.
       */
      entity?: string;
    }
  | { type: "slot"; kind: string };

/**
 * One part of a pattern a line matched, and the tokens it took (`from` to
 * `to`, end exclusive): a word ("chase"), "{Hero}" (the word "hero"), or a
 * slot ("{blocks}").
 */
export type ScriptPatternPart = {
  want: PatternToken;
  from: number;
  to: number;
};

/**
 * The vocabulary's word a line's phrase tokens read as, and which tokens
 * each part of its pattern took, for coloring a line by its parts. A line
 * with endings the pattern doesn't have ("for 2 seconds", "slowly") reads
 * by its longest start that matches: `matched` is how many tokens that is.
 * Undefined when no start of it matches.
 */
export function scriptPhraseTrace(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
  kinds?: readonly ScriptWordKind[],
): { word: WordDef; parts: ScriptPatternPart[]; matched: number } | undefined {
  const t = tablesOf(splat);
  for (let length = tokens.length; length > 0; length -= 1) {
    const start = tokens.slice(0, length);
    for (const pattern of t.patterns) {
      if (kinds && !kinds.includes(pattern.word.kind)) continue;
      const parts: ScriptPatternPart[] = [];
      if (matchPatternOnce(splat, t, pattern, start, parts))
        return { word: pattern.word, parts, matched: length };
    }
  }
  // "move toward the {Hero} @far blocks": "the {Hero} @far" is the hero and then
  // a @variable (see matchPattern), each with its own letters.
  const at = splitAt(t, tokens);
  if (at < 0) return undefined;
  const token = tokens[at] as Extract<PhraseToken, { type: "variable" }>;
  const theirs = readTheirVariable(token.value)!;
  const name = `@${theirs.name}`;
  const split: PhraseToken[] = [
    ...tokens.slice(0, at),
    {
      ...token,
      type: "id",
      value: theirs.id,
      end: token.start + theirs.id.length + 2,
    } as PhraseToken,
    { ...token, value: theirs.name, start: token.end - name.length },
    ...tokens.slice(at + 1),
  ];
  const found = scriptPhraseTrace(splat, split, kinds);
  if (!found) return undefined;
  // In the line's own tokens: the parts after the hero shift back one.
  return {
    ...found,
    parts: found.parts.map((part) => ({
      ...part,
      from: part.from > at ? part.from - 1 : part.from,
      to: part.to > at ? part.to - 1 : part.to,
    })),
    matched: found.matched - 1,
  };
}

/**
 * Where a line has an entity's own @variable that can also read as the
 * entity and then a @variable (EntityDef.splitsVariable), or -1.
 */
function splitAt(t: PhraseTables, tokens: readonly PhraseToken[]): number {
  return tokens.findIndex((token) => {
    const theirs =
      token.type === "variable" ? readTheirVariable(token.value) : undefined;
    return (
      theirs !== undefined &&
      t.entities.get(scriptIdKey(theirs.id))?.splits === true
    );
  });
}

type CompiledPattern = {
  word: WordDef;
  /** The way of writing it, as in the vocabulary. */
  source: string;
  tokens: PatternToken[];
  /** Its words with the slots left out, "patrol" for "patrol {blocks}". */
  shape: string;
};

/** Minutes, where seconds go: "start a countdown of 2 minutes". */
const MINUTE_WORDS = ["minute", "minutes", "min", "mins"];

/** The words that can follow a number in one of the language's own slots. */
const CORE_UNIT_WORDS: Readonly<Record<string, readonly string[]>> = {
  seconds: ["second", "seconds", "sec", "secs", "s", ...MINUTE_WORDS],
  percent: ["percent", "%"],
  count: [],
};

/** The language's own slots that aren't a number. */
const CORE_OTHER_KINDS = [
  "text",
  "choice",
  "variable",
  "value",
  "answers",
  "id",
  "range",
] as const;

/** What a line that leaves one of the language's own slots out needs. */
const CORE_NEEDS: Readonly<Record<string, string>> = {
  seconds: "needs.seconds",
  percent: "needs.percent",
  text: "needs.text",
  choice: "needs.choice",
  variable: "needs.variable",
  value: "needs.value",
  answers: "needs.answers",
  count: "needs.count",
  id: "needs.id",
  range: "needs.range",
};

/** The words a glide ends with ("slowly"), and "over" for "over N seconds". */
const GLIDE_WORDS = new Set([
  ...SCRIPT_GLIDES.flatMap((glide) => glide.words.split(" ")),
  "over",
]);

/** A part of a second or a minute, said in words: "half a second". */
const TIME_PARTS: Readonly<Record<string, number>> = {
  half: 0.5,
  quarter: 0.25,
};

/** Words left out before matching, so "chase hero" works too. */
export const SKIPPED_WORDS = new Set(["the", "a", "an"]);

/** Words that begin a rule. */
export const EVENT_STARTS = new Set(["when", "every", "after", "before"]);

/** An entity of the vocabulary's, as patterns and lines name it. */
type EntitySlot = {
  /** The key of its ID. */
  key: string;
  /** The plain word that still reads as it, for the fix to its ID. */
  plain?: string;
  /** Its own @variable can read as it and then a @variable. */
  splits: boolean;
};

type CatalogEntry = { id: string; label: string };

/** A line already read: its call, and its problems without their line. */
type ReadLine = {
  call: ScriptCall | null;
  problems: Omit<ScriptProblem, "line">[];
};

/** Everything the matcher works out from a vocabulary, once. */
type PhraseTables = {
  patterns: readonly CompiledPattern[];
  /** Every word a script can use, for spotting the ones it can't. */
  known: ReadonlySet<string>;
  /** The vocabulary's own kinds of slot. */
  kinds: ReadonlyMap<string, ArgKindDef>;
  /** The words that can follow a number, by what the number counts. */
  units: ReadonlyMap<string, readonly string[]>;
  allUnits: ReadonlySet<string>;
  /** The kinds a number fills, in the order their limits are checked. */
  numberKinds: readonly string[];
  /** Kinds of number that only come whole: 3 coins, 3 lives, 3 times. */
  wholeKinds: ReadonlySet<string>;
  /** Unit words that make "for 10 coins" a price, not how long. */
  priceUnits: ReadonlySet<string>;
  /** Entities by the key of each ID that reads as one. */
  entities: ReadonlyMap<string, EntitySlot>;
  /** Each catalog's entries, by name in small letters. */
  catalogs: ReadonlyMap<string, ReadonlyMap<string, CatalogEntry>>;
  slotInPattern: RegExp;
  /** A slot fillPattern writes back in, by kind. */
  slotToFill: RegExp;
  listOf: ReadonlyMap<string, string>;
  hooks: PhraseHooks;
  /**
   * How a line starts when its word can end "and go": the words each of
   * those words' patterns starts with, up to its first slot.
   */
  andGoLeads: readonly (readonly string[])[];
  /** The words of each owner, for fixing a one-letter typo. */
  ownerWords: Map<string, Set<string>>;
  /** Lines already read (see readScriptPhrase). */
  readLines: Map<string, ReadLine>;
};

function tablesOf(splat: SplatScript): PhraseTables {
  return splat.kept("phrases", () => {
    const { vocabulary } = splat;
    const kinds = new Map(Object.entries(vocabulary.argKinds ?? {}));
    const numbers = [...kinds].flatMap(([kind, def]) =>
      def.type === "number" ? [[kind, def] as const] : [],
    );
    const units = new Map<string, readonly string[]>([
      ...numbers.map(([kind, def]) => [kind, def.units ?? []] as const),
      ...Object.entries(CORE_UNIT_WORDS),
    ]);
    const allUnits = new Set([...units.values()].flat());
    const entities = new Map<string, EntitySlot>();
    for (const entity of vocabulary.entities ?? []) {
      const slot: EntitySlot = {
        key: scriptIdKey(entity.id),
        ...(entity.plainWord === undefined ? {} : { plain: entity.plainWord }),
        splits: entity.splitsVariable === true,
      };
      for (const id of [entity.id, ...(entity.also ?? [])])
        entities.set(scriptIdKey(id), slot);
    }
    const slotKinds = [
      ...kinds.keys(),
      ...Object.keys(CORE_UNIT_WORDS),
      ...CORE_OTHER_KINDS,
    ];
    const patterns = scriptReadWords(splat).flatMap((word) =>
      word.patterns.map((pattern) =>
        compilePattern(new Set(slotKinds), entities, word, pattern),
      ),
    );
    const catalogs = new Map<string, ReadonlyMap<string, CatalogEntry>>();
    for (const [kind, def] of kinds) {
      if (def.type !== "catalog") continue;
      const byName = new Map<string, CatalogEntry>();
      for (const entry of def.entries) {
        const name = entry.label.toLowerCase();
        if (!byName.has(name)) byName.set(name, entry);
      }
      catalogs.set(kind, byName);
    }
    const known = new Set([
      ...patterns.flatMap((pattern) =>
        pattern.tokens.flatMap((token) =>
          token.type === "word" ? [token.value] : [],
        ),
      ),
      ...allUnits,
      ...SKIPPED_WORDS,
      ...scriptListedWords(splat).flatMap((word) =>
        (word.choices ?? []).flatMap((choice) => choice.split(" ")),
      ),
      ...GLIDE_WORDS,
      ...Object.keys(SCRIPT_TIMING_KEYWORDS),
      "with",
      "for",
      // A range of seconds: "2 to 4 seconds".
      "to",
      "repeat",
      "times",
      "time",
      "end",
      // A thing a line has named already, in a later check on that line.
      "they",
      "are",
      "have",
    ]);
    // A slot, and the space before it: "{blocks}", not an entity's ID,
    // which is a word a pattern says.
    const ids = (vocabulary.entities ?? [])
      .map((entity) => entity.id)
      .filter((id) => /^\w+$/.test(id));
    const andGoLeads = scriptReadWords(splat).flatMap((word) =>
      word.andGo
        ? word.patterns.flatMap((pattern) => {
            const parts = pattern.toLowerCase().split(" ");
            const slot = parts.findIndex((part) => part.startsWith("{"));
            const lead = slot < 0 ? parts : parts.slice(0, slot);
            return lead.length ? [lead] : [];
          })
        : [],
    );
    return {
      patterns,
      andGoLeads,
      known,
      kinds,
      units,
      allUnits,
      numberKinds: [
        ...numbers.map(([kind]) => kind),
        ...Object.keys(CORE_UNIT_WORDS),
      ],
      wholeKinds: new Set([
        ...numbers.flatMap(([kind, def]) => (def.whole ? [kind] : [])),
        "count",
        "times",
      ]),
      priceUnits: new Set(
        numbers.flatMap(([, def]) => (def.price ? (def.unit ?? []) : [])),
      ),
      entities,
      catalogs,
      slotInPattern: new RegExp(
        `\\s*\\{${ids.length ? `(?!(?:${ids.join("|")})\\})` : ""}\\w+\\}`,
        "g",
      ),
      slotToFill: new RegExp(
        `\\{(${slotKinds.filter((kind) => kind !== "range").join("|")})\\}`,
        "g",
      ),
      listOf: new Map([
        ["words", "words"],
        ["numbers", "number"],
        ["things", "thing"],
        ["records", "record"],
        ...(vocabulary.thingKinds ?? []).flatMap((kind) =>
          kind.listed ? [[kind.name[1], kind.id] as const] : [],
        ),
      ]),
      hooks: vocabulary.hooks?.phrases ?? {},
      ownerWords: new Map(),
      readLines: new Map(),
    };
  });
}

/**
 * A slot in a pattern, and the space before it: "{blocks}", not an
 * entity's ID ("{Hero}"), which is a word a pattern says. For taking the
 * slots out of a pattern, to name its word: "patrol" for "patrol {blocks}".
 */
export function scriptSlotInPattern(splat: SplatScript): RegExp {
  return tablesOf(splat).slotInPattern;
}

/** The entry of a catalog called `name` (capitals don't matter), or undefined. */
export function scriptCatalogEntry(
  splat: SplatScript,
  kind: string,
  name: string,
): CatalogEntry | undefined {
  return tablesOf(splat)
    .catalogs.get(kind)
    ?.get(name.trim().toLowerCase().replace(/\s+/g, " "));
}

function compilePattern(
  slotKinds: ReadonlySet<string>,
  entities: ReadonlyMap<string, EntitySlot>,
  word: WordDef,
  pattern: string,
): CompiledPattern {
  const tokens: PatternToken[] = [];
  const parts = pattern.replaceAll(",", " , ").trim().split(/\s+/);
  for (const [index, part] of parts.entries()) {
    // "any {Heroes}": the lexer drops an "any" before an ID, as the name
    // says it already.
    if (part.toLowerCase() === "any" && parts[index + 1]?.startsWith("{"))
      continue;
    const braces = /^\{(\w+)\}$/.exec(part);
    if (braces && slotKinds.has(braces[1])) {
      tokens.push({ type: "slot", kind: braces[1] });
      continue;
    }
    // "{id}'s", as in "put … in {id}'s bag": the lexer reads "the {Baker}'s"
    // as the ID and "s".
    if (part === "{id}'s") {
      tokens.push({ type: "slot", kind: "id" }, { type: "word", value: "s" });
      continue;
    }
    // An entity in a pattern ("chase the {Hero}", "when any {Heroes}
    // enters", "{Game} give …"): its ID, matched by wordMatches. With a
    // plain word of its own ("hero"), that word reads too, for the fix to
    // the ID; without one, only the ID does ("{Game}" is never the word
    // "game", which "when the game starts" says).
    const entity = braces ? entities.get(scriptIdKey(braces[1])) : undefined;
    if (entity) {
      tokens.push({
        type: "word",
        value: entity.plain ?? `{${entity.key}}`,
        entity: entity.key,
      });
      continue;
    }
    // "with @letters is {count}": a value given by its name, as a
    // function's can be. The lexer reads "@letters" as a @variable, so the
    // word is matched against one.
    const lower = part.toLowerCase();
    if (lower.startsWith("@")) {
      tokens.push({ type: "word", value: lower });
      continue;
    }
    if (!SKIPPED_WORDS.has(lower)) tokens.push({ type: "word", value: lower });
  }
  return {
    word,
    source: pattern,
    tokens,
    shape: tokens
      .flatMap((token) => (token.type === "word" ? [token.value] : []))
      .join(" "),
  };
}

type Span = { start: number; end: number };
type ArgSpans = Partial<Record<string, Span>>;

/** Something read a little differently from how it was written: a note for the kid. */
type Note = {
  span: Span;
  code: string;
  data: ScriptProblemData;
  suggestion?: string;
};

/** Where a hook's problem is, and which of the vocabulary's messages says it. */
export type PhraseHookProblem = {
  /** The message's code, one of the vocabulary's own. */
  code: string;
  data?: ScriptProblemData;
  /** Where to underline. Absent: the whole line. */
  span?: { start: number; end: number };
  /** What the line could say instead, for a one-click fix. */
  suggestion?: string;
};

/** A line as a hook sees it. */
export type PhraseHookLine = {
  splat: SplatScript;
  /** The line's tokens, with "the", "a" and "an" left out. */
  tokens: readonly PhraseToken[];
  line: LineText;
  /** The kinds of word wanted where the line stands. */
  kinds: readonly ScriptWordKind[];
  owner: ScriptOwner;
  /** What the `before` hook handed on, if anything. */
  carry?: unknown;
};

/** A line that read as a word, as a hook sees it. */
export type PhraseHookMatch = PhraseHookLine & {
  word: WordDef;
  /** The way of writing the word that the line matched. */
  pattern: string;
  /** What its slots were filled with. A hook can add to these. */
  args: ScriptArgs;
  /** Where each slot was written. */
  spans: Readonly<Partial<Record<string, { start: number; end: number }>>>;
  /** The line's "over N seconds" or "slowly", if it has one. */
  over?: { start: number; end: number };
  /** The line's "with …" timing, if it has one. */
  timing?: { start: number; end: number };
};

/**
 * Where a game's own code joins in as a line is read: rules too particular
 * to its words to be data. A hook can stop a line with a problem; the two
 * that can change what a line reads as say so.
 */
export type PhraseHooks = {
  /**
   * Before a line is read. It can stop the line with a problem, give the
   * tokens to read instead, and hand something on to the later hooks.
   */
  before?(
    line: PhraseHookLine,
  ):
    | { problem: PhraseHookProblem }
    | { tokens?: readonly PhraseToken[]; carry?: unknown }
    | undefined;
  /**
   * A line read as a word its owner can say, before its endings ("for",
   * "over", "with") are looked at. It can stop the line with a problem, or
   * say the line is another word (`word`, by id).
   */
  matched?(
    match: PhraseHookMatch,
  ): PhraseHookProblem | { word: string } | undefined;
  /** The same line, once its endings are read into its args. */
  ended?(match: PhraseHookMatch): PhraseHookProblem | undefined;
  /**
   * A line that read as no word, at each point the reader looks for what
   * was meant: "first" before anything else, "remember" on a line that
   * starts with a @variable, "look" before a setting's value is checked,
   * and "last" before giving up.
   */
  unmatched?(
    stage: "first" | "remember" | "look" | "last",
    line: PhraseHookLine,
  ): PhraseHookProblem | undefined;
  /**
   * A line that says a word taking words in quotes, without the quotes
   * ("my weather is raining"). It can let the words stand (`accept`), or
   * give its own problem; otherwise the reader asks for the quotes.
   */
  unquoted?(
    found: {
      word: WordDef;
      /** The words written, with a capital. */
      text: string;
      /** Where they start. */
      start: number;
      /** Just a @variable, which is read as its value. */
      lone: boolean;
      /** The line's "over N seconds" or "slowly", if it has one. */
      over?: { start: number; end: number };
    },
    line: PhraseHookLine,
  ): PhraseHookProblem | { accept: true } | undefined;
};

/**
 * The args, and where each was written, if the tokens say exactly this
 * pattern; with any notes about what was read loosely (a catalog name
 * that was nearly right).
 */
function matchPattern(
  splat: SplatScript,
  t: PhraseTables,
  pattern: CompiledPattern,
  tokens: readonly PhraseToken[],
): { args: ScriptArgs; spans: ArgSpans; notes: Note[] } | null {
  const matched = matchPatternOnce(splat, t, pattern, tokens);
  if (matched) return matched;
  // "move toward the {Hero} @far blocks": the lexer read "the {Hero} @far" as the
  // hero's own @far, as it reads "the {Guard} @blocks". Read the other way,
  // the hero and then a @variable.
  const at = splitAt(t, tokens);
  if (at < 0) return null;
  const token = tokens[at] as Extract<PhraseToken, { type: "variable" }>;
  const theirs = readTheirVariable(token.value)!;
  const entity = t.entities.get(scriptIdKey(theirs.id));
  if (
    !pattern.tokens.some(
      (want) => want.type === "word" && want.entity === entity?.key,
    )
  )
    return null;
  const split: PhraseToken[] = [
    ...tokens.slice(0, at),
    { ...token, type: "id", value: theirs.id } as PhraseToken,
    { ...token, value: theirs.name },
    ...tokens.slice(at + 1),
  ];
  return matchPatternOnce(splat, t, pattern, split);
}

function matchPatternOnce(
  splat: SplatScript,
  t: PhraseTables,
  pattern: CompiledPattern,
  tokens: readonly PhraseToken[],
  /** Each pattern part and the tokens it took, for the highlighter. */
  trace?: ScriptPatternPart[],
): { args: ScriptArgs; spans: ArgSpans; notes: Note[] } | null {
  const args: ScriptArgs = {};
  const spans: ArgSpans = {};
  const notes: Note[] = [];
  let index = 0;
  let last: Omit<ScriptPatternPart, "to"> | undefined;
  for (const [place, want] of pattern.tokens.entries()) {
    if (trace && last) trace.push({ ...last, to: index });
    last = { want, from: index };
    const token = tokens[index];
    if (!token) return null;
    if (want.type === "word") {
      if (!wordMatches(t, want, token)) return null;
      index += 1;
      continue;
    }
    const own = t.kinds.get(want.kind);
    if (want.kind === "text") {
      // "exit @why, 1": a @variable is its value, with no quotes. At the end
      // of a line, "say @words", it is read later (see unquotedWords).
      const named =
        token.type === "variable" &&
        pattern.word.kind === "step" &&
        isComma(pattern.tokens[place + 1]) &&
        isComma(tokens[index + 1]);
      if (token.type !== "text" && !named) return null;
      args.text = token.type === "text" ? token.value : tokenText(splat, token);
      spans.text = { start: token.start, end: token.end };
      index += 1;
      continue;
    }
    if (own?.type === "name") {
      // The rest of the line: a name can be more than one word.
      const rest = tokens.slice(index);
      // A name a kid made up goes in quotes ("Anger"); capitals don't matter.
      const quoted = rest.length === 1 && token.type === "text";
      if (
        !rest.length ||
        (!quoted && rest.some((part) => part.type !== "word"))
      )
        return null;
      args[want.kind] = rest
        .map((part) => (part as { value: string }).value)
        .join(" ")
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();
      spans[want.kind] = { start: token.start, end: rest.at(-1)!.end };
      index = tokens.length;
      continue;
    }
    if (want.kind === "id") {
      // "open @door": a @variable holding a pointer, read when the step
      // runs. "open all {Doors}", "hide all @bridges": each one of them.
      // Neither in a "when" line.
      const step = pattern.word.kind !== "event";
      const after = tokens[index + 1];
      const every =
        step &&
        token.type === "word" &&
        token.value === "all" &&
        (after?.type === "id" || after?.type === "variable");
      const named = every ? after! : token;
      if (named.type === "variable" && step)
        args.id = scriptVariableId(named.value);
      else if (named.type !== "id") return null;
      else args.id = named.value;
      if (every) args.all = true;
      spans.id = { start: token.start, end: named.end };
      index += every ? 2 : 1;
      continue;
    }
    if (want.kind === "variable") {
      if (token.type !== "variable") return null;
      args.variable = token.value;
      spans.variable = { start: token.start, end: token.end };
      index += 1;
      continue;
    }
    if (want.kind === "value") {
      // "a list", "a list of words", "an empty list": a list with nothing
      // in it yet.
      const empty = readEmptyList(tokens, index);
      if (empty) {
        args.value = [];
        if (empty.of !== undefined) {
          const of = t.listOf.get(empty.of);
          if (of !== undefined) args.listOf = of;
          else args.listOfUnknown = empty.of;
        }
        spans.value = {
          start: token.start,
          end: tokens[index + empty.length - 1].end,
        };
        index += empty.length;
        continue;
      }
      // "empty record": one with no names yet.
      const record = readEmptyRecord(tokens, index);
      if (record) {
        args.value = { record: [] };
        if (record.of !== undefined) args.recordOf = record.of;
        spans.value = { start: token.start, end: tokens.at(-1)!.end };
        index += record.length;
        continue;
      }
      if (token.type === "number" && !token.percent) args.value = token.value;
      else if (token.type === "text") args.value = token.value;
      else if (token.type === "variable")
        args.value = { variable: token.value };
      else if (token.type === "math") args.value = token.value;
      else if (token.type === "word" && SCRIPT_VALUE_WORDS.has(token.value))
        args.value = SCRIPT_VALUE_WORDS.get(token.value)!;
      else if (token.type === "result") args.value = { result: token.value };
      // "@boss is {Slime King}": a pointer to it, or a list for a family.
      else if (token.type === "id") args.value = { id: token.value };
      // "@x is me": a pointer to the script's own owner.
      else if (token.type === "word" && token.value === "me")
        args.value = { id: SCRIPT_ME_ID };
      else return null;
      spans.value = { start: token.start, end: token.end };
      index += 1;
      continue;
    }
    if (want.kind === "range") {
      // "1 to 100": each a whole number or a @variable.
      const end = (at: PhraseToken | undefined): ScriptValueArg | null =>
        at?.type === "number" && !at.percent
          ? at.value
          : at?.type === "variable"
            ? { variable: at.value }
            : null;
      const from = end(token);
      const join = tokens[index + 1];
      const to = end(tokens[index + 2]);
      if (
        from === null ||
        to === null ||
        join?.type !== "word" ||
        join.value !== "to"
      )
        return null;
      args.value = from;
      args.valueTo = to;
      spans.value = { start: token.start, end: token.end };
      spans.valueTo = {
        start: tokens[index + 2].start,
        end: tokens[index + 2].end,
      };
      index += 3;
      continue;
    }
    if (want.kind === "answers") {
      // "a" or "b", "a" and "b", or "a", "b", "c" (the commas are gone).
      // A bare yes or no is the yes or no value; its button says "Yes" or
      // "No".
      const answers: string[] = [];
      const values: ScriptLiteral[] = [];
      // `with @answers`: a list on its own gives the answers.
      let from: string | undefined;
      let fromMany = false;
      const yesNo = (at: PhraseToken | undefined) =>
        at?.type === "word" && (at.value === "yes" || at.value === "no");
      const answerToken = (at: PhraseToken | undefined) =>
        at?.type === "text" || at?.type === "variable" || yesNo(at);
      let at = index;
      for (;;) {
        const answer = tokens[at];
        if (answer?.type === "variable") {
          if (from !== undefined) fromMany = true;
          from ??= answer.value;
        } else if (answer?.type === "text") {
          answers.push(answer.value);
          values.push(answer.value);
        } else if (answer && yesNo(answer)) {
          const yes = (answer as { value: string }).value === "yes";
          answers.push(yes ? "Yes" : "No");
          values.push(yes);
        } else break;
        at += 1;
        const next = tokens[at];
        const after = tokens[at + 1];
        if (next?.type === "word" && next.value === "," && answerToken(after))
          at += 1;
        else break;
      }
      if (from !== undefined) {
        args.answersFrom = from;
        if (fromMany || answers.length > 0) args.answers = answers;
        spans.answers = { start: token.start, end: tokens[at - 1].end };
        index = at;
        continue;
      }
      if (answers.length === 0) return null;
      args.answers = answers;
      if (values.some((value) => typeof value === "boolean"))
        args.answerValues = values;
      spans.answers = { start: token.start, end: tokens[at - 1].end };
      index = at;
      continue;
    }
    if (own?.type === "catalog") {
      if (token.type !== "text") return null;
      const exact = scriptCatalogEntry(splat, want.kind, token.value);
      // A name that's nearly right ("sack of apple") is read as the entry.
      const near = exact
        ? undefined
        : scriptCatalogNearest(splat, want.kind, token.value);
      const entry = exact ?? near;
      if (!entry) return null;
      if (near)
        notes.push({
          span: { start: token.start, end: token.end },
          code: "phrase.read-as",
          data: { written: token.value, read: near.label },
          suggestion: `"${near.label}"`,
        });
      args[want.kind] = entry.id;
      spans[want.kind] = { start: token.start, end: token.end };
      index += 1;
      continue;
    }
    if (want.kind === "choice") {
      // A choice can be more than one word ("extra fast"): the longest
      // that fits wins.
      const choice = [...(pattern.word.choices ?? [])]
        .sort((a, b) => b.length - a.length)
        .find((candidate) =>
          candidate.split(" ").every((part, offset) => {
            const at = tokens[index + offset];
            return at?.type === "word" && at.value === part;
          }),
        );
      // A setting that holds words can take one kept in a value: "my
      // weapon is @old", read when the line runs.
      if (
        choice === undefined &&
        pattern.word.choiceFromValue === true &&
        index === tokens.length - 1 &&
        (token.type === "variable" ||
          token.type === "math" ||
          token.type === "result")
      ) {
        args.value =
          token.type === "variable"
            ? { variable: token.value }
            : token.type === "result"
              ? { result: token.value }
              : token.value;
        spans.value = { start: token.start, end: token.end };
        index += 1;
        continue;
      }
      if (choice === undefined) return null;
      const count = choice.split(" ").length;
      args.choice = choice;
      spans.choice = { start: token.start, end: tokens[index + count - 1].end };
      index += count;
      continue;
    }
    const number = readAmount(
      t,
      tokens,
      index,
      want.kind,
      want.kind === "seconds" && pattern.word.secondsRange === true,
      true,
    );
    if (!number) return null;
    // A @variable: a number within the slot's limits stands in until the
    // line runs and reads it.
    const { min, max } = scriptArgLimits(splat, pattern.word, want.kind);
    const standIn = Math.min(max, Math.max(min, 1));
    args[want.kind] = number.ref ? standIn : number.value;
    if (number.ref) args.refs = { ...args.refs, [want.kind]: number.ref };
    if (number.to !== undefined) {
      args.secondsTo = number.toRef ? standIn : number.to;
      if (number.toRef) args.refs = { ...args.refs, secondsTo: number.toRef };
    }
    spans[want.kind] = number.span;
    index = number.next;
  }
  if (trace && last) trace.push({ ...last, to: index });
  return index === tokens.length ? { args, spans, notes } : null;
}

/**
 * A number at `index`, with the unit after it if there is one. With
 * `range`, it can be two, "2 to 4 seconds" (or "2 seconds to 4 seconds"):
 * `to` is the second.
 */
function readAmount(
  t: PhraseTables,
  tokens: readonly PhraseToken[],
  index: number,
  kind: string,
  range = false,
  /** A @variable can stand for each number (see ScriptCoreArgs.refs). */
  variables = false,
): {
  value: number;
  to?: number;
  ref?: ScriptNumberRef;
  toRef?: ScriptNumberRef;
  span: Span;
  next: number;
} | null {
  const first = readOneAmount(t, tokens, index, kind, variables);
  if (!first || !range) return first;
  const to = tokens[first.next];
  if (to?.type !== "word" || to.value !== "to") return first;
  const second = readOneAmount(t, tokens, first.next + 1, kind, variables);
  if (!second) return first;
  return {
    value: first.value,
    to: second.value,
    ...(first.ref ? { ref: first.ref } : {}),
    ...(second.ref ? { toRef: second.ref } : {}),
    span: { start: first.span.start, end: second.span.end },
    next: second.next,
  };
}

function readOneAmount(
  t: PhraseTables,
  tokens: readonly PhraseToken[],
  index: number,
  kind: string,
  variables = false,
): { value: number; ref?: ScriptNumberRef; span: Span; next: number } | null {
  const token = tokens[index];
  const unit = tokens[index + 1];
  const unitFits =
    unit?.type === "word" && (t.units.get(kind) ?? []).includes(unit.value);
  // "within @range blocks", "wait @nap minutes", "my opacity is my
  // opacity - 10": read when the line runs.
  if ((token?.type === "variable" || token?.type === "math") && variables) {
    const minutes = unitFits && MINUTE_WORDS.includes(unit.value);
    return {
      value: 0,
      ref: {
        ...(token.type === "variable"
          ? { variable: token.value }
          : { math: token.value }),
        ...(minutes ? { times: 60 } : {}),
      },
      span: { start: token.start, end: unitFits ? unit.end : token.end },
      next: index + (unitFits ? 2 : 1),
    };
  }
  if (token?.type !== "number") return null;
  if (token.percent && kind !== "percent") return null;
  if (!token.percent && unitFits)
    return {
      value: MINUTE_WORDS.includes(unit.value) ? token.value * 60 : token.value,
      span: { start: token.start, end: unit.end },
      next: index + 2,
    };
  return {
    value: token.value,
    span: { start: token.start, end: token.end },
    next: index + 1,
  };
}

/** A line's words, without the units after its numbers. */
function lineShape(t: PhraseTables, tokens: readonly PhraseToken[]): string {
  const words: string[] = [];
  tokens.forEach((token, index) => {
    // An entity with a plain word of its own ("{Hero}", "{Heroes}") is a
    // word a pattern says.
    if (token.type === "id") {
      const plain = t.entities.get(scriptIdKey(token.value))?.plain;
      if (plain !== undefined) words.push(plain);
      return;
    }
    if (token.type !== "word") return;
    const before = tokens[index - 1];
    if (before?.type === "number" && t.allUnits.has(token.value)) return;
    words.push(token.value);
  });
  return words.join(" ");
}

/**
 * How many letters must change to turn one word into another. Two words more
 * than `most` letters apart are `Infinity` apart. Give it whenever words that
 * far apart don't matter: it keeps very long names, which anyone can write,
 * from taking seconds to compare.
 */
export function editDistance(a: string, b: string, most = Infinity): number {
  if (Math.abs(a.length - b.length) > most) return Infinity;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    // Only letters within `most` places of each other can still match up.
    const from = Math.max(1, i - most);
    const to = Math.min(b.length, i + most);
    const current: number[] = [];
    current[from - 1] = from === 1 ? i : Infinity;
    let least = current[from - 1];
    for (let j = from; j <= to; j += 1) {
      current[j] = Math.min(
        (previous[j] ?? Infinity) + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      least = Math.min(least, current[j]);
    }
    if (least > most) return Infinity;
    previous = current;
  }
  return previous[b.length] <= most ? previous[b.length] : Infinity;
}

function unitName(splat: SplatScript, kind: string, value: number): string {
  if (kind === "seconds") return value === 1 ? "second" : "seconds";
  const own = splat.vocabulary.argKinds?.[kind];
  if (own?.type !== "number" || !own.unit) return "";
  return own.unit[value === 1 ? 0 : 1];
}

/** A number as a kid would write it: "3 blocks", "1 second", "30%", "-54". */
export function amountText(
  splat: SplatScript,
  kind: string,
  value: number,
): string {
  if (kind === "percent") return `${value}%`;
  const unit = unitName(splat, kind, value);
  return unit ? `${value} ${unit}` : `${value}`;
}

/** "a, b or c". */
export function scriptOrList(words: readonly string[]): string {
  return words.length < 2
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} or ${words.at(-1)}`;
}

/** "a, b and c". */
export function scriptAndList(words: readonly string[]): string {
  return words.length < 2
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/** How a pattern reads with the kid's own numbers and words filled in. */
function fillPattern(
  splat: SplatScript,
  t: PhraseTables,
  word: WordDef,
  pattern: string,
  tokens: readonly PhraseToken[],
): string {
  if (!/\{/.test(pattern)) return pattern;
  const numbers = tokens.filter((token) => token.type === "number");
  const texts = tokens.filter((token) => token.type === "text");
  const filled = pattern.replace(t.slotToFill, (_, kind: string) => {
    // Too much the kid wrote can't be put back: give the example.
    if (
      kind === "variable" ||
      kind === "value" ||
      kind === "answers" ||
      kind === "id" ||
      (t.kinds.has(kind) && t.kinds.get(kind)!.type !== "number")
    )
      return "";
    if (kind === "text") {
      const text = texts.shift();
      return text ? `"${text.value}"` : "";
    }
    // Its own choice: the kid's word wasn't one, or the line would match.
    if (kind === "choice") return "";
    const number = numbers.shift();
    return number ? amountText(splat, kind, number.value) : "";
  });
  return /\s$|\s\s/.test(filled) || filled.includes('""') || !filled
    ? word.example
    : filled;
}

/** The closest word a kid might have meant, written the way they would write it. */
function closestPhrase(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
  kinds: readonly ScriptWordKind[],
  owner: ScriptOwner,
): string | undefined {
  const t = tablesOf(splat);
  const shape = lineShape(t, tokens);
  const filled = tokens.filter((token) => token.type !== "word").length;
  let best: { pattern: CompiledPattern; distance: number } | undefined;
  for (const pattern of t.patterns) {
    if (!kinds.includes(pattern.word.kind)) continue;
    if (!scriptWordFits(splat, pattern.word, owner)) continue;
    // Between ways of writing the same words, the one that takes as many
    // numbers and quotes as the kid wrote ("patrol 6" → "patrol {blocks}").
    const slots = pattern.tokens.filter((token) => token.type === "slot");
    const distance =
      editDistance(shape, pattern.shape) + (slots.length === filled ? 0 : 0.5);
    if (!best || distance < best.distance) best = { pattern, distance };
  }
  if (!best) return undefined;
  if (best.distance > Math.max(2, Math.round(best.pattern.shape.length * 0.4)))
    return undefined;
  // The way of writing it the kid was nearest ("when hit" stays "when hit").
  return fillPattern(splat, t, best.pattern.word, best.pattern.source, tokens);
}

/** What a line that leaves a slot of this kind out needs: "how many blocks". */
function needsOf(splat: SplatScript, kind: string): string {
  const own = splat.vocabulary.argKinds?.[kind];
  return own ? own.needs : splat.message(CORE_NEEDS[kind] ?? "needs.value");
}

/**
 * Leaves out the words matching ignores ("the"), and reads a time said in
 * words as its number: "a second" and "every second" are 1 second, "half a
 * second" is 0.5 seconds, "a quarter of a second" 0.25 (minutes too). Not
 * after another unit: "3 blocks a second" is a speed.
 */
export function phraseTokens(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
): PhraseToken[] {
  const t = tablesOf(splat);
  const kept: PhraseToken[] = [];
  const word = (index: number) => wordAt(tokens, index);
  const isTime = (index: number) =>
    CORE_UNIT_WORDS.seconds.includes(word(index) ?? "");
  const isArticle = (index: number) => {
    const value = word(index);
    return value === "a" || value === "an";
  };
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.type !== "word") {
      kept.push(token);
      continue;
    }
    const before = kept.at(-1);
    const afterUnit = before?.type === "word" && t.allUnits.has(before.value);
    const said = (value: number, last: PhraseToken) =>
      kept.push({
        type: "number",
        value,
        percent: false,
        line: token.line,
        start: token.start,
        end: last.end,
      });
    const part =
      afterUnit || !Object.hasOwn(TIME_PARTS, token.value)
        ? undefined
        : TIME_PARTS[token.value];
    if (part !== undefined) {
      // "half a second", "quarter of a second", "half second".
      let skip = word(index + 1) === "of" ? 1 : 0;
      if (isArticle(index + 1 + skip)) skip += 1;
      if (isTime(index + 1 + skip)) {
        said(part, tokens[index + skip]);
        index += skip;
        continue;
      }
    }
    if (isArticle(index) && !afterUnit && isTime(index + 1)) {
      said(1, token);
      continue;
    }
    if (SKIPPED_WORDS.has(token.value)) continue;
    kept.push(token);
    // "every second": one, with no "a" to say so.
    if (token.value === "every" && isTime(index + 1)) {
      const unit = tokens[index + 1];
      kept.push({
        type: "number",
        value: 1,
        percent: false,
        line: unit.line,
        start: unit.start,
        end: unit.start,
      });
    }
  }
  return kept;
}

/** Whether a line says an event, but without its "when" ("I get hit"). */
export function isEventWithoutWhen(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
): boolean {
  const first = tokens[0];
  if (!first) return false;
  const t = tablesOf(splat);
  const withWhen: PhraseToken[] = [
    { type: "word", value: "when", line: first.line, start: 0, end: 0 },
    ...tokens,
  ];
  return t.patterns.some(
    (pattern) =>
      pattern.word.kind === "event" &&
      matchPattern(splat, t, pattern, withWhen) !== null,
  );
}

/** Whether a line says a mode or a step, after a "when" ("when chase hero"). */
function isStepAfterWhen(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
): boolean {
  const first = tokens[0];
  if (first?.type !== "word" || first.value !== "when") return false;
  const t = tablesOf(splat);
  const rest = tokens.slice(1);
  return t.patterns.some(
    (pattern) =>
      pattern.word.kind !== "event" &&
      matchPattern(splat, t, pattern, rest) !== null,
  );
}

/**
 * Splits off a mode's "for N seconds" at the end of a line. `found` is
 * false when there's no "for"; `amount` is missing when there's a "for"
 * without a number of seconds after it.
 */
function splitFor(
  t: PhraseTables,
  tokens: readonly PhraseToken[],
): {
  found: boolean;
  rest: PhraseToken[];
  amount?: { value: number; to?: number; span: Span };
  forSpan?: Span;
} {
  const at = tokens.findIndex(
    (token) => token.type === "word" && token.value === "for",
  );
  // "wait for 2 seconds" is how long to wait, not a mode's "for".
  const waitFor =
    at === 1 && tokens[0].type === "word" && tokens[0].value === "wait";
  // "… for 10 coins" is a price, not how long.
  const unit = tokens.at(-1);
  // "… for "Health egg"" names a thing.
  const price =
    (at === tokens.length - 3 &&
      tokens[at + 1]?.type === "number" &&
      unit?.type === "word" &&
      t.priceUnits.has(unit.value)) ||
    (at === tokens.length - 2 && tokens[at + 1]?.type === "text");
  if (at < 0 || waitFor || price) return { found: false, rest: [...tokens] };
  const forToken = tokens[at];
  const amount = readAmount(t, tokens, at + 1, "seconds", true);
  const last = tokens.at(-1) ?? forToken;
  const forSpan = { start: forToken.start, end: last.end };
  if (!amount || amount.next !== tokens.length)
    return { found: true, rest: tokens.slice(0, at), forSpan };
  return {
    found: true,
    rest: tokens.slice(0, at),
    amount: {
      value: amount.value,
      ...(amount.to === undefined ? {} : { to: amount.to }),
      span: amount.span,
    },
    forSpan,
  };
}

/**
 * Splits off a glide at the end of a line: "over 2 seconds", "slowly".
 * `seconds` is missing when there's an "over" without a number of seconds.
 */
function splitGlide(
  t: PhraseTables,
  tokens: readonly PhraseToken[],
): {
  found: boolean;
  rest: PhraseToken[];
  seconds?: {
    value: number;
    to?: number;
    ref?: ScriptNumberRef;
    toRef?: ScriptNumberRef;
    span: Span;
  };
  glideSpan?: Span;
} {
  const last = tokens.at(-1);
  if (!last) return { found: false, rest: [] };
  const over = tokens.findIndex(
    (token) => token.type === "word" && token.value === "over",
  );
  if (over > 0) {
    const glideSpan = { start: tokens[over].start, end: last.end };
    const amount = readAmount(t, tokens, over + 1, "seconds", true, true);
    return {
      found: true,
      rest: tokens.slice(0, over),
      glideSpan,
      ...(amount && amount.next === tokens.length
        ? {
            seconds: {
              value: amount.value,
              ...(amount.to === undefined ? {} : { to: amount.to }),
              ...(amount.ref === undefined ? {} : { ref: amount.ref }),
              ...(amount.toRef === undefined ? {} : { toRef: amount.toRef }),
              span: amount.span,
            },
          }
        : {}),
    };
  }
  for (const glide of SCRIPT_GLIDES) {
    const words = glide.words.split(" ");
    const at = tokens.length - words.length;
    if (at < 1) continue;
    const fits = words.every((word, index) => {
      const token = tokens[at + index];
      return token.type === "word" && token.value === word;
    });
    if (!fits) continue;
    const glideSpan = { start: tokens[at].start, end: last.end };
    return {
      found: true,
      rest: tokens.slice(0, at),
      glideSpan,
      seconds: { value: glide.seconds, span: glideSpan },
    };
  }
  return { found: false, rest: [...tokens] };
}

/**
 * Splits off a timing at the end of a line: "with ease-in", "with
 * cubic-bezier(…)". `found` is false when there's no such "with" (a
 * question's "with" is followed by answers in quotes, not a timing).
 */
function splitWith(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
): {
  found: boolean;
  rest: PhraseToken[];
  timing?: ScriptTiming;
  /** Why the timing couldn't be read, when it couldn't: its message's code. */
  error?: { code: string; data?: ScriptProblemData };
  errorSuggestion?: string;
  withSpan?: Span;
} {
  const at = tokens.findIndex(
    (token) => token.type === "word" && token.value === "with",
  );
  if (at < 1) return { found: false, rest: [...tokens] };
  const after = tokens.slice(at + 1);
  const last = tokens.at(-1)!;
  const withSpan = { start: tokens[at].start, end: last.end };
  const rest = tokens.slice(0, at);
  const [only, extra] = after;
  if (!only)
    return {
      found: true,
      rest,
      withSpan,
      error: { code: "ending.with-needs-timing" },
    };
  if (extra === undefined && only.type === "function") {
    const read = readTimingFunction(only, splat.message);
    return "timing" in read
      ? { found: true, rest, withSpan, timing: read.timing }
      : {
          found: true,
          rest,
          withSpan,
          error: {
            code: read.code,
            ...(read.data ? { data: read.data } : {}),
          },
          ...(read.suggestion ? { errorSuggestion: read.suggestion } : {}),
        };
  }
  if (
    extra === undefined &&
    only.type === "word" &&
    isTimingKeyword(only.value)
  )
    return {
      found: true,
      rest,
      withSpan,
      timing: SCRIPT_TIMING_KEYWORDS[only.value],
    };
  // "with" and something else ("ask … with yes or no"): not a timing.
  return { found: false, rest: [...tokens] };
}

/**
 * The words of a script's owner, for fixing a one-letter typo: a word
 * is only ever read as one of these.
 */
const MAX_OWNER_WORDS = 200;
function ownerWords(splat: SplatScript, owner: ScriptOwner): Set<string> {
  const t = tablesOf(splat);
  const key = scriptOwnerKey(owner);
  let words = t.ownerWords.get(key);
  if (words) return words;
  words = new Set([
    ...t.patterns.flatMap((pattern) =>
      scriptWordFits(splat, pattern.word, owner)
        ? pattern.tokens.flatMap((token) =>
            token.type === "word" ? [token.value] : [],
          )
        : [],
    ),
    ...scriptListedWords(splat).flatMap((word) =>
      scriptWordFits(splat, word, owner) ? (word.choices ?? []) : [],
    ),
    // The owner's own names, and the ones every owner has, so they're
    // never "fixed" to a word.
    ...[...t.kinds.values()].flatMap((kind) =>
      kind.type === "name"
        ? [
            ...(owner.names?.[kind.names] ?? []).flatMap((name) =>
              name.split(" "),
            ),
            ...(kind.also ?? []).flatMap((name) => name.split(" ")),
          ]
        : [],
    ),
    ...t.allUnits,
    ...GLIDE_WORDS,
    ...Object.keys(SCRIPT_TIMING_KEYWORDS),
    "for",
    "with",
  ]);
  if (t.ownerWords.size >= MAX_OWNER_WORDS)
    t.ownerWords.delete(t.ownerWords.keys().next().value!);
  t.ownerWords.set(key, words);
  return words;
}

/**
 * The line with each word nobody knows swapped for the one word of the
 * owner's it is one letter away from ("chse" → "chase"), and a note for
 * each; null when a word has no such match, or two.
 */
function fixTypos(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
  owner: ScriptOwner,
): { tokens: PhraseToken[]; notes: Note[] } | null {
  const known = ownerWords(splat, owner);
  const everyones = tablesOf(splat).known;
  const notes: Note[] = [];
  const fixed: PhraseToken[] = [];
  for (const token of tokens) {
    if (token.type !== "word" || everyones.has(token.value)) {
      fixed.push(token);
      continue;
    }
    if (token.value.length < 3) return null;
    const matches = [...known].filter(
      (word) => word.length >= 3 && editDistance(token.value, word, 1) === 1,
    );
    if (matches.length !== 1) return null;
    fixed.push({ ...token, value: matches[0] });
    notes.push({
      span: { start: token.start, end: token.end },
      code: "phrase.read-as",
      data: { written: token.value, read: matches[0] },
      suggestion: matches[0],
    });
  }
  return notes.length ? { tokens: fixed, notes } : null;
}

/**
 * The entry of a catalog a name that isn't quite right most likely means
 * ("sack of apple", "apples"), or undefined when nothing is close.
 */
export function scriptCatalogNearest(
  splat: SplatScript,
  kind: string,
  name: string,
): CatalogEntry | undefined {
  const catalog = splat.vocabulary.argKinds?.[kind];
  if (catalog?.type !== "catalog") return undefined;
  const wanted = name.trim().toLowerCase().replace(/\s+/g, " ");
  if (!wanted) return undefined;
  const most = Math.max(3, Math.round(wanted.length * 0.5));
  let best: { entry: CatalogEntry; distance: number }[] = [];
  for (const entry of catalog.entries) {
    const lower = entry.label.toLowerCase();
    // "apples" is in "Sack of apples": as close as can be.
    const distance = lower.includes(wanted)
      ? 0
      : editDistance(wanted, lower, most);
    if (!best.length || distance < best[0].distance)
      best = [{ entry, distance }];
    else if (
      distance === best[0].distance &&
      best[0].entry.label !== entry.label
    )
      best.push({ entry, distance });
  }
  const [first] = best;
  // Two entries as close as each other ("sack"): no guessing.
  if (!first || best.length > 1) return undefined;
  return first.distance <= most ? first.entry : undefined;
}

/** The word at a place in a line, or undefined when it isn't a plain word. */
export function wordAt(tokens: readonly PhraseToken[], index: number) {
  const token = tokens[index];
  return token?.type === "word" ? token.value : undefined;
}

/**
 * A look word written with a value it can't take ("my look is purple",
 * "my opacity is half"): what it can be, said plainly.
 */
function wrongLookValue(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
  owner: ScriptOwner,
): { word: WordDef; code: string; data: ScriptProblemData } | undefined {
  if (tokens[0]?.type !== "word" || tokens[0].value !== "my") return undefined;
  const t = tablesOf(splat);
  for (const pattern of t.patterns) {
    const { word } = pattern;
    if (word.kind !== "look" || !scriptWordFits(splat, word, owner)) continue;
    const lead = pattern.tokens.slice(0, -1);
    const slot = pattern.tokens.at(-1);
    if (slot?.type !== "slot") continue;
    const fits = lead.every((want, index) => {
      const token = tokens[index];
      return (
        want.type === "word" &&
        token !== undefined &&
        wordMatches(t, want, token)
      );
    });
    if (!fits) continue;
    const name = pattern.source.replace(t.slotInPattern, "");
    const { example } = word;
    if (slot.kind === "choice")
      return {
        word,
        code: "look.choices",
        data: { name, allowed: scriptOrList(word.choices ?? []), example },
      };
    if (t.kinds.get(slot.kind)?.type === "name")
      return {
        word,
        code: "look.needs",
        data: { name, needs: needsOf(splat, slot.kind), example },
      };
    const { min, max } = scriptArgLimits(splat, word, slot.kind);
    return { word, code: "look.number", data: { name, min, max, example } };
  }
  return undefined;
}

/** Whether a token is, or has in its math or words, what was worked out first. */
function holdsResult(token: PhraseToken): boolean {
  const inMath = (side: ScriptMathSide): boolean =>
    typeof side === "object" &&
    ("result" in side ||
      (isScriptMath(side) && (inMath(side.left) || inMath(side.right))));
  return (
    token.type === "result" ||
    (token.type === "math" && inMath(token.value)) ||
    (token.type === "text" && token.value.includes(SCRIPT_RESULT_MARK))
  );
}

const MAX_READ_LINES = 4000;
/**
 * Whether a pattern's word is this token: the word itself, or for an
 * entity ("{Hero}" in a pattern) the ID that names it. An entity's plain
 * word ("hero") still reads, for the fix to its ID.
 */
function wordMatches(
  t: PhraseTables,
  want: Extract<PatternToken, { type: "word" }>,
  token: PhraseToken,
): boolean {
  if (token.type === "word")
    return want.value === "="
      ? token.binding === true
      : !token.comparison && !token.binding && token.value === want.value;
  // A value's name ("@letters" in "with @letters is 30").
  if (want.value.startsWith("@"))
    return token.type === "variable" && `@${token.value}` === want.value;
  if (token.type !== "id" || want.entity === undefined) return false;
  return t.entities.get(scriptIdKey(token.value))?.key === want.entity;
}

/** A line longer than this gets no "did you mean". */
const MAX_GUESSED_LETTERS = 300;

/**
 * Reads one line as a word of one of `kinds`, or reports why it can't.
 * `tokens` are the line's, with "the", "a" and "an" already left out.
 * Small mistakes with one reading are forgiven: the line runs, and a note
 * (a warning) says how it was read.
 *
 * Lines already read are remembered by everything their reading depends
 * on: who owns the script, the kinds of word wanted, and the line as
 * written (where it starts, too, as notes point into it). Re-reading a
 * script as it's typed reads only the lines that changed; a line with a
 * mistake, compared letter by letter against every word, is the slow one.
 */
export function readScriptPhrase(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
  line: LineText & { number: number },
  kinds: readonly ScriptWordKind[],
  owner: ScriptOwner,
  problems: ScriptProblem[],
): ScriptCall | null {
  const { readLines } = tablesOf(splat);
  // A line whose functions were run for their values reads by which
  // functions its script knows, which its text doesn't say: it is read
  // afresh each time, and never remembered.
  // So is a line with words over several lines: its own text doesn't hold
  // them.
  const remembered = !tokens.some(
    (token) => holdsResult(token) || (token.type === "text" && token.long),
  );
  const key = `${scriptOwnerKey(owner)}|${kinds.join(",")}|${line.start}|${line.end}|${line.lead ?? ""}|${line.text}`;
  let known = remembered ? readLines.get(key) : undefined;
  if (!known) {
    const heard: ScriptProblem[] = [];
    const call = readLine(
      splat,
      tokens,
      { ...line, number: 0 },
      kinds,
      owner,
      heard,
    );
    known = {
      call,
      problems: heard.map((problem) => {
        const kept: Partial<ScriptProblem> = { ...problem };
        delete kept.line;
        return kept as Omit<ScriptProblem, "line">;
      }),
    };
    if (remembered) {
      if (readLines.size >= MAX_READ_LINES)
        readLines.delete(readLines.keys().next().value!);
      readLines.set(key, known);
    }
  }
  for (const problem of known.problems)
    problems.push({ line: line.number, ...problem });
  return known.call
    ? { ...known.call, args: { ...known.call.args }, line: line.number }
    : null;
}

/** How messages name one of a trait's values. */
function traitValueName(trait: OwnerTraitDef, value: string): string {
  return trait.values[value]?.name ?? trait.other ?? value;
}

/**
 * What the message for a word that isn't the owner's by a trait is filled
 * in with: who it is for (only those this owner could be, when the
 * vocabulary says which), and what the owner is.
 */
function wrongTraitData(
  trait: OwnerTraitDef,
  allowed: readonly string[],
  owner: ScriptOwner,
  line: string,
): ScriptProblemData {
  const here = allowed.filter((value) =>
    Object.entries(trait.values[value]?.among ?? {}).every(
      ([other, values]) =>
        owner.traits[other] === undefined ||
        values.includes(owner.traits[other]),
    ),
  );
  const names = (here.length ? here : allowed).map((value) =>
    traitValueName(trait, value),
  );
  return {
    line,
    allowed: scriptOrList(names),
    allowedAnd: scriptAndList(names),
    own: traitValueName(trait, owner.traits[trait.key] ?? ""),
  };
}

/** The first trait by which one of a word's choices isn't this owner's. */
function wrongChoiceTrait(
  splat: SplatScript,
  word: WordDef,
  choice: string,
  owner: ScriptOwner,
): OwnerTraitDef | undefined {
  const owners = word.choiceOwners?.[choice];
  if (!owners) return undefined;
  return scriptOwnerTraits(splat).find((trait) => {
    const allowed = owners[trait.key];
    const own = owner.traits[trait.key];
    return allowed !== undefined && own !== undefined && !allowed.includes(own);
  });
}

/** The choices of a word's an owner has, in the order the word gives them. */
export function scriptChoicesFor(
  splat: SplatScript,
  word: WordDef,
  owner: ScriptOwner,
): string[] {
  return (word.choices ?? []).filter(
    (choice) => !wrongChoiceTrait(splat, word, choice, owner),
  );
}

/**
 * The game's own word a line that sets a @variable begins as, when the rest
 * of it doesn't fit: `@x = the answer to` …. The one with the most of its
 * words there, and at least two after the "=".
 */
function wordBegun(
  splat: SplatScript,
  t: PhraseTables,
  words: readonly PhraseToken[],
  owner: ScriptOwner,
): WordDef | undefined {
  const wordOf = (token: PhraseToken | undefined) =>
    token?.type === "word" ? token.value : undefined;
  let best: { word: WordDef; length: number } | undefined;
  for (const { word, tokens } of t.patterns) {
    if (word.kind !== "remember" || !scriptWordReads(splat, word, owner))
      continue;
    const [first, second] = tokens;
    if (first?.type !== "slot" || second?.type !== "word") continue;
    if (second.value !== "=" || wordOf(words[1]) !== "is") continue;
    const slot = tokens.findIndex(
      (token, at) => at > 0 && token.type !== "word",
    );
    const length = slot < 0 ? tokens.length : slot;
    const fits = tokens
      .slice(2, length)
      .every(
        (token, at) =>
          token.type === "word" && wordOf(words[at + 2]) === token.value,
      );
    if (fits && length >= 4 && length > (best?.length ?? 0))
      best = { word, length };
  }
  return best?.word;
}

function readLine(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
  line: LineText & { number: number },
  kinds: readonly ScriptWordKind[],
  owner: ScriptOwner,
  problems: ScriptProblem[],
): ScriptCall | null {
  const t = tablesOf(splat);
  const whole = { start: line.start, end: line.end };
  const report = (
    span: Span,
    code: string,
    data?: ScriptProblemData,
    suggestion?: string,
  ) => {
    problems.push({
      line: line.number,
      ...span,
      severity: "error",
      code,
      ...(data ? { data } : {}),
      message: splat.message(code, data),
      ...(suggestion === undefined ? {} : { suggestion }),
    });
    return null;
  };
  /** A problem one of the vocabulary's hooks found. */
  const hooked = (problem: PhraseHookProblem) =>
    report(
      problem.span ?? whole,
      problem.code,
      problem.data,
      problem.suggestion,
    );
  /** The line with a span's text swapped, for a note's fix button. */
  const lineWith = (span: Span, text: string) =>
    line.text.slice(0, span.start - line.start) +
    text +
    line.text.slice(span.end - line.start);
  const note = (one: Note) =>
    problems.push({
      line: line.number,
      ...one.span,
      severity: "warning",
      code: one.code,
      data: one.data,
      message: splat.message(one.code, one.data),
      ...(one.suggestion === undefined
        ? {}
        : { suggestion: lineWith(one.span, one.suggestion) }),
    });

  // "I burrow over 2 seconds and go": on a word that can end "and go",
  // the ending comes off before the line is read, and its call says so.
  const going =
    wordAt(tokens, tokens.length - 1) === "go" &&
    wordAt(tokens, tokens.length - 2) === "and" &&
    t.andGoLeads.some((lead) =>
      lead.every((word, at) => wordAt(tokens, at) === word),
    );
  if (going) tokens = tokens.slice(0, -2);

  let carry: unknown;
  const before = t.hooks.before?.({ splat, tokens, line, kinds, owner });
  if (before && "problem" in before) return hooked(before.problem);
  if (before) {
    tokens = before.tokens ?? tokens;
    carry = before.carry;
  }

  // The endings, from the end of the line in: "with ease-in", then "for N
  // seconds" (a mode's), then "over N seconds" or "slowly".
  const bodyLine = !kinds.includes("event");
  const withTiming = bodyLine ? splitWith(splat, tokens) : null;
  const afterWith = withTiming?.found ? withTiming.rest : tokens;
  const timed = kinds.includes("mode") ? splitFor(t, afterWith) : null;
  const untimed = timed?.found ? timed.rest : afterWith;
  const glide =
    kinds.includes("look") || kinds.includes("step")
      ? splitGlide(t, untimed)
      : null;
  const words = glide?.found ? glide.rest : untimed;
  /** The line's words, as the vocabulary's hooks see them. */
  const hookLine: PhraseHookLine = {
    splat,
    tokens: words,
    line,
    kinds,
    owner,
    carry,
  };

  /**
   * The call the words make, as one of the patterns: undefined when none
   * fits, null when one fits but can't be used (an error was reported).
   */
  const matchWords = (
    words: readonly PhraseToken[],
  ): ScriptCall | null | undefined => {
    // Two words can be written the same way for different owners ("when I
    // get hit" is an enemy's and the hero's): the one this owner can use wins.
    const fitting = t.patterns.find(
      (pattern) =>
        kinds.includes(pattern.word.kind) &&
        scriptWordReads(splat, pattern.word, owner) &&
        matchPattern(splat, t, pattern, words),
    );
    for (const pattern of fitting ? [fitting] : t.patterns) {
      if (!kinds.includes(pattern.word.kind)) continue;
      const matched = matchPattern(splat, t, pattern, words);
      if (!matched) continue;
      const { word } = pattern;
      // A word that is another owner's: say whose it is.
      const wrong = scriptWordWrongTrait(splat, word, owner);
      if (wrong)
        return report(
          whole,
          wrong.message ?? "word.wrong-owner",
          wrongTraitData(
            wrong,
            word.owners?.[wrong.key] ?? [],
            owner,
            line.text,
          ),
        );
      const choice = matched.args.choice;
      const wrongChoice =
        choice === undefined
          ? undefined
          : wrongChoiceTrait(splat, word, choice, owner);
      if (choice !== undefined && wrongChoice)
        return report(
          matched.spans.choice ?? whole,
          "word.choice-wrong-owner",
          {
            own: traitValueName(
              wrongChoice,
              owner.traits[wrongChoice.key] ?? "",
            ),
            choice,
            name: pattern.source.replace(t.slotInPattern, ""),
            allowed: scriptOrList(
              (word.choices ?? []).filter(
                (each) => !wrongChoiceTrait(splat, word, each, owner),
              ),
            ),
          },
        );
      // A name the owner doesn't have ("my pose is windup").
      for (const want of pattern.tokens) {
        const kind = want.type === "slot" ? t.kinds.get(want.kind) : undefined;
        if (want.type !== "slot" || kind?.type !== "name") continue;
        const names = owner.names?.[kind.names] ?? [];
        const also = kind.also ?? [];
        const said = matched.args[want.kind];
        const name = typeof said === "string" ? said : "";
        if (also.includes(name) || names.includes(name)) continue;
        return names.length
          ? report(
              matched.spans[want.kind] ?? whole,
              kind.messages?.unknown ?? "arg.unknown-name",
              { name, allowed: scriptOrList([...names, ...also]) },
            )
          : report(
              matched.spans[want.kind] ?? whole,
              kind.messages?.none ?? "arg.no-names",
            );
      }
      const match: PhraseHookMatch = {
        ...hookLine,
        tokens: words,
        word,
        pattern: pattern.source,
        args: matched.args,
        spans: matched.spans,
        ...(glide?.found && glide.glideSpan ? { over: glide.glideSpan } : {}),
        ...(withTiming?.found && withTiming.withSpan
          ? { timing: withTiming.withSpan }
          : {}),
      };
      // The window's settings are the language's own to check.
      const checked =
        windowWordProblem(splat, match) ?? t.hooks.matched?.(match);
      if (checked && "code" in checked) return hooked(checked);
      const wordId = checked ? checked.word : word.id;
      // "add 2 to my health", "the {Hero}'s coins = 5": only @variables can
      // be set, and a property looks like one. Nothing would happen.
      const set = matched.args.variable;
      const property =
        checked || word.kind !== "remember" || set === undefined
          ? undefined
          : readPropertyVariable(set);
      const def = splat.vocabulary.properties?.find(
        ({ key }) => key === property?.property,
      );
      if (property && !def?.assignable)
        note({
          span: whole,
          code:
            def?.setByStep && property.who === "me"
              ? "property.set-with"
              : "property.not-set",
          data: { shown: scriptPropertyShown(splat, property) },
        });
      if (timed?.found) {
        const phrase = line.text
          .slice(0, (timed.forSpan?.start ?? line.end) - line.start)
          .trimEnd();
        // A banner's "for N seconds" is how long it stays up.
        if (word.kind !== "mode" && !word.forIsSeconds)
          return report(
            timed.forSpan ?? whole,
            "ending.for-once",
            { phrase },
            phrase,
          );
        if (!timed.amount)
          return report(
            timed.forSpan ?? whole,
            "ending.for-needs-seconds",
            { phrase },
            `${phrase} for 2 seconds`,
          );
        if (word.forIsSeconds) {
          matched.args.seconds = Math.min(
            word.forIsSeconds.max,
            Math.max(word.forIsSeconds.min, timed.amount.value),
          );
          matched.spans.seconds = timed.amount.span;
        } else {
          matched.args.forSeconds = timed.amount.value;
          if (timed.amount.to !== undefined)
            matched.args.forSecondsTo = timed.amount.to;
          matched.spans.forSeconds = timed.amount.span;
        }
      }
      const takesTime = word.glides === true || word.timed === true;
      if (glide?.found) {
        const phrase = line.text
          .slice(0, (glide.glideSpan?.start ?? line.end) - line.start)
          .trimEnd();
        if (!takesTime)
          return report(
            glide.glideSpan ?? whole,
            "ending.over-not-timed",
            { phrase },
            phrase,
          );
        if (!glide.seconds)
          return report(
            glide.glideSpan ?? whole,
            "ending.over-needs-seconds",
            { phrase },
            `${phrase} over 2 seconds`,
          );
        matched.args.overSeconds = glide.seconds.value;
        if (glide.seconds.ref)
          matched.args.refs = {
            ...matched.args.refs,
            overSeconds: glide.seconds.ref,
          };
        if (glide.seconds.to !== undefined)
          matched.args.overSecondsTo = glide.seconds.to;
        if (glide.seconds.toRef)
          matched.args.refs = {
            ...matched.args.refs,
            overSecondsTo: glide.seconds.toRef,
          };
        matched.spans.overSeconds = glide.seconds.span;
      }
      if (withTiming?.found) {
        const phrase = line.text
          .slice(0, (withTiming.withSpan?.start ?? line.end) - line.start)
          .trimEnd();
        if (!takesTime)
          return report(
            withTiming.withSpan ?? whole,
            "ending.with-not-timed",
            undefined,
            phrase,
          );
        if (!withTiming.timing)
          return report(
            withTiming.withSpan ?? whole,
            withTiming.error?.code ?? "ending.with-unreadable",
            withTiming.error?.data,
            withTiming.errorSuggestion
              ? `${phrase} with ${withTiming.errorSuggestion}`
              : undefined,
          );
        matched.args.timing = withTiming.timing;
      }
      if (going) matched.args.go = true;
      const ended = t.hooks.ended?.(match);
      if (ended) return hooked(ended);
      const args = clampArgs(
        splat,
        word,
        matched.args,
        matched.spans,
        line.number,
        problems,
      );
      if (!args) return null;
      for (const one of matched.notes) note(one);
      return { word: wordId, args, line: line.number };
    }
    return undefined;
  };

  const matched = matchWords(words);
  if (matched !== undefined) return matched;

  // It didn't match. Forgive a mistake with one reading, or say why.
  const first = t.hooks.unmatched?.("first", hookLine);
  if (first) return hooked(first);
  if (words[0]?.type === "variable" && kinds.includes("remember")) {
    const shown = scriptVariableShown(splat, words[0].value);
    const second = words[1];
    const after = words[2];
    // "@count is at least 3", "@count equals 3": a check, written as a
    // step. "is" sets; a check needs "if".
    const comparing =
      second?.type === "word" &&
      (second.value === "equals" ||
        (second.value === "is" &&
          after?.type === "word" &&
          [
            "at",
            "under",
            "over",
            "below",
            "above",
            "less",
            "more",
            "not",
          ].includes(after.value)));
    if (comparing)
      return report(
        whole,
        "remember.check-needs-if",
        { line: line.text, shown },
        `if ${line.text}`,
      );
    const own = t.hooks.unmatched?.("remember", hookLine);
    if (own) return hooked(own);
    const begun = wordBegun(splat, t, words, owner);
    if (begun?.example !== undefined)
      return report(whole, "remember.like", { example: begun.example });
    return report(whole, "remember.how", { shown }, `${shown} = 0`);
  }
  // A setting said the way other tools say it ("rotate 90").
  const hint = t.hooks.unmatched?.("look", hookLine);
  if (hint) return hooked(hint);
  const wrongValue = kinds.includes("look")
    ? wrongLookValue(splat, words, owner)
    : undefined;
  if (wrongValue)
    return report(
      whole,
      wrongValue.code,
      wrongValue.data,
      wrongValue.word.example,
    );
  // Words that should be in quotes ("say Hello there"). A lone @variable
  // ("say @words") is its value; anything else needs its quotes, so the
  // words are never guessed at. The fix puts them in, as written.
  const unquoted = unquotedWords(splat, words, kinds, owner);
  const own = unquoted
    ? t.hooks.unquoted?.(
        {
          word: unquoted.word,
          text: unquoted.text,
          start: unquoted.start,
          lone: unquoted.lone,
          ...(glide?.found && glide.glideSpan ? { over: glide.glideSpan } : {}),
        },
        hookLine,
      )
    : undefined;
  if (own && "code" in own) return hooked(own);
  if (unquoted && (unquoted.lone || own?.accept)) {
    const span = { start: unquoted.start, end: line.end };
    const args = clampArgs(
      splat,
      unquoted.word,
      { text: unquoted.text },
      { text: span },
      line.number,
      problems,
    );
    if (!args) return null;
    return { word: unquoted.word.id, args, line: line.number };
  }
  if (unquoted) {
    const at = unquoted.start - line.start;
    const lead = line.text.slice(0, at).trimEnd();
    const written = line.text.slice(at).trim();
    return report(
      { start: unquoted.start, end: line.end },
      "text.needs-quotes",
      { verb: unquoted.name.split(" ")[0], lead, written },
      `${lead} "${written}"`,
    );
  }
  // A word one letter off one of ours, when only one fits ("chse the hero").
  // A very long line isn't compared letter by letter with every word.
  const guess = line.text.length <= MAX_GUESSED_LETTERS;
  const fixed = guess ? fixTypos(splat, words, owner) : null;
  if (fixed) {
    const again = matchWords(fixed.tokens);
    if (again !== undefined) {
      if (again) for (const one of fixed.notes) note(one);
      return again;
    }
  }
  const suggestion = guess
    ? closestPhrase(splat, words, kinds, owner)
    : undefined;
  const unknown = tokens.find(
    (token) => token.type === "word" && !t.known.has(token.value),
  );
  if (unknown) {
    const word = line.text.slice(
      unknown.start - line.start,
      unknown.end - line.start,
    );
    problems.push({
      line: line.number,
      start: unknown.start,
      end: unknown.end,
      severity: "error",
      ...meant(splat, "phrase.unknown-word", { word }, suggestion),
      suggestion,
    });
    return null;
  }

  // Known words: perhaps the right phrase with a number or words missing.
  const shape = lineShape(t, words);
  const shaped = t.patterns.find(
    (pattern) =>
      pattern.shape === shape &&
      kinds.includes(pattern.word.kind) &&
      scriptWordFits(splat, pattern.word, owner),
  );
  if (shaped) {
    const { word } = shaped;
    const slot = shaped.tokens.find((token) => token.type === "slot");
    const name = shaped.source.replace(t.slotInPattern, "");
    if (!slot) return report(whole, "phrase.no-number", { name }, word.example);
    return report(
      whole,
      "phrase.needs",
      {
        name,
        needs: needsOf(splat, slot.kind),
        example: quoteExample(word.example),
      },
      word.example,
    );
  }
  // Or an event written where a step goes, or the other way round.
  if (kinds.includes("event") && isStepAfterWhen(splat, tokens))
    return report(whole, "phrase.step-not-when", {
      step: line.text.replace(/^\s*when\s+/i, ""),
    });
  if (!kinds.includes("event") && isEventWithoutWhen(splat, tokens))
    return report(
      whole,
      "phrase.needs-when",
      { line: line.text },
      `when ${line.text}`,
    );
  const last = t.hooks.unmatched?.("last", hookLine);
  if (last) return hooked(last);
  problems.push({
    line: line.number,
    ...whole,
    severity: "error",
    ...meant(splat, "phrase.not-understood", { line: line.text }, suggestion),
    suggestion,
  });
  return null;
}

/**
 * A message that ends "Did you mean …?" when there is a guess: its code
 * (the code with "-meant" after it, then), its data and its words.
 */
function meant(
  splat: SplatScript,
  code: string,
  data: ScriptProblemData,
  suggestion: string | undefined,
): { code: string; data: ScriptProblemData; message: string } {
  const filled = suggestion ? { ...data, suggestion } : data;
  const which = suggestion ? `${code}-meant` : code;
  return { code: which, data: filled, message: splat.message(which, filled) };
}

/**
 * A line like `say hello there`: a phrase that takes words in quotes, with
 * the words written but not quoted.
 */
function unquotedWords(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
  kinds: readonly ScriptWordKind[],
  owner: ScriptOwner,
):
  | {
      word: WordDef;
      name: string;
      suggestion: string;
      text: string;
      start: number;
      /** Just a @variable, as in "say @words": its value, needing no note. */
      lone: boolean;
    }
  | undefined {
  if (tokens.some((token) => token.type === "text")) return undefined;
  const t = tablesOf(splat);
  for (const pattern of t.patterns) {
    if (!kinds.includes(pattern.word.kind)) continue;
    if (!scriptWordFits(splat, pattern.word, owner)) continue;
    // `when "alarm"`: words after "when" are far more often a misspelt
    // event than a message's name without its quotes.
    if (pattern.word.id === "heard") continue;
    const last = pattern.tokens.at(-1);
    if (last?.type !== "slot" || last.kind !== "text") continue;
    const lead = pattern.tokens.slice(0, -1);
    if (tokens.length <= lead.length) continue;
    const fits = lead.every((want, index) => {
      const token = tokens[index];
      return (
        want.type === "word" &&
        token !== undefined &&
        wordMatches(t, want, token)
      );
    });
    if (!fits) continue;
    const name = pattern.source.replace(t.slotInPattern, "");
    const words = tokens
      .slice(lead.length)
      .map((token) => tokenText(splat, token))
      .join(" ");
    const capital = words.charAt(0).toUpperCase() + words.slice(1);
    return {
      word: pattern.word,
      name,
      suggestion: `${name} "${capital}"`,
      text: capital,
      start: tokens[lead.length].start,
      lone:
        tokens.length === lead.length + 1 &&
        tokens[lead.length].type === "variable",
    };
  }
  return undefined;
}

const isComma = (part: PatternToken | PhraseToken | undefined): boolean =>
  part?.type === "word" && part.value === ",";

/**
 * Where a step that takes words in quotes has only a @variable for them, and
 * the step: at the end of the line, "say @words", or before a comma and what
 * follows it, "exit @why, 1". A step that also takes a value there, like
 * "log", isn't one.
 */
export function wordsVariable(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
): { at: number; word: WordDef } | undefined {
  const at = tokens.findIndex((token) => token.type === "variable");
  if (at < 0) return undefined;
  const ends = at === tokens.length - 1;
  if (!ends && !isComma(tokens[at + 1])) return undefined;
  const slots = tablesOf(splat)
    .patterns.filter(
      (pattern) =>
        pattern.word.kind === "step" &&
        (ends
          ? pattern.tokens.length === tokens.length
          : isComma(pattern.tokens[at + 1])) &&
        pattern.tokens
          .slice(0, at)
          .every(
            (want, index) =>
              want.type === "word" &&
              wordMatches(tablesOf(splat), want, tokens[index]!),
          ),
    )
    .flatMap(({ word, tokens: parts }) => {
      const slot = parts[at]!;
      return slot.type === "slot" ? [{ word, kind: slot.kind }] : [];
    });
  return slots[0] && slots.every(({ kind }) => kind === "text")
    ? { at, word: slots[0].word }
    : undefined;
}

/** An example in a message: "say" ones already have quotes in them. */
function quoteExample(example: string): string {
  return example.includes('"') ? example : `"${example}"`;
}

function tokenText(splat: SplatScript, token: PhraseToken): string {
  const shown = (name: string) => scriptVariableShown(splat, name);
  if (token.type === "text") return `"${token.value}"`;
  if (token.type === "number")
    return `${token.value}${token.percent ? "%" : ""}`;
  if (token.type === "variable") return shown(token.value);
  if (token.type === "id")
    return scriptThingShown(token.value, splat.vocabulary.parts?.own);
  if (token.type === "math") return scriptMathShown(token.value, shown);
  if (token.type === "group" || token.type === "result") return "(…)";
  if (token.type === "function")
    return `${token.name}(${token.args
      .map((part) =>
        part
          .map((arg) =>
            arg.type === "number"
              ? `${arg.value}${arg.percent ? "%" : ""}`
              : arg.value,
          )
          .join(" "),
      )
      .join(", ")})`;
  if (token.type === "written") return token.kind === "list" ? "[…]" : "{{…}}";
  return token.value;
}

/**
 * Keeps a number within its limits, warning when it changes it. Shared
 * with the parser's "repeat N times" (`kind` is "times" there).
 */
export function clampAmount(
  splat: SplatScript,
  kind: string,
  value: number,
  { min, max }: ScriptArgLimits,
  line: number,
  span: Span,
  problems: ScriptProblem[],
): number {
  const text = (amount: number) =>
    kind === "times"
      ? `${amount} ${amount === 1 ? "time" : "times"}`
      : amountText(splat, kind, amount);
  const warn = (code: string, data: ScriptProblemData) =>
    problems.push({
      line,
      ...span,
      severity: "warning",
      code,
      data,
      message: splat.message(code, data),
    });
  // Coins, lives and repeats come in whole numbers.
  if (
    tablesOf(splat).wholeKinds.has(kind) &&
    !Number.isInteger(value) &&
    Number.isFinite(value)
  ) {
    const whole = Math.round(value);
    warn("amount.not-whole", { value: text(value), whole: text(whole) });
    value = whole;
  }
  if (value > max) {
    // A number too long to write back ("Infinity", "1e+30") isn't.
    if (Number.isSafeInteger(Math.trunc(value)))
      warn("amount.a-lot", { value: text(value), max: text(max) });
    else warn("amount.too-big", { max: text(max) });
    return max;
  }
  if (value < min) {
    warn(kind === "seconds" ? "amount.too-short" : "amount.too-few", {
      value: text(value),
      min: text(min),
    });
    return min;
  }
  return value;
}

/** Keeps a phrase's numbers and words within their limits. */
function clampArgs(
  splat: SplatScript,
  word: WordDef,
  args: ScriptArgs,
  spans: ArgSpans,
  line: number,
  problems: ScriptProblem[],
): ScriptArgs | null {
  const t = tablesOf(splat);
  const result: ScriptArgs = { ...args };
  const nowhere = { start: 0, end: 0 };
  const say = (
    severity: "error" | "warning",
    span: Span | undefined,
    code: string,
    data?: ScriptProblemData,
  ) =>
    problems.push({
      line,
      ...(span ?? nowhere),
      severity,
      code,
      ...(data ? { data } : {}),
      message: splat.message(code, data),
    });
  for (const kind of t.numberKinds) {
    const value = args[kind];
    if (typeof value !== "number") continue;
    result[kind] = clampAmount(
      splat,
      kind,
      value,
      scriptArgLimits(splat, word, kind),
      line,
      spans[kind] ?? nowhere,
      problems,
    );
  }
  if (args.forSeconds !== undefined)
    result.forSeconds = clampAmount(
      splat,
      "seconds",
      args.forSeconds,
      SCRIPT_MODE_FOR_LIMITS,
      line,
      spans.forSeconds ?? nowhere,
      problems,
    );
  // "over @seconds seconds": the @variable is read when it runs, so there's
  // no number to check yet.
  if (args.overSeconds !== undefined && !args.refs?.overSeconds)
    result.overSeconds = clampAmount(
      splat,
      "seconds",
      args.overSeconds,
      word.overLimits ?? SCRIPT_GLIDE_LIMITS,
      line,
      spans.overSeconds ?? nowhere,
      problems,
    );
  // A range's top: within the same limits, and above its bottom. A range
  // of one time ("2 to 2 seconds") is just that time.
  const ranges = [
    ["seconds", "secondsTo", scriptArgLimits(splat, word, "seconds")],
    ["forSeconds", "forSecondsTo", SCRIPT_MODE_FOR_LIMITS],
    ["overSeconds", "overSecondsTo", SCRIPT_GLIDE_LIMITS],
  ] as const;
  for (const [from, to, limits] of ranges) {
    const top = args[to];
    // A time from a @variable is read when it runs: no number to check yet.
    const refs: Partial<Record<string, unknown>> = args.refs ?? {};
    if (top === undefined || refs[from] || refs[to]) continue;
    const bottom = result[from];
    const clamped = clampAmount(
      splat,
      "seconds",
      top,
      limits,
      line,
      spans[from] ?? nowhere,
      problems,
    );
    if (bottom === undefined || clamped === bottom) delete result[to];
    else if (clamped < bottom) {
      result[from] = clamped;
      result[to] = bottom;
    } else result[to] = clamped;
  }
  // Yes, no and nothing aren't numbers to add.
  if (
    (word.id === "goes_up_by" || word.id === "goes_down_by") &&
    (typeof args.value === "boolean" || args.value === NOTHING)
  ) {
    say("error", spans.value, "value.needs-number", {
      words: word.id === "goes_up_by" ? "goes up by" : "goes down by",
      value: scriptValueWritten(args.value),
      example: word.example,
    });
    return null;
  }
  if (typeof args.value === "number")
    result.value = clampAmount(
      splat,
      "value",
      args.value,
      scriptArgLimits(splat, word, "value"),
      line,
      spans.value ?? nowhere,
      problems,
    );
  else if (
    typeof args.value === "string" &&
    args.value.length > SCRIPT_VALUE_MAX_LETTERS
  ) {
    result.value = args.value.slice(0, SCRIPT_VALUE_MAX_LETTERS).trimEnd();
    say("warning", spans.value, "value.too-long", {
      max: SCRIPT_VALUE_MAX_LETTERS,
    });
  }
  if (args.listOfUnknown !== undefined) {
    say("error", spans.value, "list.unknown-kind", {
      kind: args.listOfUnknown,
      kinds: [...t.listOf.keys()].join(", ").replace(/, (?=[^,]*$)/, " or "),
    });
    return null;
  }
  if (args.recordOf !== undefined) {
    say("error", spans.value, "record.no-kind");
    return null;
  }
  if (args.answersFrom !== undefined && args.answers) {
    say("error", spans.answers, "answers.list-alone", {
      variable: args.answersFrom,
    });
    return null;
  }
  // A written value longer than the line lets it be (a typed answer's
  // default). One in a @variable is cut when it runs.
  if (word.valueLetters && typeof result.value === "string") {
    const letters = args.refs?.count
      ? undefined
      : (result.count ?? args.count ?? word.valueLetters.usual);
    const written = Array.from(result.value);
    if (letters !== undefined && written.length > letters) {
      result.value = written.slice(0, letters).join("").trimEnd();
      say("warning", spans.value, word.valueLetters.message, {
        letters,
        value: result.value,
      });
    }
  }
  if (args.answers) {
    const { min, max } = scriptArgLimits(splat, word, "answers");
    if (args.answers.length < min) {
      say("error", spans.answers, "answers.too-few", { min });
      return null;
    }
    if (args.answers.some((answer) => !answer.trim())) {
      say("error", spans.answers, "answers.empty");
      return null;
    }
    if (args.answers.length > max) {
      result.answers = args.answers.slice(0, max);
      if (args.answerValues)
        result.answerValues = args.answerValues.slice(0, max);
      say("warning", spans.answers, "answers.too-many", { max });
    }
    if (
      (result.answers ?? []).some(
        (answer) => answer.length > SCRIPT_ANSWER_MAX_LETTERS,
      )
    ) {
      result.answers = (result.answers ?? []).map((answer) =>
        answer.slice(0, SCRIPT_ANSWER_MAX_LETTERS).trimEnd(),
      );
      if (result.answerValues)
        result.answerValues = result.answerValues.map((value) =>
          typeof value === "string"
            ? value.slice(0, SCRIPT_ANSWER_MAX_LETTERS).trimEnd()
            : value,
        );
      say("warning", spans.answers, "answers.too-long", {
        max: SCRIPT_ANSWER_MAX_LETTERS,
      });
    }
  }
  if (args.text !== undefined) {
    const { max } = scriptArgLimits(splat, word, "text");
    if (!args.text) {
      say("error", spans.text, "text.empty", { example: word.example });
      return null;
    }
    if (args.text.length > max) {
      result.text = args.text.slice(0, max).trimEnd();
      say("warning", spans.text, "text.too-long", { max });
    }
  }
  return result;
}
