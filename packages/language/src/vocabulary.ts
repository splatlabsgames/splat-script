/**
 * A vocabulary: what a game tells Splat Script about itself, so the
 * language can read that game's scripts. The language knows how a script
 * is written (rules, steps, checks, @variables, IDs in braces); the
 * vocabulary says which things a script can name and what it can ask
 * about them.
 *
 * A vocabulary is plain data: it can be written to a file and read back,
 * and a tool that holds only the data still reads scripts the same way.
 */
import { isScriptCoreWord, SCRIPT_CORE_WORDS } from "./core-words";
import { SCRIPT_MESSAGES } from "./messages";
import type { CheckDef, CheckHooks } from "./conditions";
import type { SplatScript } from "./language";
import type { ScriptPropertyValue } from "./lexer";
import type { PhraseHooks } from "./phrases";
import type { LineHooks, ReviewHook } from "./reading";
import {
  isHostMessageCode,
  type ScriptMessages,
  type ScriptSaid,
} from "./problems";
import type { RetiredWords } from "./retired";
import type { ScriptType } from "./types";
import type { ScriptWindowDef } from "./window";
import {
  SCRIPT_CORE_ARG_LIMITS,
  type ArgKindDef,
  type OwnerTest,
  type OwnerTraitDef,
  type ScriptOwner,
  type WordDef,
} from "./words";

/** How long a script can be, and how much one of its variables can hold. */
export type ScriptLimits = {
  /** The most lines a script can have: reading stops there. */
  lines: number;
  /** The most letters a script can have, line ends counted. */
  characters: number;
  /**
   * The most letters one @variable's value can have, written as JSON. A
   * change that would pass it isn't made. A game that saves its variables, or
   * sends them to other players, can want fewer than the usual.
   */
  value: number;
};

export const SCRIPT_DEFAULT_LIMITS: ScriptLimits = {
  lines: 500,
  characters: 20_000,
  value: 100_000,
};

/**
 * A thing every script can name without it being on a map: the hero, the
 * game itself. Written as an ID, `{Hero}`.
 */
export type EntityDef = {
  /** As a script writes it in braces: "Hero". Capitals and spaces don't count. */
  id: string;
  /**
   * A plain word that also means it where a property says whose it is:
   * "hero" reads "the hero's row" and "my distance to the hero". Absent:
   * only the ID names it.
   */
  word?: string;
  /** Other ways of writing its ID that read as it: "Heros" for `{Heroes}`. */
  also?: readonly string[];
  /**
   * A plain word that still reads as it where a word's pattern names it
   * ("chase the hero" for "chase the {Hero}"), so the line can be fixed
   * to say the ID.
   */
  plainWord?: string;
  /**
   * `the {Hero} @far` can read two ways: the hero's own @far, or the hero
   * and then a @variable ("move toward the {Hero} @far blocks"). With
   * this, a line that reads no other way is tried the second way.
   */
  splitsVariable?: true;
  /**
   * Once a check on an "if" line has named it, a later check on the line
   * can call it "they": "the {Hero} is near and they have 5 coins". It
   * needs `word`.
   */
  they?: true;
  /**
   * Inside a "repeat all", it is the one the round is on (`{this one}`).
   * Anywhere else it names nothing.
   */
  each?: true;
  /**
   * It is many things, so "repeat all" can go through it (`{Enemies}`).
   */
  group?: true;
  /**
   * It is always one thing (`{Hero}`), so a "repeat all" over it says so.
   * An entity that is neither is checked like any other ID: it may be a
   * family's name in a game.
   */
  one?: true;
  /**
   * What it is as a value ("@who is {Hero}"): a character, a list of
   * characters. Absent: nothing that types know, unless a thing in the
   * game has the name.
   */
  type?: ScriptType;
  /**
   * It is many things, so nothing about it is one value ("{Enemies}'s
   * row"): the code of the message that says so, "property.many" or one
   * of the game's own.
   */
  notOne?: string;
  /**
   * Whose scripts can name it: for each trait named, the owner's must be
   * one of these. Absent: everyone's.
   */
  owners?: Readonly<Record<string, readonly string[]>>;
  /**
   * The code of the message for a script that can't name it. Absent:
   * "entity.wrong-owner".
   */
  message?: string;
};

