/**
 * Splits a Splat Script into tokens: words, numbers, words in quotes,
 * @variables, functions like "cubic-bezier(0.5, 0, 1, 1)", math like
 * "(2 + 2) / 2", and the end of each line. Capitals, curly quotes and
 * punctuation like : { } , ! are smoothed away here, so the parser never
 * sees them (commas count only inside a function, and between values: see
 * foldScriptMath), and a "#" starts a comment that runs to the end of the
 * line.
 */
import { cleanScriptThing, scriptIdKey, scriptThingShown } from "./ids";
import type { SplatScript } from "./language";
import { foldScriptMath, type ScriptMath, scriptMathShown } from "./math";
import {
  pathVariable,
  prefixedVariable,
  readPathVariable,
  type ScriptPathStep,
  variableBase,
} from "./paths";
import type { ScriptProblemData } from "./problems";
import type {
  FunctionArg,
  ScriptLexProblem,
  ScriptRawToken,
  ScriptWrittenPart,
  ScriptSymbolToken,
  ScriptToken,
  StrictScriptLexProblem,
  StrictScriptOperator,
  StrictScriptToken,
} from "./tokens";
import type { PartsDef, PropertyDef, MessageValueDef } from "./vocabulary";

/**
 * Words that come before a value, so a "(" stuck to one opens math, not a
 * function: "@x is(2 + 2)".
 */
const BEFORE_VALUE = new Set([
  "gets",
  "is",
  "with",
  "and",
  "by",
  "to",
  "from",
  "back",
  "at",
  "equals",
  "if",
  "not",
  "or",
]);

const SYMBOLS: Record<string, ScriptSymbolToken["value"]> = {
  "+": "+",
  "-": "-",
  "*": "*",
  "×": "*",
  "/": "/",
  "÷": "/",
  "(": "(",
  ")": ")",
  ",": ",",
};

/** The timings written with brackets (see timing.ts). */
const TIMING_FUNCTIONS = new Set(["cubic-bezier", "linear", "steps"]);

/** A word, with hyphens inside it ("ease-in-out", "jump-start"). */
const WORD = /^[a-z][a-z']*(?:-[a-z][a-z']*)*/i;

export type ScriptLexed = {
  tokens: ScriptToken[];
  problems: ScriptLexProblem[];
  /** Each line as written, curly quotes made straight, for messages. */
  lines: string[];
  /**
   * The IDs inside properties ("{Door}" in "my distance to {Door}"),
   * which are one variable token in `tokens`: so they're still checked.
   */
  placeIds: ScriptToken[];
};

/** Words that mean the same as another, so either can be written. */
const SAME_WORDS = new Map([
  ["whenever", "when"],
  ["towards", "toward"],
]);

/**
 * Names every JavaScript object already answers to: a @variable can't have
 * one, so no store of them ever hands back something that isn't a value.
 */
const RESERVED_VARIABLES = new Set(["constructor", "__proto__"]);

/** The most letters a @variable's name can have. */
export const SCRIPT_VARIABLE_MAX = 60;

/**
 * A plain "@" in quoted words, written `\@`: it stands in the words until
 * they're shown, so filling in @variables passes it by (see scriptWords).
 */
export const SCRIPT_PLAIN_AT = "\uE000";

/**
 * In front of a plain "shared" in quoted words, written `\shared`: so
 * "shared @x" there isn't read as the shared @x (see scriptWords).
 */
export const SCRIPT_PLAIN_WORD = "\uE001";

/**
 * A plain "(" in quoted words, written `\(`: one that never starts code,
 * even with "@" or "{" after it (see SCRIPT_RESULT_MARK, scriptWords).
 */
export const SCRIPT_PLAIN_BRACKET = "\uE002";

/**
 * Code in brackets in quoted words, "Hi (@name then upper case)": the
 * parser runs it before the line, and leaves this mark, the answer's place
 * and the mark again, where it was; filling in the words puts the answer
 * there.
 */
export const SCRIPT_RESULT_MARK = "\uE003";

/**
 * A variable's name for "shared @x": always the game's @x, never a
 * script's own.
 */
export const SHARED_VARIABLE = "shared:";

/**
 * A variable's name for another script's own @x, written "{Guard} @blocks"
 * or "{Guard}'s @blocks": THEIR_VARIABLE, the ID as written, THEIR_SPLIT,
 * then the name.
 */
export const THEIR_VARIABLE = "their:";
const THEIR_SPLIT = "\uE003";

/** The variable's name for `{id} @name`. */
export function theirVariable(id: string, name: string): string {
  return `${THEIR_VARIABLE}${id}${THEIR_SPLIT}${name}`;
}

/** Whose @variable a name is, for `{Guard} @blocks`: the ID as written, and the name. */
export function readTheirVariable(
  name: string,
): { id: string; name: string } | undefined {
  if (!name.startsWith(THEIR_VARIABLE)) return undefined;
  const split = name.indexOf(THEIR_SPLIT);
  if (split < 0) return undefined;
  return {
    id: name.slice(THEIR_VARIABLE.length, split),
    name: name.slice(split + THEIR_SPLIT.length),
  };
}

/**
 * What a message brought, read inside its rule: `message @count` (a
 * value given by name), `message 2 value` or `message 2nd value` (by
 * number), and what it knows without being given it, `sender name`,
 * `sender id`, and whatever the game's vocabulary adds (`message row`,
 * `message power-up`). Each is one variable: MESSAGE_VARIABLE then "count",
 * "#2", or MESSAGE_OWN and the thing (".name", ".power-up"), so `sender
 * name` and a value named @name stay apart.
 */
export const MESSAGE_VARIABLE = "message:";

/** In front of a known thing's name in its variable. */
const MESSAGE_OWN = ".";

/** `{sender}` as scriptIdKey gives it: the sender of a message. */
export const SENDER_ID_KEY = "sender";

/**
 * `{message target}` as scriptIdKey gives it: the one thing a rule
 * happened at, among those that share its script.
 */
export const MESSAGE_TARGET_KEY = "message target";

/** `{Family}` as scriptIdKey gives it: the family a script's thing is in. */
export const FAMILY_ID_KEY = "family";

/** `{Siblings}` as scriptIdKey gives it: the others in that family. */
export const SIBLINGS_ID_KEY = "siblings";

/**
 * The IDs that mean the same in every script, so no thing can have one:
 * `{me}` is the fifth, with a message of its own.
 */
export const SCRIPT_TAKEN_IDS: ReadonlySet<string> = new Set([
  SENDER_ID_KEY,
  MESSAGE_TARGET_KEY,
  FAMILY_ID_KEY,
  SIBLINGS_ID_KEY,
]);

/** What every message knows of who sent it: `sender name`, `sender id`. */
const SENDER_BUILT_INS: readonly MessageValueDef[] = [
  { key: "name", words: ["name"] },
  { key: "id", words: ["id"] },
];

/** The known things that are written after "sender", not after "message". */
export const SENDER_OWN: ReadonlySet<string> = new Set(
  SENDER_BUILT_INS.map((value) => value.key),
);

/** The word a known thing is written after: `sender name`, `message row`. */
function messageLead(own: string): "sender" | "message" {
  return SENDER_OWN.has(own) ? "sender" : "message";
}

/**
 * Everything a message can know without being given it: its sender's name
 * and ID, then what the game's vocabulary adds.
 */
export function scriptMessageValues(
  splat: SplatScript,
): readonly MessageValueDef[] {
  return tablesOf(splat).messageValues;
}

/**
 * What a message brought as it is written in words in quotes and in math,
 * as a regex's source: `message @count`, `message 2nd value`,
 * `message power-up`, `sender name`. messageWrittenRead says which it found.
 * `\message` and `\sender` are plain words, and are passed by.
 */
export function messageWrittenSource(splat: SplatScript): string {
  const own = (sender: boolean) =>
    scriptMessageValues(splat)
      .filter((value) => SENDER_OWN.has(value.key) === sender)
      .map((value) => value.words.join("[- ]"))
      .join("|");
  // With no known thing of the message's, a group that never matches.
  const brought = own(false) || "(?!)";
  // (Not after the mark the lexer leaves for a backslash before the word.)
  return String.raw`(?<!\uE001)\b(?:message\s+(?:@([a-z0-9_]+)|(\d+)(?:st|nd|rd|th)?\s+value\b|(${brought})\b)|sender\s+(${own(true)})\b)`;
}

/** The read name ("count", "#2", ".name") of a match of messageWrittenSource. */
export function messageWrittenRead(
  splat: SplatScript,
  match: RegExpMatchArray,
): string {
  if (match[1] !== undefined) return match[1];
  if (match[2] !== undefined) return `#${match[2]}`;
  return messageOwnRead(splat, (match[3] ?? match[4])!) ?? "";
}

/** A known thing as written after "message" or "sender" ("power up"): its read name. */
export function messageOwnRead(
  splat: SplatScript,
  written: string,
): string | undefined {
  const words = written.toLowerCase().split(/[- ]+/).join(" ");
  const value = scriptMessageValues(splat).find(
    (each) => each.words.join(" ") === words,
  );
  return value ? MESSAGE_OWN + value.key : undefined;
}

/** The known thing ("name", "power-up") a message's value is, if it's one. */
export function messageOwnOf(read: string): string | undefined {
  return read.startsWith(MESSAGE_OWN)
    ? read.slice(MESSAGE_OWN.length)
    : undefined;
}

/** What a variable is when it is a known thing a message brings (`message power-up`). */
export function messageValueOf(
  splat: SplatScript,
  variable: string,
): MessageValueDef | undefined {
  const read = readMessageVariable(variable);
  const thing = read === undefined ? undefined : messageOwnOf(read);
  return thing === undefined
    ? undefined
    : scriptMessageValues(splat).find((value) => value.key === thing);
}

/** The shortcuts "1st" to "5th"; past that it's "message 7 value". */
const MESSAGE_ORDINALS: ReadonlyMap<number, string> = new Map([
  [1, "st"],
  [2, "nd"],
  [3, "rd"],
  [4, "th"],
  [5, "th"],
]);

/** The name ("count", "#2", ".name") of what a message brought, if `name` is one. */
export function readMessageVariable(name: string): string | undefined {
  return name.startsWith(MESSAGE_VARIABLE)
    ? name.slice(MESSAGE_VARIABLE.length)
    : undefined;
}

/** How it is written: "message @count", "message 2nd value", "sender name". */
export function messageVariableShown(name: string): string {
  if (name.startsWith("#")) {
    const number = Number(name.slice(1));
    const ordinal = MESSAGE_ORDINALS.get(number);
    return `message ${number}${ordinal ?? ""} value`;
  }
  const own = messageOwnOf(name);
  return own !== undefined ? `${messageLead(own)} ${own}` : `message @${name}`;
}