/**
 * A kind of thing an ID can name: a character, a level. Every game also
 * has "thing", the widest kind, which needs no entry.
 */
export type ThingKindDef = {
  /** Its name inside a value: "character". It never changes. */
  id: string;
  /** How messages name one, and many: ["a character", "characters"]. */
  name: readonly [one: string, many: string];
  /**
   * The wider kind it also is: a character is a "thing", a level a
   * "place" (another kind of the game's). Absent: it is only itself.
   */
  parent?: string;
  /**
   * An empty list of them can be written, by its name for many: "a list
   * of characters".
   */
  listed?: true;
};

/**
 * Where a game's own code joins in: rules too particular to its words to
 * be data. Everything else in a vocabulary is plain data, and a tool that
 * holds only the data (see vocabularyData) still colors and formats
 * scripts the same way.
 */
export type VocabularyHooks = {
  /** As a line is read against the words (see PhraseHooks). */
  phrases?: PhraseHooks;
  /** As an "if" line's check is read (see CheckHooks). */
  checks?: CheckHooks;
  /** As a script's lines are read into steps (see LineHooks). */
  lines?: LineHooks;
  /**
   * Why a script can't read a property, when the property's own `owners`
   * can't say it: the message, or undefined when it can.
   */
  property?(
    value: ScriptPropertyValue,
    script: { splat: SplatScript; owner: ScriptOwner; shown: string },
  ): ScriptSaid | undefined;
  /** Wordings the game no longer has, each with what it says now (see RetiredWords). */
  retired?: RetiredWords;
  /**
   * The game's own checks on a script once it's read, each run where it
   * says among the language's own (see ReviewHook).
   */
  review?: readonly ReviewHook[];
};

/**
 * Something a script can read about a thing, as a value: "my health",
 * "the hero's row", "{Guard}'s weapon", "my distance to {Door}". The lexer
 * makes each one a single value, so checks, math and "is" read it as they
 * read a @variable.
 */
export type PropertyDef = {
  /**
   * Its name inside the value: "row", "setting.health". Scripts that are
   * already compiled hold it, so it never changes.
   */
  key: string;
  /** The words that name it, after whose it is: ["health"], ["internal", "id"]. */
  words: readonly string[];
  /**
   * Whose it can be. Absent, anyone's: "my health", "the hero's health",
   * "{Guard}'s health".
   * - `entity`: only that entity has it, "{Game} warning labels".
   * - `lead`: it has no owner and is led in by a word, "settings belt
   *   speed": the script's own.
   */
  of?: { entity: string } | { lead: string };
  /**
   * It is measured to a second thing, joined by one of these words: "my
   * distance to {Door}", "my distance from the hero".
   */
  to?: readonly string[];
  /**
   * Whose scripts can read it: an owner any one of these picks out.
   * Absent: everyone's.
   */
  owners?: readonly OwnerTest[];
  /**
   * The code of the message for a script that can't read it (it is told
   * `shown`, the property as written). Absent: "property.wrong-owner".
   */
  wrongOwner?: string;
  /**
   * A step sets it ("my size is 150%"). Where a line, or a part of a "my"
   * line, starts with it, the words are that step's, not a value.
   */
  setByStep?: true;
  /**
   * A line can start with it and give it a value worked out with math
   * ("my row is @r + 1"), so a comma on that line belongs to the math.
   */
  assignable?: true;
  /**
   * A step that sets the script's own ("my row is 4") ends a beat, as a
   * word's `beat` does: Format puts a blank line after it. Such steps one
   * after another make one move, so they stay together.
   */
  beat?: true;
  /** How a check reads it ("if my health is under 50"), when not the usual. */
  check?: {
    /**
     * The check a message suggests when one can't be read: "under 50".
     * Absent: "over 1", or "under 5" for one measured to a second thing.
     */
    example?: string;
    /** Its number can be written as a percent: "over 50%". */
    percent?: true;
    /**
     * It holds one of a word's choices, as its owner has them ("my look
     * is dark"): the word's id. It is checked with "is" alone.
     */
    choicesOf?: string;
    /** Owners for whom it holds a number all the same. */
    numberFor?: readonly OwnerTest[];
    /**
     * The code of the message for a check against something that isn't
     * one of the choices. Absent: "check.choices".
     */
    choicesMessage?: string;
  };
};