/**
 * Joins a property led in by a word ("settings speed", "settings rest
 * between presses") into one value: the script's own. The longest name
 * that fits wins, so "settings belt speed" is the belt's.
 */
function joinLedProperties(tokens: ScriptRawToken[], tables: LexerTables) {
  if (!tables.led.size) return;
  // At the start of a line the leading word isn't a value.
  for (let at = 1; at < tokens.length; at += 1) {
    const token = tokens[at];
    const led = token.type === "word" ? tables.led.get(token.value) : undefined;
    if (!led) continue;
    const property = led.find((each) =>
      each.words.every((word, index) => {
        const next = tokens[at + 1 + index];
        return next?.type === "word" && next.value === word;
      }),
    );
    if (!property) continue;
    const last = at + property.words.length;
    tokens.splice(at, last - at + 1, {
      type: "variable",
      value: propertyVariable({ property: property.key, who: "me" }),
      line: token.line,
      start: token.start,
      end: tokens[last]!.end,
    });
  }
}

/**
 * Joins "message @count", "message 1st value", "sender name" and the like
 * into one variable.
 */
function joinMessage(tokens: ScriptRawToken[], tables: LexerTables) {
  // Never at the start of a line: a value doesn't start one.
  for (let at = 1; at < tokens.length; at += 1) {
    const token = tokens[at];
    if (
      token.type !== "word" ||
      (token.value !== "message" && token.value !== "sender")
    )
      continue;
    const lead = token.value;
    const next = tokens[at + 1];
    let name: string | undefined;
    let last = at + 1;
    if (
      lead === "message" &&
      next?.type === "variable" &&
      !variableBase(next.value).includes(":")
    )
      name = next.value;
    else if (next?.type === "word") {
      // "message power-up" (one word) or "message power up" (two).
      for (const { key, words } of tables.messageValues) {
        if (messageLead(key) !== lead) continue;
        if (next.value === words.join("-")) {
          name = MESSAGE_OWN + key;
          break;
        }
        const said = words.every((word, index) => {
          const token = tokens[at + 1 + index];
          return token?.type === "word" && token.value === word;
        });
        if (!said) continue;
        name = MESSAGE_OWN + key;
        last = at + words.length;
        break;
      }
    } else if (
      lead === "message" &&
      next?.type === "number" &&
      Number.isInteger(next.value) &&
      next.value >= 1 &&
      !next.percent
    ) {
      // "2nd value": the ending is stuck to the number.
      const ending = tokens[at + 2];
      const valueAt =
        ending?.type === "word" &&
        ending.start === next.end &&
        MESSAGE_ORDINALS.get(next.value) === ending.value
          ? at + 3
          : at + 2;
      const value = tokens[valueAt];
      if (value?.type === "word" && value.value === "value") {
        name = `#${next.value}`;
        last = valueAt;
      }
    }
    if (name === undefined) continue;
    tokens.splice(at, last - at + 1, {
      type: "variable",
      value: prefixedVariable(MESSAGE_VARIABLE, name),
      line: token.line,
      start: token.start,
      end: tokens[last]!.end,
    });
  }
}

/**
 * Another's @variable in words in quotes: "{Guard} @blocks" or
 * "{Guard}'s @blocks". Group 1 is the ID, group 2 the name.
 */
export const THEIR_VARIABLE_IN_WORDS =
  /\{([^{}\n]+)\}(?:'s)?[ \t]*@([a-z0-9_]+)/gi;

/**
 * Who a property is about: the script's own ("me"), an entity named by
 * its plain word ("hero" for "the hero's row"), or the thing with this
 * ID, as written.
 */
export type ScriptWho<Named extends string = string> =
  "me" | Named | { id: string };

/**
 * A property read as a value: "my row", "the hero's column", "{Guard}'s
 * weapon", "my distance to {Door}". `property` is its key in the
 * vocabulary; `to` is the second thing, for one measured between two.
 */
export type ScriptPropertyValue = {
  property: string;
  who: ScriptWho;
  to?: ScriptWho;
};

/**
 * A property's name, so checks, math and "is" read it as they read a
 * @variable: PROPERTY_VARIABLE and its key, then who (and to whom), parted
 * by THEIR_SPLIT. Nothing stores one: the runner works it out each time.
 * (The mark says "place" because the first properties were places.)
 */
export const PROPERTY_VARIABLE = "place:";

function whoKey(who: ScriptWho): string {
  return typeof who === "string" ? who : `{${who.id}}`;
}

function readWho(key: string | undefined): ScriptWho | undefined {
  if (!key) return undefined;
  if (key.length > 2 && key.startsWith("{") && key.endsWith("}"))
    return { id: key.slice(1, -1) };
  return key.includes("{") || key.includes("}") ? undefined : key;
}

/** The variable's name for a property. */
export function propertyVariable(value: ScriptPropertyValue): string {
  return [
    PROPERTY_VARIABLE + value.property,
    whoKey(value.who),
    ...(value.to ? [whoKey(value.to)] : []),
  ].join(THEIR_SPLIT);
}

/** The property a variable's name is, for "my row" and the like. */
export function readPropertyVariable(
  name: string,
): ScriptPropertyValue | undefined {
  if (!name.startsWith(PROPERTY_VARIABLE)) return undefined;
  const [property, who, to] = name
    .slice(PROPERTY_VARIABLE.length)
    .split(THEIR_SPLIT);
  const whom = readWho(who);
  if (!property || !whom) return undefined;
  const toWhom = readWho(to);
  return { property, who: whom, ...(toWhom ? { to: toWhom } : {}) };
}

/** An entity named by its plain word, as kids write it: "{Hero}". */
function entityShown(splat: SplatScript, word: string): string {
  return `{${tablesOf(splat).idOfWord.get(word) ?? word}}`;
}

/** Whose, as kids write it: "my", "{Hero}'s", "{Guard}'s". */
function whoseShown(splat: SplatScript, who: ScriptWho): string {
  return who === "me"
    ? "my"
    : typeof who === "string"
      ? `${entityShown(splat, who)}'s`
      : `{${who.id}}'s`;
}

/** Who, as kids write it: "me", "{Hero}", "{Door}". */
export function scriptWhoShown(splat: SplatScript, who: ScriptWho): string {
  return who === "me"
    ? "me"
    : typeof who === "string"
      ? entityShown(splat, who)
      : `{${who.id}}`;
}

/** A property as kids write it: "my row", "my distance to {Door}". */
export function scriptPropertyShown(
  splat: SplatScript,
  value: ScriptPropertyValue,
): string {
  const property = tablesOf(splat).properties.get(value.property);
  const words = property?.words.join(" ") ?? value.property;
  if (property?.of && "lead" in property.of)
    return `${property.of.lead} ${words}`;
  if (property?.of && "entity" in property.of)
    return `${scriptWhoShown(splat, value.who)} ${words}`;
  const whose = `${whoseShown(splat, value.who)} ${words}`;
  return value.to
    ? `${whose} ${property?.to?.[0] ?? "to"} ${scriptWhoShown(splat, value.to)}`
    : whose;
}

/**
 * Who an ID names in a property: an entity with a plain word of its own
 * (`{Hero}` is "hero"), anything else the thing with that ID.
 */
export function scriptWhoOfId(splat: SplatScript, id: string): ScriptWho {
  return tablesOf(splat).wordOfId.get(scriptIdKey(id)) ?? { id };
}

/** Whether two name the same one ("{Door}" and "{door}"). */
export function sameScriptWho(a: ScriptWho, b: ScriptWho): boolean {
  if (typeof a === "string" || typeof b === "string") return a === b;
  return scriptIdKey(a.id) === scriptIdKey(b.id);
}

/**
 * A @variable as kids write it: "@x", "shared @x", "{Guard} @x", or a
 * property, "my row".
 */
export function scriptVariableShown(splat: SplatScript, name: string): string {
  const path = readPathVariable(name);
  if (path)
    return [
      scriptVariableShown(splat, path.base),
      ...path.steps.map((step) => pathStepShown(splat, step)),
    ].join(".");
  const property = readPropertyVariable(name);
  if (property) return scriptPropertyShown(splat, property);
  const theirs = readTheirVariable(name);
  if (theirs) return `{${theirs.id}} @${theirs.name}`;
  const fromMessage = readMessageVariable(name);
  if (fromMessage !== undefined) return messageVariableShown(fromMessage);
  return name.startsWith(SHARED_VARIABLE)
    ? `shared @${name.slice(SHARED_VARIABLE.length)}`
    : `@${name}`;
}

/** One step of a path as it is written: Baker, "Mill door", 2, @who, (@n + 1). */
function pathStepShown(splat: SplatScript, step: ScriptPathStep): string {
  if (typeof step === "number") return String(step);
  if (typeof step === "string")
    return PLAIN_NAME.test(step) ? step : JSON.stringify(step);
  const shown = (name: string) => scriptVariableShown(splat, name);
  if ("math" in step) return `(${scriptMathShown(step, shown)})`;
  return /^@\w+$/.test(shown(step.variable))
    ? shown(step.variable)
    : `(${shown(step.variable)})`;
}

/** A name a path can have with no quotes: not one that is only digits. */
const PLAIN_NAME = /^(?!\d+$)[a-z0-9_]+$/i;

/** One piece of a path as written, and where it ends. */
type PathPiece =
  | { end: number; name: string }
  | { end: number; variable: string }
  | { end: number; text: string }
  /** What is in its round brackets, from `from` to `to`. */
  | { end: number; from: number; to: number };

/** The piece of a path after the "." at `dot`, if there is one. */
function pathPiece(line: string, dot: number): PathPiece | undefined {
  const at = dot + 1;
  const word = /^(@?)([a-z0-9_]+)/i.exec(line.slice(at));
  if (word)
    return {
      end: at + word[0].length,
      ...(word[1] ? { variable: word[2]! } : { name: word[2]! }),
    };
  if (line[at] === '"') {
    const close = closingQuote(line, at);
    return close < 0
      ? undefined
      : { end: close + 1, text: unescapeWords(line.slice(at + 1, close)) };
  }
  if (line[at] !== "(") return undefined;
  let depth = 0;
  for (let index = at; index < line.length; index += 1) {
    if (line[index] === '"') {
      const close = closingQuote(line, index);
      if (close < 0) return undefined;
      index = close;
    } else if (line[index] === "(") depth += 1;
    else if (line[index] === ")") {
      depth -= 1;
      if (depth === 0) return { end: index + 1, from: at + 1, to: index };
    }
  }
  return undefined;
}

/** What the lexer works out from a vocabulary, once. */
type LexerTables = {
  /** A "my" line that sets settings: a comma on it parts them. */
  settingsLine: RegExp;
  /** The plain words that name an entity: "hero". */
  whoWords: ReadonlySet<string>;
  /** An entity's ID, as scriptIdKey gives it, to its plain word. */
  wordOfId: ReadonlyMap<string, string>;
  /** An entity's plain word to its ID as written: "Hero". */
  idOfWord: ReadonlyMap<string, string>;
  /** The properties that are someone's, longest name first. */
  owned: readonly PropertyDef[];
  /** The first word of each of them: a line with none has nothing to join. */
  ownedStarts: ReadonlySet<string>;
  /** The properties led in by a word, by that word, longest name first. */
  led: ReadonlyMap<string, readonly PropertyDef[]>;
  /** Every property, by its key. */
  properties: ReadonlyMap<string, PropertyDef>;
  /** Lines where a property's words are a step's. */
  steps: readonly PropertyStep[];
  messageValues: readonly MessageValueDef[];
  parts: PartsDef | undefined;
};

/** A property step with each of its words as the list of what it can be. */
type PropertyStep = { words: readonly (readonly string[])[]; whole: boolean };

function tablesOf(splat: SplatScript): LexerTables {
  return splat.kept("lexer", () => {
    const { vocabulary } = splat;
    const entities = vocabulary.entities ?? [];
    const named = entities.filter((entity) => entity.word !== undefined);
    const properties = vocabulary.properties ?? [];
    const longestFirst = (list: readonly PropertyDef[]) =>
      [...list].sort((a, b) => b.words.length - a.words.length);
    const owned = longestFirst(
      properties.filter((property) => !(property.of && "lead" in property.of)),
    );
    const led = new Map<string, PropertyDef[]>();
    for (const property of properties)
      if (property.of && "lead" in property.of)
        led.set(property.of.lead, [
          ...(led.get(property.of.lead) ?? []),
          property,
        ]);
    for (const [lead, list] of led) led.set(lead, longestFirst(list));
    // "my row is …" gives a value, whose math may have commas: not a
    // settings line.
    const assigned = [
      ...new Set(
        owned
          .filter((property) => property.assignable)
          .map((property) => property.words[0]!),
      ),
    ];
    return {
      settingsLine: new RegExp(
        assigned.length
          ? `^\\s*my\\b(?!\\s+(?:${assigned.join("|")})\\b)`
          : "^\\s*my\\b",
        "i",
      ),
      whoWords: new Set(named.map((entity) => entity.word!)),
      wordOfId: new Map(
        named.map((entity) => [scriptIdKey(entity.id), entity.word!]),
      ),
      idOfWord: new Map(named.map((entity) => [entity.word!, entity.id])),
      owned,
      ownedStarts: new Set(owned.map((property) => property.words[0]!)),
      led,
      properties: new Map(
        properties.map((property) => [property.key, property]),
      ),
      steps: (vocabulary.propertySteps ?? []).map((step) => ({
        words: step.words.map((word) =>
          typeof word === "string" ? [word] : word,
        ),
        whole: step.line === "is",
      })),
      messageValues: [...SENDER_BUILT_INS, ...(vocabulary.messageValues ?? [])],
      parts: vocabulary.parts,
    };
  });
}

/** A problem's words and what they were filled in with, by its code. */
function said(
  splat: SplatScript,
  code: string,
  data?: ScriptProblemData,
): Pick<ScriptLexProblem, "code" | "data" | "message"> {
  return {
    code,
    ...(data ? { data } : {}),
    message: splat.message(code, data),
  };
}

/** Words in quotes as shown: a plain "@" put back (see SCRIPT_PLAIN_AT). */
export function scriptWords(text: string): string {
  return text.includes(SCRIPT_PLAIN_AT) ||
    text.includes(SCRIPT_PLAIN_WORD) ||
    text.includes(SCRIPT_PLAIN_BRACKET)
    ? text
        .replaceAll(SCRIPT_PLAIN_AT, "@")
        .replaceAll(SCRIPT_PLAIN_WORD, "")
        .replaceAll(SCRIPT_PLAIN_BRACKET, "(")
    : text;
}

/**
 * Where a "#" comment starts on a line, outside quotes, or -1. The line is
 * read by itself: for one that words over several lines go on over, hide
 * them first (scriptMaskedLines).
 */
export function commentStart(line: string): number {
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === "#") return index;
    if (line[index] !== '"') continue;
    // Inside quotes, a "\" keeps the character after it ("\"" is a quote).
    const end = quoteEnd(line, index);
    if (end < 0) return -1;
    index = end - 1;
  }
  return -1;
}

/**
 * Where the words in quotes that open at `open` end on their line, just
 * past their closing mark: `"` for plain ones and `"""` for words that can
 * go over several lines. -1 when they don't close on it.
 */
function quoteEnd(line: string, open: number): number {
  if (line.startsWith(LONG_QUOTE, open))
    return longQuoteEnd(line, open + LONG_QUOTE.length);
  const close = closingQuote(line, open);
  return close < 0 ? -1 : close + 1;
}

/**
 * A line cut into its parts in quotes and out of them, in order, as the
 * reader sees them: inside quotes, a "\" keeps the character after it, so
 * `\"` doesn't end the words. Each quoted part keeps its quote marks; one
 * never closed runs to the end of the line. Words between `"""` marks are
 * one part, whatever quote marks are in them.
 */
export function scriptQuotedParts(
  line: string,
): { quoted: boolean; text: string }[] {
  const parts: { quoted: boolean; text: string }[] = [];
  let from = 0;
  let index = 0;
  while (index < line.length) {
    if (line[index] !== '"') {
      index += 1;
      continue;
    }
    if (index > from)
      parts.push({ quoted: false, text: line.slice(from, index) });
    const close = quoteEnd(line, index);
    const end = close < 0 ? line.length : close;
    parts.push({ quoted: true, text: line.slice(index, end) });
    from = index = end;
  }
  if (from < line.length) parts.push({ quoted: false, text: line.slice(from) });
  return parts;
}

/**
 * For each of a step's lines that words over several lines go on over: how
 * far in the least of those words' lines starts. The others are undefined.
 * A step that is laid out again moves such lines by the same number of
 * spaces, so the words say what they said.
 */
export function scriptLongQuoteIndents(
  lines: readonly string[],
  quotes = scriptLongQuotes(lines),
): (number | undefined)[] {
  const indents: (number | undefined)[] = lines.map(() => undefined);
  let over: number[] = [];
  const settle = () => {
    const least = Math.min(
      ...over
        .filter((at) => lines[at]!.trim() !== "")
        .map((at) => lines[at]!.length - lines[at]!.trimStart().length),
    );
    for (const at of over) indents[at] = Number.isFinite(least) ? least : 0;
    over = [];
  };
  lines.forEach((_, at) => {
    const first = quotes[at]![0];
    if (first?.opens !== false) return;
    over.push(at);
    if (first.closes) settle();
  });
  if (over.length) settle();
  return indents;
}

/**
 * Where the quote closing words that open at `open` is: the next '"' that
 * isn't written `\"`. -1 when there's none.
 */
function closingQuote(text: string, open: number): number {
  for (let index = open + 1; index < text.length; index += 1) {
    if (text[index] === "\\") index += 1;
    else if (text[index] === '"') return index;
  }
  return -1;
}

/** The mark that opens and closes words over several lines. */
const LONG_QUOTE = '"""';

/**
 * Where words over several lines end on a line they are open on from
 * `from`: just past their closing mark, or -1 when they go on over the
 * line's end. More than three quote marks close them with the last three,
 * so the words can end in one: `"""She said "hi""""`.
 */
function longQuoteEnd(text: string, from: number): number {
  for (let index = from; index < text.length; index += 1) {
    if (text[index] === "\\") index += 1;
    else if (text.startsWith(LONG_QUOTE, index)) {
      let end = index + LONG_QUOTE.length;
      while (text[end] === '"') end += 1;
      return end;
    }
  }
  return -1;
}

/**
 * Words between `"""` marks, which can go over several lines, on one of the
 * lines they are on.
 */
export type ScriptLongQuote = {
  /** Where they start on this line: their opening mark, or 0 on a later line. */
  start: number;
  /** Where they end on it: past their closing mark, or the line's end. */
  end: number;
  /** Their opening mark is on this line. */
  opens: boolean;
  /** Their closing mark is on this line. */
  closes: boolean;
  /**
   * On the line with the opening mark: what is written between the marks, a
   * part for each line, and whether a closing mark was ever found.
   */
  written?: string[];
  closed?: boolean;
  /**
   * A list written in square brackets or a record written in two braces,
   * and no words: it is kept over its lines the same way.
   */
  value?: ScriptWritten;
};

const NO_LONG_QUOTES: readonly ScriptLongQuote[] = [];

/**
 * The words over several lines in a script, for each of its lines. A line
 * with none has an empty list. Everything that takes a script apart line by
 * line goes by this, so that a "#", a quote mark or a "when" inside such
 * words is never read as code.
 */
export function scriptLongQuotes(
  lines: readonly string[],
): readonly (readonly ScriptLongQuote[])[] {
  const quotes = longQuotesOf(lines);
  return lines.some((line) => line.includes("[") || line.includes("{{"))
    ? withWritten(lines, quotes)
    : quotes;
}