/**
 * Something a rule's message brings with it, read inside the rule as
 * "sender name" or "message power-up".
 */
export type MessageValueDef = {
  /** Its name inside the value: "power-up". It never changes. */
  key: string;
  /** How it is written after "message": ["power", "up"] reads "power up" and "power-up". */
  words: readonly string[];
  /** What it can be, when it is one of a few things: "shield", "extra life". */
  choices?: readonly string[];
};

/**
 * Things made of named parts: a boss and its heads. "my {left head}" is a
 * part of the script's own, "{Big Flower}'s {left head}" another's.
 */
export type PartsDef = {
  /** The ID that stands for the script's own whole thing: "boss". */
  own: string;
  /** The part name that means the whole thing itself: "body". */
  whole: string;
  /**
   * Which of an owner's lists of names (ScriptOwner.names) holds its own
   * parts: "bossParts". With it, "{left head}" in its own script gets a
   * fix to "my {left head}".
   */
  names?: string;
};

/**
 * A line where a property's words belong to a step, so none of them is
 * read as a value: "restore my size", "use my weapon".
 */
export type PropertyStepDef = {
  /** The words, in a row. A list is any one of them: ["use", "fire"]. */
  words: readonly (string | readonly string[])[];
  /** "holds": the words are somewhere on the line. "is": they are the whole line. */
  line: "holds" | "is";
};

/**
 * What the colors can't work out from the rest of a vocabulary. Each
 * part is a list of plain words, and all of them can be left out.
 */
export type ColorsDef = {
  /**
   * Words that are a number's unit besides its slots' own: "high" in "3
   * blocks high".
   */
  units?: readonly string[];
  /**
   * Words only a check has ("near", "locked"): a check written in
   * passing, with no "if", is colored as one when it starts with one.
   */
  checks?: readonly string[];
  /**
   * What works a value out inside a check, each as it is written: "the
   * number of {Coins} is over 3" has "number of".
   */
  checkFunctions?: readonly string[];
  /**
   * Words after the value, on a line that gives a @variable one, that say
   * where the value is from: "in" and "bag" in `@apples is the number of
   * "Apple" in the {Hero}'s bag`.
   */
  valueOptions?: readonly string[];
  /**
   * The words that name a property where one is written in math: "health"
   * in "my health + 1". Absent: the words of every property that has an
   * owner, the words that join one to a second thing ("to"), and each
   * entity's plain word as whose it is ("hero's").
   */
  properties?: readonly string[];
};

/** A game's own words as the syntax generation before this one had them. */
export type VocabularyWas = {
  /**
   * Runs of words that lines had outside quotes, and what they are now:
   * `{ was: "alarm is from", now: "message is from" }`.
   */
  phrases?: readonly { was: string; now: string }[];
  /** The ids of words and checks that have a new name, old to new. */
  ids?: Readonly<Record<string, string>>;
};