/** The words between `"""` marks alone (scriptLongQuotes). */
function longQuotesOf(
  lines: readonly string[],
): readonly (readonly ScriptLongQuote[])[] {
  if (!lines.some((line) => /["“”„]{3}/.test(line)))
    return lines.map(() => NO_LONG_QUOTES);
  /** The one that is open over the end of the line before. */
  let open: ScriptLongQuote | undefined;
  return lines.map((written) => {
    const line = written.replace(/[“”„]/g, '"');
    const found: ScriptLongQuote[] = [];
    let index = 0;
    if (open) {
      const end = longQuoteEnd(line, 0);
      found.push({
        start: 0,
        end: end < 0 ? line.length : end,
        opens: false,
        closes: end >= 0,
      });
      if (end < 0) {
        open.written!.push(line);
        return found;
      }
      open.written!.push(line.slice(0, end - LONG_QUOTE.length));
      open.closed = true;
      open = undefined;
      index = end;
    }
    while (index < line.length) {
      const char = line[index];
      if (char === "#") break;
      if (char !== '"') {
        index += 1;
        continue;
      }
      if (!line.startsWith(LONG_QUOTE, index)) {
        const close = closingQuote(line, index);
        if (close < 0) break;
        index = close + 1;
        continue;
      }
      const from = index + LONG_QUOTE.length;
      const end = longQuoteEnd(line, from);
      const quote: ScriptLongQuote = {
        start: index,
        end: end < 0 ? line.length : end,
        opens: true,
        closes: end >= 0,
        written: [
          end < 0
            ? line.slice(from)
            : line.slice(from, end - LONG_QUOTE.length),
        ],
        closed: end >= 0,
      };
      found.push(quote);
      if (end < 0) {
        open = quote;
        break;
      }
      index = end;
    }
    return found;
  });
}

/**
 * Stands where a written list or record opens, on a line with it hidden: the
 * lexers read it as one value there (scriptMaskedLines).
 */
export const SCRIPT_WRITTEN_MARK = "\uE013";

/**
 * A list written in square brackets or a record written in two braces, as
 * it stands in a script: where it is, and where each of its values is.
 */
export type ScriptWritten = {
  kind: "list" | "record";
  /** Its opening bracket: the line (from 0) and the place on it. */
  at: number;
  start: number;
  /** Just past its closing bracket, or where the script ends without one. */
  endAt: number;
  end: number;
  closed: boolean;
  /** Stuck to what is before it, as in "@list[2]". */
  stuck: boolean;
  parts: ScriptWrittenSpan[];
  /** The lines it was read from, and the words over several lines on them. */
  lines: readonly string[];
  quotes: readonly (readonly ScriptLongQuote[])[];
};

/** One value of a written list, or one name and value of a written record. */
export type ScriptWrittenSpan = {
  /** A record's name for it. Undefined when none can be read. */
  name?: string;
  /** Whether a colon follows the name. */
  colon: boolean;
  /** Where it starts and ends, name and all. */
  at: number;
  start: number;
  endAt: number;
  end: number;
  /** Where its value is written: a piece for each line it is on. */
  pieces: { at: number; start: number; end: number }[];
  /** The lists and records written in its value. */
  inside: ScriptWritten[];
};

/**
 * What is in one pair of braces when it is a record written with a brace too
 * few: a name, a colon, and a value that no thing's ID would have there.
 */
const ONE_BRACE_RECORD =
  /^\s*(?:"[^"]*"|[a-z0-9_]+)\s*:\s*(?:["[@]|(?:yes|no|nothing|true|false)\b)/i;

/** A name a written record can have with no quotes. */
const WRITTEN_NAME = /^[a-z0-9_]+/i;

/** Reads the list or record that opens at `start` on line `at`. */
function readWritten(
  lines: readonly string[],
  quotes: readonly (readonly ScriptLongQuote[])[],
  at: number,
  start: number,
): ScriptWritten {
  const record = lines[at]!.startsWith("{{", start);
  const value: ScriptWritten = {
    kind: record ? "record" : "list",
    at,
    start,
    endAt: at,
    end: start + (record ? 2 : 1),
    closed: false,
    stuck: start > 0 && /[a-z0-9_)"]/i.test(lines[at]![start - 1]!),
    parts: [],
    lines,
    quotes,
  };
  let li = at;
  let ci = value.end;
  let part: ScriptWrittenSpan | undefined;
  /** Where the piece being read starts on this line, or -1. */
  let piece = -1;
  /** How many round brackets are open: a comma in them parts nothing. */
  let depth = 0;
  const closePiece = (end: number) => {
    if (part && piece >= 0) part.pieces.push({ at: li, start: piece, end });
    piece = -1;
  };
  const closePart = (end: number) => {
    closePiece(end);
    if (part) {
      part.endAt = li;
      part.end = end;
      value.parts.push(part);
    }
    part = undefined;
    depth = 0;
  };
  for (;;) {
    const line = lines[li];
    if (line === undefined) {
      // Never closed: it takes the rest of the script.
      li = lines.length - 1;
      const last = lines[li] ?? "";
      const comment = commentStart(last);
      closePart(comment < 0 ? last.length : comment);
      value.endAt = Math.max(li, at);
      value.end = Math.max(
        comment < 0 ? last.length : comment,
        li === at ? value.end : 0,
      );
      return value;
    }
    if (ci >= line.length || line[ci] === "#") {
      closePiece(Math.min(ci, line.length));
      li += 1;
      ci = 0;
      continue;
    }
    const char = line[ci]!;
    if (/\s/.test(char)) {
      ci += 1;
      continue;
    }
    if (depth === 0 && (record ? line.startsWith("}}", ci) : char === "]")) {
      closePart(ci);
      value.closed = true;
      value.endAt = li;
      value.end = ci + (record ? 2 : 1);
      return value;
    }
    if (depth === 0 && char === ",") {
      // Two commas in a row leave a value out: a part with nothing in it.
      part ??= {
        colon: !record,
        at: li,
        start: ci,
        endAt: li,
        end: ci,
        pieces: [],
        inside: [],
      };
      closePart(ci);
      ci += 1;
      continue;
    }
    if (!part) {
      part = {
        colon: !record,
        at: li,
        start: ci,
        endAt: li,
        end: ci,
        pieces: [],
        inside: [],
      };
      if (record) {
        let after = -1;
        if (char === '"') {
          const close = closingQuote(line, ci);
          if (close >= 0) {
            part.name = unescapeWords(line.slice(ci + 1, close)).trim();
            after = close + 1;
          }
        } else {
          const word = WRITTEN_NAME.exec(line.slice(ci));
          if (word) {
            part.name = word[0];
            after = ci + word[0].length;
          }
        }
        if (after >= 0) {
          const colon = after + /^[ \t]*/.exec(line.slice(after))![0].length;
          if (line[colon] === ":") {
            part.colon = true;
            ci = colon + 1;
            continue;
          }
          // No colon: what was read is no name, and all of it is the value.
          part.name = undefined;
        }
      }
    }
    if (piece < 0) piece = ci;
    if (char === '"') {
      const close = closingQuote(line, ci);
      ci = close < 0 ? line.length : close + 1;
      continue;
    }
    if (char === "[" || line.startsWith("{{", ci)) {
      const inner = readWritten(lines, quotes, li, ci);
      part.inside.push(inner);
      if (inner.endAt !== li) {
        closePiece(line.length);
        li = inner.endAt;
      }
      ci = inner.end;
      if (!inner.closed) {
        closePart(ci);
        value.endAt = li;
        value.end = ci;
        return value;
      }
      continue;
    }
    if (char === "{") {
      // A thing's ID: its closing brace is no end of a record.
      const close = line.indexOf("}", ci + 1);
      ci = close < 0 ? ci + 1 : close + 1;
      continue;
    }
    if (char === "(") depth += 1;
    else if (char === ")") depth = Math.max(0, depth - 1);
    ci += 1;
  }
}

/**
 * The words over several lines of a script with its written lists and
 * records among them: each is on its lines as such words are, so whatever
 * takes a script apart line by line keeps its lines together. One has its
 * `value`.
 */
function withWritten(
  lines: readonly string[],
  quotes: readonly (readonly ScriptLongQuote[])[],
): readonly (readonly ScriptLongQuote[])[] {
  const hidden = scriptMaskedLines(
    lines.map((line) => line.replace(/[“”„]/g, '"')),
    quotes,
  );
  const found: ScriptWritten[] = [];
  let li = 0;
  let ci = 0;
  while (li < hidden.length) {
    const line = hidden[li]!;
    const char = line[ci];
    if (char === undefined || char === "#") {
      li += 1;
      ci = 0;
    } else if (char === '"') {
      const close = closingQuote(line, ci);
      if (close < 0) {
        li += 1;
        ci = 0;
      } else ci = close + 1;
    } else if (char === "[" || line.startsWith("{{", ci)) {
      const value = readWritten(hidden, quotes, li, ci);
      found.push(value);
      li = value.endAt;
      ci = value.end;
      if (!value.closed) break;
    } else if (char === "{") {
      const close = line.indexOf("}", ci + 1);
      ci = close < 0 ? ci + 1 : close + 1;
    } else ci += 1;
  }
  if (!found.length) return quotes;
  const all = quotes.map((each) => [...each]);
  for (const value of found) {
    for (let at = value.at; at <= value.endAt; at += 1) {
      const line = hidden[at]!;
      const comment = commentStart(line);
      const start = at === value.at ? value.start : 0;
      const end =
        at === value.endAt
          ? value.end
          : Math.max(start + 1, comment < 0 ? line.length : comment);
      // Words over several lines in it are its own: they aren't the line's.
      all[at] = all[at]!.filter(
        (quote) => quote.end <= start || quote.start >= end,
      );
      all[at]!.push({
        start,
        end,
        opens: at === value.at,
        closes: at === value.endAt && value.closed,
        ...(at === value.at ? { closed: value.closed, value } : {}),
      });
      all[at]!.sort((a, b) => a.start - b.start);
    }
  }
  return all;
}

/**
 * A script's lines with its words over several lines hidden, each line as
 * long as it was: where such words open they look like plain words in
 * quotes with nothing in them, and the lines they go on over are spaces up
 * to their closing mark. What reads a script a line at a time reads these.
 */
export function scriptMaskedLines(
  lines: readonly string[],
  quotes = scriptLongQuotes(lines),
): string[] {
  return lines.map((line, at) => {
    const parts = quotes[at]!;
    if (!parts.length) return line;
    let masked = "";
    let from = 0;
    for (const { start, end, opens, value } of parts) {
      const length = end - start;
      masked +=
        line.slice(from, start) +
        (value
          ? SCRIPT_WRITTEN_MARK + " ".repeat(length - 1)
          : opens
            ? `"${" ".repeat(length - 2)}"`
            : " ".repeat(length));
      from = end;
    }
    return masked + line.slice(from);
  });
}

/** A script with its words over several lines hidden (scriptMaskedLines). */
export function scriptMaskedSource(source: string): string {
  return /["“”„]{3}|\[|\{\{/.test(source)
    ? scriptMaskedLines(source.split("\n")).join("\n")
    : source;
}

/**
 * What words over several lines say, from what is written between their
 * marks: without the line break right after the opening mark and the one
 * right before the closing mark, without the spaces all their lines start
 * with, and without the spaces at the end of each line. On one line they
 * are as words in plain quotes are: `spaces` are those just inside the marks,
 * which the words leave out.
 */
function longQuoteWords(written: readonly string[]): {
  value: string;
  spaces?: { before: string; after: string };
} {
  const [first = "", ...rest] = written;
  if (!rest.length) {
    const inside = unescapeWords(first);
    const value = inside.trim();
    const before = inside.slice(0, inside.length - inside.trimStart().length);
    const after = value === "" ? "" : inside.slice(inside.trimEnd().length);
    return { value, ...(before || after ? { spaces: { before, after } } : {}) };
  }
  const body = rest.at(-1)!.trim() === "" ? rest.slice(0, -1) : rest;
  const indentOf = (line: string) => line.length - line.trimStart().length;
  const indents = body.filter((line) => line.trim() !== "").map(indentOf);
  const cut = indents.length ? Math.min(...indents) : 0;
  return {
    value: unescapeWords(
      [
        ...(first.trim() === "" ? [] : [first.trim()]),
        ...body.map((line) =>
          line.slice(Math.min(cut, indentOf(line))).trimEnd(),
        ),
      ].join("\n"),
    ),
  };
}

/**
 * The words between quotes: `\"` is a quote mark, `\\` a backslash, and
 * `\@` a plain "@" that isn't a @variable, and `\(` a plain "(" that
 * never starts code.
 */
function unescapeWords(inside: string): string {
  return inside.replace(
    /\\(["\\@(]|(?:shared|message|sender)\b)/gi,
    (_, kept: string) =>
      kept === "@"
        ? SCRIPT_PLAIN_AT
        : kept === "("
          ? SCRIPT_PLAIN_BRACKET
          : kept.length > 1
            ? SCRIPT_PLAIN_WORD + kept
            : kept,
  );
}

/** A script split into its tokens, for the game `splat` was made for. */
export function lexScript(splat: SplatScript, source: string): ScriptLexed {
  const tables = tablesOf(splat);
  const limits = splat.limits;
  const tokens: ScriptToken[] = [];
  const problems: ScriptLexProblem[] = [];
  const placeIds: ScriptToken[] = [];
  const lines = source
    .replace(/\r\n?/g, "\n")
    .replace(/[“”„]/g, '"')
    .replace(/[‘’]/g, "'")
    .split("\n");
  let charactersSoFar = 0;
  /** How many lines were read: a script that is too long is cut there. */
  let linesRead = lines.length;
  /**
   * A "my" line ending in a comma carries on over the deeper lines under
   * it ("my shot speed is fast," / "  size is small"): how deep it is,
   * while it does. Their commas part its settings too.
   */
  let carrying: number | undefined;
  const quotes = scriptLongQuotes(lines);
  const masked = scriptMaskedLines(lines, quotes);
  /** Words over several lines opened on a settings line, while they are open. */
  let longSettings = false;

  for (let index = 0; index < lines.length; index += 1) {
    const line = index + 1;
    const raw = lines[index];
    const long = quotes[index]!;
    charactersSoFar += raw.length + (index > 0 ? 1 : 0);
    if (index >= limits.lines) {
      if (lines.slice(index).some((rest) => rest.trim()))
        problems.push({
          line,
          start: 0,
          end: raw.length,
          ...said(splat, "lex.too-many-lines", { max: limits.lines }),
        });
      linesRead = index;
      break;
    }
    if (charactersSoFar > limits.characters) {
      problems.push({
        line,
        start: 0,
        end: raw.length,
        ...said(splat, "lex.too-many-letters", { max: limits.characters }),
      });
      linesRead = index;
      break;
    }
    // A line that words over several lines go on over, and don't end on.
    const goesOn = long[0]?.opens === false;
    if (goesOn && !long[0]!.closes) {
      tokens.push({
        type: "newline",
        line,
        start: raw.length,
        end: raw.length,
      });
      continue;
    }
    const written = masked[index]!;
    const comment = commentStart(written);
    const neverClosed = long.find(({ opens, closed }) => opens && !closed);
    const code = neverClosed
      ? written.slice(0, neverClosed.start)
      : comment < 0
        ? written
        : written.slice(0, comment);
    const indent = code.length - code.trimStart().length;
    const carried =
      carrying !== undefined && indent > carrying && code.trim() !== "";
    if (code.trim() !== "" && !carried) carrying = undefined;
    const settingsLine: boolean =
      carried || tables.settingsLine.test(code) || (goesOn && longSettings);
    if (long.at(-1)?.opens && !long.at(-1)!.closes) longSettings = settingsLine;
    const lineTokens: ScriptRawToken[] = [];
    lexLine(splat, code, line, lineTokens, problems, placeIds, settingsLine);
    // The words over several lines on it, which were read as empty quotes,
    // and the written lists and records, which were read as a mark.
    fillHidden(splat, lineTokens, long, problems, placeIds);
    if (neverClosed) {
      const end = raw.trimEnd().length;
      problems.push({
        line,
        start: neverClosed.start,
        end,
        ...(neverClosed.value
          ? {
              ...said(splat, "lex.open-written", {
                close: neverClosed.value.kind === "list" ? "]" : "}}",
              }),
              suggestion: `${raw.trim()}${
                neverClosed.value.kind === "list" ? "]" : " }}"
              }`,
            }
          : {
              ...said(splat, "lex.open-long-quote"),
              suggestion: `${raw.trim()}"""`,
            }),
      });
      lineTokens.push({ type: "broken", line, start: neverClosed.start, end });
    }
    joinTokens(splat, lineTokens, placeIds, carried);
    if (code.trim().endsWith(",") && (carried || /^\s*my\b/i.test(code)))
      carrying ??= indent;
    else if (carried) carrying = undefined;
    tokens.push(
      ...foldScriptMath(
        lineTokens,
        problems,
        SHARED_VARIABLE,
        0,
        (code, data) => splat.message(code, data),
      ),
    );
    tokens.push({ type: "newline", line, start: raw.length, end: raw.length });
  }
  const last = tokens.at(-1);
  tokens.push({
    type: "end-of-script",
    line: last ? last.line : 1,
    start: last ? last.end : 0,
    end: last ? last.end : 0,
  });
  return {
    tokens,
    problems,
    lines: lines.slice(0, linesRead),
    placeIds,
  };
}

/**
 * A line's tokens with what was hidden on it put back: words over several
 * lines get what they say, and each mark of a written list or record
 * becomes its token.
 */
function fillHidden(
  splat: SplatScript,
  tokens: ScriptRawToken[],
  hidden: readonly ScriptLongQuote[],
  problems: ScriptLexProblem[],
  placeIds: ScriptToken[],
) {
  tokens.forEach((token, at) => {
    if (token.type !== "text") return;
    const words = hidden.find(
      ({ opens, start }) => opens && start === token.start,
    );
    if (!words) return;
    if (words.value) {
      if (words.closed !== false)
        tokens[at] = writtenToken(splat, words.value, problems, placeIds);
      return;
    }
    const { value, spaces } = longQuoteWords(words.written!);
    token.value = value;
    token.long = true;
    if (spaces) token.spaces = spaces;
    else delete token.spaces;
  });
}

/** A piece of a written value's line, with the values written in it hidden. */
function writtenCode(
  value: ScriptWritten,
  inside: readonly ScriptWritten[],
  piece: { at: number; start: number; end: number },
): string {
  let code =
    " ".repeat(piece.start) +
    value.lines[piece.at]!.slice(piece.start, piece.end);
  for (const inner of inside) {
    if (inner.at !== piece.at) continue;
    const end = inner.endAt === inner.at ? inner.end : piece.end;
    code =
      code.slice(0, inner.start) +
      SCRIPT_WRITTEN_MARK +
      " ".repeat(Math.max(0, end - inner.start - 1)) +
      code.slice(end);
  }
  return code;
}

/** What is hidden on a piece of a written value's line: words and values. */
function writtenHidden(
  value: ScriptWritten,
  inside: readonly ScriptWritten[],
  at: number,
): ScriptLongQuote[] {
  return [
    ...(value.quotes[at] ?? []),
    ...inside
      .filter((inner) => inner.at === at)
      .map((inner) => ({
        start: inner.start,
        end: inner.end,
        opens: true,
        closes: inner.closed,
        closed: inner.closed,
        value: inner,
      })),
  ];
}

/** The token of a written list or record, with each value's tokens. */
function writtenToken(
  splat: SplatScript,
  value: ScriptWritten,
  problems: ScriptLexProblem[],
  placeIds: ScriptToken[],
): ScriptToken {
  const parts = value.parts.map((part): ScriptWrittenPart => {
    const raw: ScriptRawToken[] = [];
    for (const piece of part.pieces) {
      const lineTokens: ScriptRawToken[] = [];
      lexLine(
        splat,
        writtenCode(value, part.inside, piece),
        piece.at + 1,
        lineTokens,
        problems,
        placeIds,
      );
      fillHidden(
        splat,
        lineTokens,
        writtenHidden(value, part.inside, piece.at),
        problems,
        placeIds,
      );
      joinTokens(splat, lineTokens, placeIds);
      raw.push(...lineTokens);
    }
    return {
      ...(part.name === undefined ? {} : { name: part.name }),
      ...(value.kind === "record" && !part.colon ? { unnamed: true } : {}),
      tokens: raw.length
        ? foldScriptMath(raw, problems, SHARED_VARIABLE, 0, (code, data) =>
            splat.message(code, data),
          )
        : [],
      line: part.at + 1,
      start: part.start,
      end: part.endAt === part.at ? part.end : value.lines[part.at]!.length,
    };
  });
  return {
    type: "written",
    kind: value.kind,
    parts,
    ...(value.stuck ? { stuck: true } : {}),
    line: value.at + 1,
    start: value.start,
    end: value.endAt === value.at ? value.end : value.lines[value.at]!.length,
  };
}

/** A line's words joined: a thing's parts, properties, and a message's values. */
function joinTokens(
  splat: SplatScript,
  tokens: ScriptRawToken[],
  placeIds: ScriptToken[],
  carried = false,
) {
  const tables = tablesOf(splat);
  joinParts(tokens, 0, tables.parts);
  joinLedProperties(tokens, tables);
  joinMessage(tokens, tables);
  joinOwnedProperties(splat, tokens, placeIds, carried);
}

/** Whether a sum has a function in it, which only a whole line can run. */
function mathHasCall(math: unknown): boolean {
  if (typeof math !== "object" || math === null) return false;
  return "call" in math || Object.values(math).some(mathHasCall);
}

/**
 * The rest of a path after its @variable, which ends at `from`: its steps,
 * and where it ends. Undefined when a piece of it can't be read, which is a
 * problem already.
 */
function readPath(
  splat: SplatScript,
  text: string,
  line: number,
  from: number,
  problems: ScriptLexProblem[],
  placeIds: ScriptToken[],
): { steps: ScriptPathStep[]; end: number } | undefined {
  const steps: ScriptPathStep[] = [];
  let end = from;
  while (text[end] === ".") {
    const piece = pathPiece(text, end);
    if (!piece) break;
    const refused = (code: string) => {
      problems.push({
        line,
        start: end + 1,
        end: piece.end,
        ...said(splat, code, { piece: text.slice(end + 1, piece.end) }),
      });
      return undefined;
    };
    if ("name" in piece)
      steps.push(/^\d+$/.test(piece.name) ? Number(piece.name) : piece.name);
    else if ("text" in piece) steps.push(scriptWords(piece.text));
    else if ("variable" in piece) {
      const name = piece.variable.toLowerCase();
      if (RESERVED_VARIABLES.has(name) || name.length > SCRIPT_VARIABLE_MAX)
        return refused("path.one-value");
      steps.push({ variable: name });
    } else {
      // Read where it is on the line, so its problems point there.
      const inside: ScriptRawToken[] = [];
      const known = problems.length;
      lexLine(
        splat,
        " ".repeat(piece.from) + text.slice(piece.from, piece.to),
        line,
        inside,
        problems,
        placeIds,
      );
      joinTokens(splat, inside, placeIds);
      const [value, ...more] = foldScriptMath(
        inside,
        problems,
        SHARED_VARIABLE,
        1,
        (code, data) => splat.message(code, data),
      );
      if (problems.length > known) return undefined;
      if (
        value?.type === "group" ||
        (more.length && [value, ...more].some((each) => each?.type === "word"))
      )
        return refused("path.no-functions");
      if (!value || more.length) return refused("path.one-value");
      if (value.type === "variable") steps.push({ variable: value.value });
      else if (value.type === "math") {
        if (mathHasCall(value.value)) return refused("path.no-functions");
        steps.push(value.value satisfies ScriptMath);
      } else if (
        value.type === "text" ||
        (value.type === "number" && !value.percent)
      )
        steps.push(
          typeof value.value === "string"
            ? scriptWords(value.value)
            : value.value,
        );
      else return refused("path.one-value");
    }
    end = piece.end;
  }
  return { steps, end };
}

/** The result of splitting source for the strict, symbol-based grammar. */
export type StrictScriptLexed = {
  tokens: StrictScriptToken[];
  problems: StrictScriptLexProblem[];
  lines: string[];
};

const STRICT_OPERATOR_CHARS = new Set("+-*/=<>!&|".split(""));
const STRICT_OPERATORS = new Set<StrictScriptOperator>([
  "+",
  "-",
  "*",
  "/",
  "=",
  "==",
  "!=",
  "<",
  "<=",
  ">",
  ">=",
]);

function strictProblem(
  code: StrictScriptLexProblem["code"],
  line: number,
  start: number,
  end: number,
  value: string,
): StrictScriptLexProblem {
  const message =
    code === "strict.malformed-operator"
      ? `Unsupported operator "${value}". Use one contiguous operator: =, ==, !=, <, <=, >, or >=.`
      : code === "strict.open-quote"
        ? "I can't find the end of these words. Put a \" after them."
        : code === "strict.open-long-quote"
          ? 'I can\'t find the end of these words. Put """ after them.'
          : code === "strict.open-written"
            ? `I can't find the end of this. Put ${value} after it.`
            : code === "strict.written-one-line"
              ? `This goes over more than one line. In a line with steps under it, put ${value} on the same line, or keep it in a variable first.`
              : code === "strict.bare-at"
                ? "A variable needs a name after @."
                : code === "strict.path-needs-name"
                  ? "A dot after a variable needs a name after it, like @baker.hello or @people.@who."
                  : `Unexpected character "${value}".`;
  return { line, start, end, code, message };
}

/**
 * Tokenize the strict grammar without applying the legacy lexer's word
 * aliases, comparison rewrites, property joins, or math folding. This is an
 * independent validation pass. The normal parser requires this strict
 * grammar before the shared tree reader processes a program.
 */
export function lexStrictScript(source: string): StrictScriptLexed {
  const lines = source
    .replace(/\r\n?/g, "\n")
    .replace(/[“”„]/g, '"')
    .replace(/[‘’]/g, "'")
    .split("\n");
  const tokens: StrictScriptToken[] = [];
  const problems: StrictScriptLexProblem[] = [];
  const quotes = scriptLongQuotes(lines);
  const masked = scriptMaskedLines(lines, quotes);

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lineIndex + 1;
    const raw = lines[lineIndex]!;
    const long = quotes[lineIndex]!;
    const written = masked[lineIndex]!;
    const comment = commentStart(written);
    // Words over several lines that never close take the rest of the script.
    const neverClosed = long.find(({ opens, closed }) => opens && !closed);
    const code = neverClosed
      ? written.slice(0, neverClosed.start)
      : comment < 0
        ? written
        : written.slice(0, comment);
    const from = tokens.length;
    strictLexLine(code, line, tokens, problems);
    // The words over several lines on it, which were read as empty quotes.
    // A written list or record was read as a mark: what is in it is held to
    // the same grammar.
    for (const token of tokens.slice(from)) {
      if (token.type !== "text") continue;
      const words = long.find(
        ({ opens, start }) => opens && start === token.start,
      );
      if (words?.value) {
        strictLexWritten(words.value, problems);
        // A line with steps under it stays one line.
        if (
          words.value.closed &&
          words.value.endAt > words.value.at &&
          /^\s*(if|else|repeat|when|whenever|every|after|before|learn)\b/i.test(
            raw,
          )
        )
          problems.push(
            strictProblem(
              "strict.written-one-line",
              line,
              words.value.start,
              raw.trimEnd().length,
              words.value.kind === "list" ? "]" : "}}",
            ),
          );
      } else if (words) token.value = longQuoteWords(words.written!).value;
    }
    if (neverClosed) {
      const end = raw.trimEnd().length;
      problems.push(
        strictProblem(
          neverClosed.value ? "strict.open-written" : "strict.open-long-quote",
          line,
          neverClosed.start,
          end,
          neverClosed.value
            ? neverClosed.value.kind === "list"
              ? "]"
              : "}}"
            : LONG_QUOTE,
        ),
      );
      tokens.push({ type: "broken", line, start: neverClosed.start, end });
    }
    tokens.push({ type: "newline", line, start: raw.length, end: raw.length });
  }

  const last = tokens.at(-1);
  tokens.push({
    type: "end-of-script",
    line: last?.line ?? 1,
    start: last?.end ?? 0,
    end: last?.end ?? 0,
  });
  return { tokens, problems, lines };
}

/** What stands where a written list or record is hidden: empty words. */
function writtenMarkToken(line: number, start: number) {
  return { type: "text" as const, value: "", line, start, end: start + 1 };
}

/** Holds what is written in a list or record to the strict grammar. */
function strictLexWritten(
  value: ScriptWritten,
  problems: StrictScriptLexProblem[],
) {
  for (const part of value.parts) {
    for (const piece of part.pieces) {
      const code = writtenCode(value, part.inside, piece);
      const found: StrictScriptLexProblem[] = [];
      strictLexLine(code, piece.at + 1, [], found);
      // A colon with no name before it: the reader says a name is missing.
      problems.push(
        ...found.filter(
          (each) =>
            !(
              value.kind === "record" &&
              each.code === "strict.unexpected-character" &&
              code[each.start] === ":"
            ),
        ),
      );
    }
    for (const inner of part.inside)
      if (inner.closed) strictLexWritten(inner, problems);
  }
}

function strictLexLine(
  text: string,
  line: number,
  tokens: StrictScriptToken[],
  problems: StrictScriptLexProblem[],
) {
  let index = 0;
  while (index < text.length) {
    const char = text[index]!;
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    if (char === SCRIPT_WRITTEN_MARK) {
      tokens.push(writtenMarkToken(line, index));
      index += 1;
      continue;
    }
    if (char === '"') {
      const close = closingQuote(text, index);
      if (close < 0) {
        const end = text.trimEnd().length;
        problems.push(
          strictProblem("strict.open-quote", line, index, end, char),
        );
        tokens.push({ type: "broken", line, start: index, end });
        return;
      }
      tokens.push({
        type: "text",
        value: unescapeWords(text.slice(index + 1, close)),
        line,
        start: index,
        end: close + 1,
      });
      index = close + 1;
      continue;
    }
    const number = /^(-?)(\d+(?:\.\d+)?|\.\d+)(\s*%)?/.exec(text.slice(index));
    if (
      number &&
      !(number[1] === "-" && index > 0 && /[a-z0-9]/i.test(text[index - 1]!))
    ) {
      tokens.push({
        type: "number",
        value: Number(number[1] + number[2]),
        percent: number[3] !== undefined,
        line,
        start: index,
        end: index + number[0].length,
      });
      index += number[0].length;
      continue;
    }
    if (char === "@") {
      const name = /^@([a-z0-9_]+)/i.exec(text.slice(index));
      if (!name) {
        problems.push(
          strictProblem("strict.bare-at", line, index, index + 1, char),
        );
        tokens.push({ type: "broken", line, start: index, end: index + 1 });
        index += 1;
        continue;
      }
      const start = index;
      index += name[0].length;
      while (text[index] === ".") {
        const piece = pathPiece(text, index);
        if (!piece) {
          problems.push(
            strictProblem(
              "strict.path-needs-name",
              line,
              index,
              index + 1,
              char,
            ),
          );
          index += 1;
          break;
        }
        // A sum in it is held to the same grammar.
        if ("from" in piece)
          strictLexLine(
            " ".repeat(piece.from) + text.slice(piece.from, piece.to),
            line,
            [],
            problems,
          );
        index = piece.end;
      }
      tokens.push({
        type: "variable",
        value: name[1]!.toLowerCase(),
        line,
        start,
        end: index,
      });
      continue;
    }
    const word = WORD.exec(text.slice(index));
    if (word) {
      tokens.push({
        type: "word",
        value: word[0].toLowerCase().replace(/'+$/, ""),
        line,
        start: index,
        end: index + word[0].length,
      });
      index += word[0].length;
      continue;
    }
    if (char === "{") {
      const close = text.indexOf("}", index + 1);
      if (close >= 0) {
        tokens.push({
          type: "id",
          value: cleanScriptThing(text.slice(index + 1, close)),
          line,
          start: index,
          end: close + 1,
        });
        index = close + 1;
        continue;
      }
    }
    if (
      char === "'" &&
      /^'s\b/i.test(text.slice(index)) &&
      tokens.at(-1)?.type === "id"
    ) {
      tokens.push({
        type: "word",
        value: "'s",
        line,
        start: index,
        end: index + 2,
      });
      index += 2;
      continue;
    }
    if (char === "(" || char === ")" || char === ",") {
      tokens.push({
        type: "punctuation",
        value: char,
        line,
        start: index,
        end: index + 1,
      });
      index += 1;
      continue;
    }
    if (char === "×" || char === "÷") {
      tokens.push({
        type: "operator",
        value: char === "×" ? "*" : "/",
        line,
        start: index,
        end: index + 1,
      });
      index += 1;
      continue;
    }
    if (STRICT_OPERATOR_CHARS.has(char)) {
      const start = index;
      index += 1;
      // A comparison followed by a signed value needs no whitespace (>=-2).
      // Comparison characters still stay together, so === and => are errors.
      while (
        index < text.length &&
        /[=<>!&|]/.test(text[index]!) &&
        /[=<>!&|]/.test(char)
      )
        index += 1;
      let value = text.slice(start, index);
      // `!@ready` is a common attempted negation in the retired syntax. Keep
      // the whole malformed form together so it cannot become a valid `@ready`
      // after a diagnostic is ignored.
      if (value === "!" && text[index] === "@") {
        const name = /^@[a-z0-9_]+/i.exec(text.slice(index));
        if (name) {
          index += name[0].length;
          value += name[0];
        }
      }
      if (STRICT_OPERATORS.has(value as StrictScriptOperator)) {
        tokens.push({
          type: "operator",
          value: value as StrictScriptOperator,
          line,
          start,
          end: index,
        });
      } else {
        problems.push(
          strictProblem("strict.malformed-operator", line, start, index, value),
        );
        tokens.push({ type: "broken", line, start, end: index });
      }
      continue;
    }
    problems.push(
      strictProblem(
        "strict.unexpected-character",
        line,
        index,
        index + 1,
        char,
      ),
    );
    tokens.push({
      type: "unknown",
      value: char,
      line,
      start: index,
      end: index + 1,
    });
    index += 1;
  }
}

function lexLine(
  splat: SplatScript,
  text: string,
  line: number,
  tokens: ScriptRawToken[],
  problems: ScriptLexProblem[],
  /** The IDs inside the properties a path's sums read (see ScriptLexed). */
  placeIds: ScriptToken[],
  /** A "my" line, or one it carries on over: a comma parts its settings. */
  settingsLine = false,
) {
  let index = 0;
  /** A @variable, with the path after it; false when that can't be read. */
  const variable = (name: string, start: number, end: number): boolean => {
    const path = readPath(splat, text, line, end, problems, placeIds);
    if (!path) {
      tokens.push({ type: "broken", line, start, end: text.trimEnd().length });
      return false;
    }
    tokens.push({
      type: "variable",
      value: path.steps.length
        ? pathVariable({ base: name, steps: path.steps })
        : name,
      line,
      start,
      end: path.end,
    });
    index = path.end;
    return true;
  };
  while (index < text.length) {
    const char = text[index];
    if (char === SCRIPT_WRITTEN_MARK) {
      // A written list or record, hidden: its token takes this one's place.
      tokens.push(writtenMarkToken(line, index));
      index += 1;
      continue;
    }
    if (char === '"') {
      const close = closingQuote(text, index);
      if (close < 0) {
        const end = text.trimEnd().length;
        problems.push({
          line,
          start: index,
          end,
          ...said(splat, "lex.open-quote"),
          suggestion: `${text.trim()}"`,
        });
        tokens.push({ type: "broken", line, start: index, end });
        return;
      }
      const inside = unescapeWords(text.slice(index + 1, close));
      const value = inside.trim();
      const before = inside.slice(0, inside.length - inside.trimStart().length);
      const after = value === "" ? "" : inside.slice(inside.trimEnd().length);
      tokens.push({
        type: "text",
        value,
        ...(before || after ? { spaces: { before, after } } : {}),
        line,
        start: index,
        end: close + 1,
      });
      index = close + 1;
      continue;
    }
    // A "-" stuck between two values is a minus sign: "@a-3", "5-@b".
    const before = tokens.at(-1);
    if (
      char === "-" &&
      before?.end === index &&
      (before.type === "variable" ||
        (before.type === "number" && !before.percent) ||
        (before.type === "symbol" && before.value === ")")) &&
      /[\d.@(\s]/.test(text[index + 1] ?? "")
    ) {
      tokens.push({
        type: "symbol",
        value: "-",
        line,
        start: index,
        end: index + 1,
      });
      index += 1;
      continue;
    }
    // A "-" right before a number makes it below 0 ("my hue is -54"), but
    // not one joining words ("a 1-in-3 chance"): that "-" is a space.
    const joined =
      char === "-" && index > 0 && /[a-z0-9]/i.test(text[index - 1]);
    const number = joined
      ? null
      : /^(-?)(\d+(\.\d+)?|\.\d+)(\s*%)?/.exec(text.slice(index));
    if (number) {
      // aislop-ignore-next-line code-quality/duplicate-block -- strict tokenization intentionally emits the same numeric token shape without legacy math folding.
      tokens.push({
        type: "number",
        value: Number(number[1] + number[2]),
        percent: number[4] !== undefined,
        line,
        start: index,
        end: index + number[0].length,
      });
      index += number[0].length;
      continue;
    }
    if (char === "@") {
      const name = /^@([a-z0-9_]+)/i.exec(text.slice(index));
      const refused = !name
        ? undefined
        : RESERVED_VARIABLES.has(name[1].toLowerCase())
          ? said(splat, "lex.reserved-variable", { name: name[0] })
          : name[1].length > SCRIPT_VARIABLE_MAX
            ? said(splat, "lex.long-variable", { max: SCRIPT_VARIABLE_MAX })
            : undefined;
      if (name && refused) {
        const end = index + name[0].length;
        problems.push({ line, start: index, end, ...refused });
        tokens.push({ type: "broken", line, start: index, end });
        return;
      }
      if (name) {
        if (!variable(name[1].toLowerCase(), index, index + name[0].length))
          return;
        continue;
      }
      problems.push({
        line,
        start: index,
        end: index + 1,
        ...said(splat, "lex.bare-at"),
      });
      tokens.push({ type: "broken", line, start: index, end: index + 1 });
      return;
    }
    const word = WORD.exec(text.slice(index));
    if (word) {
      const lower = word[0].toLowerCase().replace(/'+$/, "");
      // A name right before "(" is a function, up to its ")".
      if (text[index + word[0].length] === "(" && !BEFORE_VALUE.has(lower)) {
        const open = index + word[0].length;
        const close = text.indexOf(")", open + 1);
        if (close < 0) {
          const end = text.trimEnd().length;
          problems.push({
            line,
            start: index,
            end,
            ...said(splat, "lex.open-bracket", { name: word[0] }),
            suggestion: `${text.trim()})`,
          });
          tokens.push({ type: "broken", line, start: index, end });
          return;
        }
        // Only a timing is written with brackets ("steps(4)"). A step
        // written that way, as other languages do, is told how it goes.
        // (After "with" it is a timing, known or not, and says so itself.)
        const after = tokens.at(-1);
        const timed = after?.type === "word" && after.value === "with";
        if (!timed && !TIMING_FUNCTIONS.has(lower)) {
          const inside = text.slice(open + 1, close).trim();
          const plain = `${word[0]} ${inside}`.trim();
          problems.push({
            line,
            start: index,
            end: close + 1,
            ...said(splat, "lex.brackets", { plain }),
            suggestion: (
              text.slice(0, index) +
              plain +
              text.slice(close + 1)
            ).trim(),
          });
          tokens.push({ type: "broken", line, start: index, end: close + 1 });
          return;
        }
        tokens.push({
          type: "function",
          name: lower,
          args: functionArgs(text.slice(open + 1, close)),
          line,
          start: index,
          end: close + 1,
        });
        index = close + 1;
        continue;
      }
      tokens.push({
        type: "word",
        value: SAME_WORDS.get(lower) ?? lower,
        line,
        start: index,
        end: index + word[0].length,
      });
      index += word[0].length;
      continue;
    }
    if (char === "{") {
      const close = text.indexOf("}", index + 1);
      const name =
        close < 0 ? "" : cleanScriptThing(text.slice(index + 1, close));
      // "{ name: "Alice" }": a record with one brace, which no thing is
      // called. An ID with a colon and a plain word or a number after it
      // stays an ID.
      if (close >= 0 && ONE_BRACE_RECORD.test(text.slice(index + 1, close))) {
        problems.push({
          line,
          start: index,
          end: close + 1,
          ...said(splat, "record.two-braces"),
          suggestion: (
            text.slice(0, index) +
            `{{ ${text.slice(index + 1, close).trim()} }}` +
            text.slice(close + 1)
          ).trim(),
        });
        tokens.push({ type: "broken", line, start: index, end: close + 1 });
        return;
      }
      if (name) {
        // "{boss, left head}", the old way to name a part: still read, so
        // the rest of the line is, but words are how it's written.
        if (name.includes(",")) {
          const better = scriptThingShown(name, tablesOf(splat).parts?.own);
          problems.push({
            line,
            start: index,
            end: close + 1,
            ...said(splat, "lex.part-comma", { better }),
            suggestion: (
              text.slice(0, index) +
              better +
              text.slice(close + 1)
            ).trim(),
          });
        }
        // "{Guard} @blocks" or "{Guard}'s @blocks": the Guard's own @blocks,
        // one variable.
        const owned = /^(?:'s)?[ \t]*@([a-z0-9_]+)/i.exec(
          text.slice(close + 1),
        );
        if (
          owned &&
          !name.includes(",") &&
          owned[1].length <= SCRIPT_VARIABLE_MAX &&
          !RESERVED_VARIABLES.has(owned[1].toLowerCase())
        ) {
          const end = close + 1 + owned[0].length;
          if (
            !variable(theirVariable(name, owned[1].toLowerCase()), index, end)
          )
            return;
          continue;
        }
        tokens.push({
          type: "id",
          value: name,
          line,
          start: index,
          end: close + 1,
        });
        index = close + 1;
        continue;
      }
    }
    // Symbol comparisons are the canonical grammar. They are normalized to
    // the reader's existing comparison words here so old phrase readers and
    // the new converter share one execution path. The legacy word spellings
    // remain readable while content is being migrated.
    const sign = /^(==|!=|<=|>=|≤|≥|<|>|=)/.exec(text.slice(index))?.[1];
    if (sign) {
      const last = tokens.at(-1);
      const led =
        last?.type === "word" && (last.value === "is" || last.value === "not");
      const words =
        {
          "=": ["is"],
          "==": ["is"],
          "!=": ["is", "not"],
          "<": ["under"],
          ">": ["over"],
          "<=": ["at", "most"],
          "≤": ["at", "most"],
          ">=": ["at", "least"],
          "≥": ["at", "least"],
        }[sign] ?? [];
      const needsIsPrefix = !["=", "==", "!="].includes(sign);
      for (const value of led || !needsIsPrefix ? words : ["is", ...words])
        tokens.push({
          type: "word",
          value,
          ...(sign === "=" ? { binding: true as const } : {}),
          ...(sign !== "=" && sign !== "≤" && sign !== "≥"
            ? { comparison: sign as "==" | "!=" | "<" | "<=" | ">" | ">=" }
            : {}),
          line,
          start: index,
          end: index + sign.length,
        });
      index += sign.length;
      continue;
    }
    if (char === "%")
      tokens.push({
        type: "word",
        value: "%",
        line,
        start: index,
        end: index + 1,
      });
    // On a "my" line a comma parts settings ("my shot speed is fast, size
    // is small"): kept as a word of its own. "my row is …" gives a value,
    // whose math may have commas.
    if (char === "," && settingsLine)
      tokens.push({
        type: "word",
        value: ",",
        line,
        start: index,
        end: index + 1,
      });
    // Math signs, brackets and commas: read by foldScriptMath.
    else if (SYMBOLS[char] && !joined)
      tokens.push({
        type: "symbol",
        value: SYMBOLS[char],
        line,
        start: index,
        end: index + 1,
      });
    // Anything else (spaces, : { } ! and so on) is skipped.
    index += 1;
  }
}

/**
 * A thing's parts on one line (its tokens from `from` on), each made one
 * ID: "my {left head}" is a part of the script's own thing, "boss, left
 * head" where the vocabulary's own thing is "boss", and "{Big Flower}'s
 * {left head}" another's, "Big Flower, left head", like "{Guard}'s row"
 * (the "'s" is up to the kid). The part that means the whole thing
 * ("{body}") is the thing itself. A "the" before an ID goes, in every
 * game; parts are joined only where the vocabulary has them.
 */
function joinParts(
  tokens: ScriptRawToken[],
  from: number,
  parts: PartsDef | undefined,
) {
  const line = tokens.splice(from);
  const isWord = (token: ScriptRawToken | undefined, value: string) =>
    token?.type === "word" && token.value === value;
  /** A plain ID: not a part already. */
  const plainId = (token: ScriptRawToken | undefined) =>
    token?.type === "id" && !token.value.includes(",") ? token : undefined;
  const whole = parts ? scriptIdKey(parts.whole) : undefined;
  const named = (owner: string, part: string) =>
    scriptIdKey(part) === whole ? owner : `${owner}, ${part}`;
  for (let index = 0; index < line.length; index += 1) {
    const token = line[index];
    // "any {Ghosts}" is any thing in the group: the name says that already.
    if (
      (isWord(token, "the") || isWord(token, "any")) &&
      (line[index + 1]?.type === "id" ||
        // "the {Hero}'s @karma": another's @variable, read as one token.
        (isWord(token, "the") &&
          line[index + 1]?.type === "variable" &&
          readTheirVariable((line[index + 1] as { value: string }).value) !==
            undefined))
    )
      continue;
    const owner = parts ? plainId(token) : undefined;
    if (owner) {
      // "{Guard}'s": the "'" is skipped, leaving an "s" right after the "}".
      const s = line[index + 1];
      const owned =
        s?.type === "word" && s.value === "s" && s.start === owner.end + 1;
      const at = owned ? index + 2 : index + 1;
      const part = plainId(line[at]);
      // Two IDs starting a line without the "'s" are two things told at
      // once ("{Baker} {Guard} attack"), which the parser says it can't.
      if (part && (owned || index + from > 0)) {
        tokens.push({
          ...owner,
          value: named(owner.value, part.value),
          end: part.end,
        });
        index = at;
        continue;
      }
    }
    const own =
      parts && isWord(token, "my") ? plainId(line[index + 1]) : undefined;
    if (parts && own) {
      tokens.push({
        ...own,
        value: named(parts.own, own.value),
        start: token.start,
      });
      index += 1;
      continue;
    }
    tokens.push(token);
  }
}

/**
 * The properties that are someone's, each made one variable token (see
 * PROPERTY_VARIABLE): "my row", "the hero's column", "{Guard}'s row" or
 * "{Guard} row", "my distance to {Door}", with "from" too, and "my size",
 * "{Guard}'s weapon". The IDs they name go in `ids`, so they're checked
 * like any other.
 *
 * A property a step sets, starting a line, is the line setting it ("my
 * size is 150%", "{Hero} health is 50%"), so it stays words; so does one
 * starting a part of a "my" line ("my look is dark, my size is 50%").
 */
function joinOwnedProperties(
  splat: SplatScript,
  tokens: ScriptRawToken[],
  ids: ScriptToken[],
  /** A line a "my" line carries on over: each part sets a setting. */
  carried = false,
) {
  const tables = tablesOf(splat);
  if (
    !tokens.some(
      (token) => token.type === "word" && tables.ownedStarts.has(token.value),
    )
  )
    return;
  const line = tokens.splice(0);
  const myLine =
    carried ||
    (line[0]?.type === "word" &&
      (line[0].value === "my" || line[0].value === "secret"));
  /** Whether a property at `at` starts the line, or a part of a "my" line. */
  const setsIt = (at: number) => {
    if (at === 0) return true;
    // "all {Blocks} angle is 20": every one of a group sets it.
    if (at === 1 && word(0) === "all") return true;
    if (!myLine) return false;
    const before = line[at - 1];
    return (
      before?.type === "word" &&
      (before.value === "," || before.value === "and")
    );
  };
  const word = (at: number) => {
    const token = line[at];
    return token?.type === "word" ? token.value : undefined;
  };
  /** Whether these words are written in a row from `at`. */
  const wordsAt = (at: number, words: readonly (readonly string[])[]) =>
    words.every((choices, index) => choices.includes(word(at + index) ?? ""));
  // "restore my size", "use my weapon": a step that names a property, not
  // the property's value.
  if (
    tables.steps.some((step) =>
      step.whole
        ? line.length === step.words.length && wordsAt(0, step.words)
        : line.some((_, at) => wordsAt(at, step.words)),
    )
  ) {
    tokens.push(...line);
    return;
  }
  type Named = { who: ScriptWho; next: number; ids: ScriptToken[] };
  /** A plain ID at `at` (not a part), and the token after it. */
  const thing = (at: number): Named | undefined => {
    const token = line[at];
    if (token?.type !== "id" || token.value.includes(",")) return undefined;
    const who = scriptWhoOfId(splat, token.value);
    // "{Hero}" is the hero: no ID to check.
    return { who, next: at + 1, ids: typeof who === "string" ? [] : [token] };
  };
  /** Whose: "my", "the hero's", "{Guard}'s" or "{Guard}". */
  const whose = (at: number): Named | undefined => {
    if (word(at) === "my") return { who: "me", next: at + 1, ids: [] };
    const entity = word(at) === "the" ? at + 1 : at;
    const written = word(entity);
    const name = written?.endsWith("'s") ? written.slice(0, -2) : written;
    if (name !== undefined && tables.whoWords.has(name))
      return { who: name, next: entity + 1, ids: [] };
    const named = thing(at);
    if (!named) return undefined;
    // "{Guard}'s": the "'" is skipped, leaving an "s" right after the "}".
    const owned = line[named.next];
    return owned?.type === "word" &&
      owned.value === "s" &&
      owned.start === line[at].end + 1
      ? { ...named, next: named.next + 1 }
      : named;
  };
  /** Who, after "to" or "from": "me", "the hero" or "{Door}". */
  const whom = (at: number): Named | undefined => {
    if (word(at) === "me") return { who: "me", next: at + 1, ids: [] };
    const entity = word(at) === "the" ? at + 1 : at;
    const name = word(entity);
    if (name !== undefined && tables.whoWords.has(name))
      return { who: name, next: entity + 1, ids: [] };
    return thing(at);
  };
  for (let index = 0; index < line.length; index += 1) {
    const owner = whose(index);
    let found:
      | { value: ScriptPropertyValue; last: number; ids: ScriptToken[] }
      | undefined;
    let stays = false;
    for (const property of owner ? tables.owned : []) {
      if (!owner) break;
      if (!property.words.every((each, at) => word(owner.next + at) === each))
        continue;
      const after = owner.next + property.words.length;
      if (property.of && "entity" in property.of) {
        // "{Game} warning labels": only that entity's, and no ID to check.
        if (
          typeof owner.who === "string" ||
          scriptIdKey(owner.who.id) !== scriptIdKey(property.of.entity)
        )
          continue;
        found = {
          value: { property: property.key, who: owner.who },
          last: after - 1,
          ids: [],
        };
        break;
      }
      if (property.to) {
        const target = property.to.includes(word(after) ?? "")
          ? whom(after + 1)
          : undefined;
        if (!target) continue;
        found = {
          value: { property: property.key, who: owner.who, to: target.who },
          last: target.next - 1,
          ids: [...owner.ids, ...target.ids],
        };
        break;
      }
      if (property.setByStep && setsIt(index)) {
        stays = true;
        break;
      }
      found = {
        value: { property: property.key, who: owner.who },
        last: after - 1,
        ids: owner.ids,
      };
      break;
    }
    if (stays || !found) {
      tokens.push(line[index]);
      continue;
    }
    tokens.push({
      type: "variable",
      value: propertyVariable(found.value),
      line: line[index].line,
      start: line[index].start,
      end: line[found.last].end,
    });
    ids.push(...found.ids);
    index = found.last;
  }
}

/** A function's arguments: split at commas, each its numbers and words. */
function functionArgs(inside: string): FunctionArg[][] {
  return inside.split(",").map((part) => {
    const args: FunctionArg[] = [];
    let index = 0;
    while (index < part.length) {
      const rest = part.slice(index);
      const number = /^(-?)(\d+(\.\d+)?|\.\d+)(\s*%)?/.exec(rest);
      if (number) {
        args.push({
          type: "number",
          value: Number(number[1] + number[2]),
          percent: number[4] !== undefined,
        });
        index += number[0].length;
        continue;
      }
      const word = WORD.exec(rest);
      if (word) {
        args.push({ type: "word", value: word[0].toLowerCase() });
        index += word[0].length;
        continue;
      }
      index += 1;
    }
    return args;
  });
}

/**
 * Every quoted string a script writes: the words players will read, for a
 * game that reviews them before a script is shared.
 */
export function scriptQuotedText(splat: SplatScript, source: string): string[] {
  return lexScript(splat, source).tokens.flatMap((token) =>
    token.type === "text" && token.value ? [scriptWords(token.value)] : [],
  );
}