export type Vocabulary = {
  /** The game it is for, as a short name: "splat-labs". Its own message codes start with it. */
  name: string;
  /** How long a script can be, and a variable's value. Absent: SCRIPT_DEFAULT_LIMITS. */
  limits?: Partial<ScriptLimits>;
  /** The things every script can name: `{Hero}`, `{Game}`. */
  entities?: readonly EntityDef[];
  /** What a script can read about a thing. The first that fits wins. */
  properties?: readonly PropertyDef[];
  /** Lines where a property's words are a step's. */
  propertySteps?: readonly PropertyStepDef[];
  /** What a message can bring, besides its name and who sent it. */
  messageValues?: readonly MessageValueDef[];
  /**
   * What the game's own words were in the syntax generation before this
   * one. Only the converter reads it.
   */
  was?: VocabularyWas;
  /** Things made of named parts, if the game has them. */
  parts?: PartsDef;
  /** The ways the game tells script owners apart, in the order a word is checked against them. */
  ownerTraits?: readonly OwnerTraitDef[];
  /**
   * The game's words, in the order a line is tried against them and a
   * word list shows them. One of the language's own words listed here
   * (spread from SCRIPT_CORE_WORDS) is placed, and given its owners and
   * help; the ones left out come first, and are everyone's.
   */
  words?: readonly WordDef[];
  /** The game's own kinds of slot, `{blocks}`, by name. */
  argKinds?: Readonly<Record<string, ArgKindDef>>;
  /** The kinds of thing an ID can name. */
  thingKinds?: readonly ThingKindDef[];
  /**
   * The things an "if" can ask, for a word list and help; and, for those
   * with patterns, the game's own checks as their words say them.
   */
  checks?: readonly CheckDef[];
  /**
   * The units a property's number can have after it in a check: "my
   * health is under 50 percent". Absent: "percent" and "%".
   */
  checkUnits?: readonly string[];
  /**
   * Words after "is" or "are" that check a thing, not a value ("locked",
   * "near"): "@door is locked" then reads the @variable as the thing it
   * points at. One that is also a way to compare numbers ("within") counts
   * only when the line has the word it `needs` ("of").
   */
  checkThingWords?: readonly (string | { word: string; needs: string })[];
  /**
   * What messages show as an example, in the game's own words. A message
   * with no example of the game's shows one every game can read.
   */
  examples?: {
    /** A check: "the {Hero} is near". */
    check?: string;
    /** Something "repeat all" can go through: "{Enemies}". */
    group?: string;
    /** A rule's first line: "when I start". */
    rule?: string;
    /** A step another script's owner can be told: "jump". */
    step?: string;
  };
  /**
   * How a step in a function every script can call is read (see
   * ScriptScopes.lends): as the script's owner with these traits in turn,
   * and the first that reads it wins. Absent: as the owner alone.
   */
  sharedReaders?: readonly Readonly<Record<string, string>>[];
  /**
   * Owners whose rules for one event all run, side by side. Anyone
   * else's first rule for an event is the one used, and a second gets a
   * note.
   */
  everyRule?: readonly OwnerTest[];
  /** Who "parent" is not for, and who gets no tip when they have no family yet. */
  familyRules?: {
    notFor?: readonly OwnerTest[];
    noTip?: readonly OwnerTest[];
  };
  /**
   * The game has a window, and this says whose script is the window's.
   * With the "window" feature on, the language adds the window's words for
   * it (see window.ts). Absent: the game has no window, whatever is on.
   */
  window?: ScriptWindowDef;
  /** Words the colors need to be told of (see ColorsDef). */
  colors?: ColorsDef;
  /**
   * Messages in the game's own words, by code. One of the language's codes
   * replaces its message; a code of the game's own ("splat-labs/…") adds one.
   */
  messages?: ScriptMessages;
  /** The game's own code, where data can't say it. The only part that isn't data. */
  hooks?: VocabularyHooks;
};

/** A word as the lexer gives it: small letters, hyphens allowed inside. */
const WORD = /^[a-z][a-z']*(?:-[a-z][a-z']*)*$/;

/** What is wrong with a vocabulary, one line each. Empty: nothing. */
const KEPT_WORD = "Splat Script keeps that word for itself.";

/**
 * The word a pattern starts with, when every line that starts with it is
 * the language's: "broadcast" or "parent". The line `parent` alone is the
 * language's own, which a game may list as a word to give it help.
 */
function keptStart(pattern: string): string | undefined {
  const parts = pattern
    .toLowerCase()
    .split(/\s+/)
    .filter((part) => part !== "" && !["the", "a", "an"].includes(part));
  if (parts[0] === "broadcast") return "broadcast";
  return parts[0] === "parent" && parts.length > 1 ? "parent" : undefined;
}

export function vocabularyProblems(vocabulary: Vocabulary): string[] {
  const problems: string[] = [];
  const say = (problem: string) => problems.push(problem);
  const words = (what: string, list: readonly string[]) => {
    if (!list.length) say(`${what} has no words.`);
    for (const word of list)
      if (!WORD.test(word))
        say(
          `${what} has the word "${word}": words are small letters, with no spaces.`,
        );
  };
  /** Says when a key is used twice. */
  const once = (what: string, keys: readonly string[]) => {
    const seen = new Set<string>();
    for (const key of keys) {
      if (seen.has(key)) say(`${what} "${key}" is there twice.`);
      seen.add(key);
    }
  };

  if (!/^[a-z][a-z0-9-]*$/.test(vocabulary.name))
    say(
      `The name "${vocabulary.name}" should be small letters, numbers and hyphens, like "my-game".`,
    );
  for (const [limit, value] of Object.entries(vocabulary.limits ?? {}))
    if (!Number.isInteger(value) || value < 1)
      say(`The limit on ${limit} should be a whole number above 0.`);

  const entities = vocabulary.entities ?? [];
  once(
    "The entity",
    entities.map((entity) => entity.id.trim().toLowerCase()),
  );
  once(
    "The entity word",
    entities.flatMap((entity) => (entity.word ? [entity.word] : [])),
  );
  for (const entity of entities) {
    if (!entity.id.trim() || /[{},]/.test(entity.id))
      say(`The entity "${entity.id}" needs a name with no braces or commas.`);
    if (entity.word !== undefined)
      words(`The entity {${entity.id}}`, [entity.word]);
  }

  const properties = vocabulary.properties ?? [];
  once(
    "The property",
    properties.map((property) => property.key),
  );
  for (const property of properties) {
    const what = `The property "${property.key}"`;
    words(what, property.words);
    if (property.to) words(`${what}, in "to",`, property.to);
    if (property.of && "lead" in property.of) {
      words(`${what}, in "lead",`, [property.of.lead]);
      if (property.to) say(`${what} is led in by a word, so it has no "to".`);
    }
    if (
      property.of &&
      "entity" in property.of &&
      !entities.some(
        (entity) =>
          entity.id.trim().toLowerCase() ===
          (property.of as { entity: string }).entity.trim().toLowerCase(),
      )
    )
      say(`${what} is for {${property.of.entity}}, which isn't an entity.`);
  }
  for (const step of vocabulary.propertySteps ?? [])
    words(
      "A property step",
      step.words.flatMap((word) => (typeof word === "string" ? [word] : word)),
    );

  const brought = vocabulary.messageValues ?? [];
  once(
    "The message value",
    brought.map((value) => value.key),
  );
  for (const value of brought) {
    words(`The message value "${value.key}"`, value.words);
    if (value.words.join(" ") === "target")
      say(
        `The message value "${value.key}" is written "message target", which Splat Script keeps for {message target}.`,
      );
  }

  if (vocabulary.parts)
    for (const [which, name] of Object.entries(vocabulary.parts))
      if (!name.trim() || /[{},]/.test(name))
        say(`The parts' "${which}" needs a name with no braces or commas.`);

  const traits = vocabulary.ownerTraits ?? [];
  once(
    "The owner trait",
    traits.map((trait) => trait.key),
  );
  /** Says when a list of owners names a trait or a value there isn't. */
  const owners = (
    what: string,
    each: Readonly<Record<string, readonly string[]>> | undefined,
  ) => {
    for (const [key, values] of Object.entries(each ?? {})) {
      const trait = traits.find((one) => one.key === key);
      if (!trait) {
        say(`${what} names the owner trait "${key}", which isn't one.`);
        continue;
      }
      for (const value of values)
        if (!Object.hasOwn(trait.values, value))
          say(`${what} names the ${key} "${value}", which isn't one.`);
    }
  };
  for (const trait of traits)
    for (const [value, { among }] of Object.entries(trait.values))
      owners(`The ${trait.key} "${value}", in "among",`, among);

  const argKinds = vocabulary.argKinds ?? {};
  for (const [kind, def] of Object.entries(argKinds)) {
    const what = `The slot "${kind}"`;
    if (!/^[a-z][a-z_]*$/.test(kind))
      say(`${what} should be named in small letters, like "blocks".`);
    if (Object.hasOwn(SCRIPT_CORE_ARG_LIMITS, kind))
      say(`${what} is one of Splat Script's own, so a game can't have it.`);
    if (def.type === "number") {
      if (def.units?.length) words(`${what}, in "units",`, def.units);
      if (def.price && !def.unit)
        say(`${what} is a price, so it needs "unit".`);
      if (def.step !== undefined && !(def.step > 0))
        say(`${what} has a step that should be above 0.`);
      if (def.where) words(`${what}, in "where",`, Object.values(def.where));
    }
  }

  const slots = new Set([
    ...Object.keys(SCRIPT_CORE_ARG_LIMITS),
    ...Object.keys(argKinds),
  ]);
  const entityKeys = new Set(
    entities.map((entity) => entity.id.trim().toLowerCase()),
  );
  const listed = vocabulary.words ?? [];
  once(
    "The word",
    listed.map((word) => word.id),
  );
  for (const word of listed) {
    const what = `The word "${word.id}"`;
    if (isScriptCoreWord(word.id)) {
      const core = SCRIPT_CORE_WORDS[word.id];
      if (
        word.kind !== core.kind ||
        word.patterns.join("\n") !== core.patterns.join("\n")
      )
        say(
          `${what} is one of Splat Script's own, so it keeps the language's patterns. Spread it from SCRIPT_CORE_WORDS.`,
        );
    }
    for (const pattern of word.patterns) {
      if (!pattern.replace(/\{[^}]*\}\S*/g, "").trim())
        say(`${what} has the pattern "${pattern}", which has no words.`);
      const kept = isScriptCoreWord(word.id) ? undefined : keptStart(pattern);
      if (kept) say(`${what} starts with "${kept}". ${KEPT_WORD}`);
      for (const [, name] of pattern.matchAll(/\{([^}]*)\}/g))
        if (!slots.has(name) && !entityKeys.has(name.trim().toLowerCase()))
          say(
            `${what} has {${name}} in "${pattern}", which is no slot or entity.`,
          );
      // A step gets each slot by its name, so a second one would take the
      // first one's place. {Hero} and the like are only words.
      const names = [...pattern.matchAll(/\{([^}]*)\}/g)].map(
        ([, name]) => name,
      );
      for (const name of new Set(names))
        if (slots.has(name) && names.indexOf(name) !== names.lastIndexOf(name))
          say(
            `${what} has {${name}} twice in "${pattern}", and a step can only get one.${
              name === "text" ? " Use {value} for the second." : ""
            }`,
          );
      // The reader takes "for 5 seconds" off the end of a line first.
      if (
        word.kind !== "event" &&
        !isScriptCoreWord(word.id) &&
        /\sfor \{seconds\}\s*$/.test(pattern)
      )
        say(
          `${what} has "for {seconds}" in "${pattern}", which the language reads itself. Leave it out, and give the word "forIsSeconds".`,
        );
      if (/\{choice\}/.test(pattern) && !word.choices?.length)
        say(`${what} has {choice} in "${pattern}", but no choices.`);
    }
    owners(what, word.owners);
    for (const test of word.hiddenFrom ?? [])
      owners(`${what}, in "hiddenFrom",`, test.traits);
    for (const [choice, each] of Object.entries(word.choiceOwners ?? {})) {
      if (!word.choices?.includes(choice))
        say(
          `${what} has owners for "${choice}", which isn't one of its choices.`,
        );
      owners(`${what}, for "${choice}",`, each);
    }
    for (const kind of Object.keys(word.limits ?? {}))
      if (!slots.has(kind))
        say(`${what} has limits for "${kind}", which is no slot.`);
  }

  const thingKinds = vocabulary.thingKinds ?? [];
  once(
    "The kind of thing",
    thingKinds.map((kind) => kind.id),
  );
  const kindIds = new Set(["thing", ...thingKinds.map((kind) => kind.id)]);
  for (const kind of thingKinds) {
    // "words" and "number" are what a list of plain values holds, and
    // "thing" is the language's own widest kind.
    if (kind.id === "thing" || kind.id === "words" || kind.id === "number")
      say(`The kind of thing "${kind.id}" has a name the language uses.`);
    if (kind.parent !== undefined && !kindIds.has(kind.parent))
      say(
        `The kind of thing "${kind.id}" is a kind of "${kind.parent}", which isn't a kind.`,
      );
    if (kind.parent === kind.id)
      say(`The kind of thing "${kind.id}" is a kind of itself.`);
  }

  const codes = new Set([
    ...Object.keys(SCRIPT_MESSAGES),
    ...Object.keys(vocabulary.messages ?? {}),
  ]);
  /** Says when something names a message there isn't. */
  const message = (what: string, code: string | undefined) => {
    if (code !== undefined && !codes.has(code))
      say(`${what} names the message "${code}", which isn't one.`);
  };
  for (const trait of traits)
    message(`The owner trait "${trait.key}"`, trait.message);
  for (const [kind, def] of Object.entries(argKinds))
    if (def.type === "name") {
      message(`The slot "${kind}"`, def.messages?.unknown);
      message(`The slot "${kind}"`, def.messages?.none);
    }
  for (const word of listed)
    message(`The word "${word.id}"`, word.valueLetters?.message);

  const checks = vocabulary.checks ?? [];
  once(
    "The check",
    checks.map((check) => check.id),
  );
  for (const check of checks) {
    const what = `The check "${check.id}"`;
    owners(what, check.owners);
    for (const test of check.hiddenFrom ?? [])
      owners(`${what}, in "hiddenFrom",`, test.traits);
    for (const pattern of [
      ...(check.patterns ?? []),
      ...(check.opposite ?? []),
    ]) {
      if (!pattern.replace(/\{[^}]*\}/g, "").trim())
        say(`${what} has the pattern "${pattern}", which has no words.`);
      const kept = keptStart(pattern);
      if (kept) say(`${what} starts with "${kept}". ${KEPT_WORD}`);
    }
    if (check.opposite?.length && !check.patterns?.length)
      say(`${what} has an opposite, so it needs "patterns" too.`);
    message(what, check.message);
  }
  for (const property of properties) {
    const what = `The property "${property.key}"`;
    const { check } = property;
    if (!check) continue;
    if (
      check.choicesOf !== undefined &&
      !listed.some((word) => word.id === check.choicesOf)
    )
      say(
        `${what} has the choices of "${check.choicesOf}", which isn't a word.`,
      );
    for (const test of check.numberFor ?? [])
      owners(`${what}, in "numberFor",`, test.traits);
    message(what, check.choicesMessage);
  }
  for (const entity of entities) {
    if (entity.they && entity.word === undefined)
      say(`The entity {${entity.id}} can be "they", so it needs "word".`);
    owners(`The entity {${entity.id}}`, entity.owners);
    message(`The entity {${entity.id}}`, entity.message);
  }
  for (const [index, reader] of (vocabulary.sharedReaders ?? []).entries())
    for (const [trait, value] of Object.entries(reader))
      owners(`Shared reader ${index + 1}`, { [trait]: [value] });
  for (const test of [
    ...(vocabulary.everyRule ?? []),
    ...(vocabulary.familyRules?.notFor ?? []),
    ...(vocabulary.familyRules?.noTip ?? []),
  ])
    owners("An owner test", test.traits);
  if (vocabulary.window) {
    owners("The window", vocabulary.window.owner);
    owners(`The window, in "others",`, vocabulary.window.others);
    owners(`The window, in "placed",`, vocabulary.window.placed);
    if (!Object.keys(vocabulary.window.owner).length)
      say("The window needs an owner: the one script that is the window's.");
  }
  for (const word of vocabulary.checkThingWords ?? [])
    words(
      "A check's thing word",
      typeof word === "string" ? [word] : [word.word, word.needs],
    );
  for (const [part, list] of Object.entries(vocabulary.colors ?? {}))
    for (const each of list)
      if (
        !each.trim() ||
        each !== each.toLowerCase() ||
        (part !== "checkFunctions" && /\s/.test(each))
      )
        say(
          part === "checkFunctions"
            ? `The colors' check function "${each}" should be in small letters.`
            : `The colors' ${part} word "${each}" should be one word in small letters.`,
        );
  // A unit can be a sign, like "%".
  for (const unit of vocabulary.checkUnits ?? [])
    if (!unit.trim() || /\s/.test(unit) || unit !== unit.toLowerCase())
      say(`A check's unit "${unit}" should be one word in small letters.`);

  for (const code of Object.keys(vocabulary.messages ?? {})) {
    if (isHostMessageCode(code)) {
      if (!code.startsWith(`${vocabulary.name}/`))
        say(
          `The message "${code}" is the game's own, so its code starts with "${vocabulary.name}/".`,
        );
    } else if (!Object.hasOwn(SCRIPT_MESSAGES, code))
      say(`The message "${code}" isn't one of Splat Script's codes.`);
  }

  const notData = functionIn(vocabularyData(vocabulary), "vocabulary");
  if (notData) say(`${notData} is a function. A vocabulary is plain data.`);
  return problems;
}

/**
 * A vocabulary's data, without its hooks: what can be written to a file
 * and read back. A tool that holds only this still splits, colors and
 * formats the game's scripts as the game does; it reads their lines too,
 * though without the game's own notes on them.
 */
export function vocabularyData<V extends Vocabulary>(
  vocabulary: V,
): Omit<V, "hooks"> {
  const data: Partial<V> = { ...vocabulary };
  delete data.hooks;
  return data as Omit<V, "hooks">;
}

/** Where a function hides in what should be plain data, if one does. */
function functionIn(value: unknown, path: string): string | undefined {
  if (typeof value === "function") return path;
  if (value === null || typeof value !== "object") return undefined;
  for (const [key, each] of Object.entries(value)) {
    const found = functionIn(
      each,
      Array.isArray(value) ? `${path}[${key}]` : `${path}.${key}`,
    );
    if (found) return found;
  }
  return undefined;
}

/**
 * A vocabulary, checked: it is given back as it came, or an error says
 * everything that is wrong with it. Write a vocabulary through this, so a
 * slip in it is found when the game starts, not when a script is read.
 */
export function defineVocabulary<const V extends Vocabulary>(vocabulary: V): V {
  const problems = vocabularyProblems(vocabulary);
  if (problems.length)
    throw new Error(
      `The Splat Script vocabulary "${vocabulary.name}" has ${problems.length === 1 ? "a problem" : `${problems.length} problems`}:\n` +
        problems.map((problem) => `- ${problem}`).join("\n"),
    );
  return vocabulary;
}
