/**
 * Words: the phrases a script's lines are made of ("run away 3 blocks",
 * "when I start"), and who can say each one. A game lists its words in its
 * vocabulary; the language adds its own (core-words.ts) and reads a line
 * against them all (phrases.ts).
 */
import type { SplatScript } from "./language";

/**
 * An event starts a rule ("when I get hit"); a mode is what its owner keeps
 * doing ("chase the {Hero}"); a step happens once ("wait 1 second"); a look
 * word changes the owner itself ("my opacity is 50"), and is the one kind
 * that can also stand outside a rule, to set the owner up; a remember word
 * keeps a value ("@count is 0").
 */
export type ScriptWordKind = "event" | "mode" | "step" | "look" | "remember";

/** The least and the most a number can be. */
export type ScriptArgLimits = { min: number; max: number };

/**
 * The slots every vocabulary has, written `{seconds}` and so on in a
 * pattern.
 */
export type ScriptCoreArgKind =
  | "seconds"
  | "percent"
  | "text"
  /** One of the word's `choices`. */
  | "choice"
  /** `@name`. */
  | "variable"
  /** A number, words in quotes, yes, no, nothing, an ID or a `@variable`. */
  | "value"
  /**
   * Answers to pick from: `yes or no`, or `"yes", "maybe", "no"`. A bare
   * yes or no stores the yes or no value; words in quotes store the words.
   */
  | "answers"
  /** A plain whole number. */
  | "count"
  /** A thing's or place's ID in braces, `{Old well}`. */
  | "id"
  /**
   * Two whole numbers, `1 to 100`, each a number or a `@variable`: `value`
   * and `valueTo`.
   */
  | "range";

/** The usual limits for each of the language's slots; text is a count of letters. */
export const SCRIPT_CORE_ARG_LIMITS: Record<
  ScriptCoreArgKind,
  ScriptArgLimits
> = {
  seconds: { min: 0, max: 30 },
  percent: { min: 1, max: 99 },
  text: { min: 1, max: 60 },
  // A choice is one of its word's choices; it has no number.
  choice: { min: 0, max: 0 },
  variable: { min: 0, max: 0 },
  // A number a variable holds. It has room for a timestamp, the seconds
  // since 1970, until the year 2255. JavaScript holds the 6 decimal places
  // one keeps exactly up to 4 billion or so, and 5 of them past that.
  value: { min: -9_000_000_000, max: 9_000_000_000 },
  // How many answers a question offers.
  answers: { min: 2, max: 6 },
  count: { min: 1, max: 99 },
  id: { min: 0, max: 0 },
  // The ends of a random number's range, like a number a variable holds.
  range: { min: -9_000_000_000, max: 9_000_000_000 },
};

/**
 * A slot of the game's own, written `{blocks}` in a pattern.
 * - `number`: a number, with the unit words that can follow it.
 * - `catalog`: one of a list of things, by its name in quotes. A name that
 *   is nearly right is read as the one it is closest to, with a note.
 * - `name`: one of the owner's own names (see ScriptOwner.names), as the
 *   rest of the line: a name can be more than one word.
 */
export type ArgKindDef =
  | {
      type: "number";
      /** The words that can follow the number: ["block", "blocks"]. */
      units?: readonly string[];
      /** How messages write one and many: ["block", "blocks"]. Absent: the number alone. */
      unit?: readonly [one: string, many: string];
      limits: ScriptArgLimits;
      /** It only comes whole: 3 coins. */
      whole?: true;
      /**
       * "for 10 coins" at the end of a line is this many of it, a price,
       * not how long a mode goes on. It needs `unit`.
       */
      price?: true;
      /** What a line that leaves it out needs: "how many blocks". */
      needs: string;
      /**
       * How far − and + move one in the Blocks view. Absent: 1.
       */
      step?: number;
      /**
       * A number written with no unit, on a line of a word that takes
       * one of these, is one ("turn 90" is 90 degrees): Blocks gives it
       * these limits.
       */
      bare?: true;
      /**
       * Where it is written when its units are another slot's too: on a
       * line that starts with `line`, the number after `after` ("jump
       * … up 3 blocks" is how high, though "blocks" is how far).
       */
      where?: { line: string; after: string };
      /**
       * One as a line writes it, "3 blocks": what Blocks fills in when
       * it offers an ending that takes one. Absent: no ending with it is
       * offered.
       */
      example?: string;
    }
  | {
      type: "catalog";
      /** Each thing: what the reading gives (`id`) and its name as written. */
      entries: readonly { id: string; label: string }[];
      needs: string;
    }
  | {
      type: "name";
      /** Which of the owner's lists of names it is one of: "poses". */
      names: string;
      /** Names every owner has besides its own: ["normal"]. */
      also?: readonly string[];
      needs: string;
      /**
       * The codes of its messages, when the game has its own words: for a
       * name the owner doesn't have, and for an owner with no names at all.
       */
      messages?: { unknown?: string; none?: string };
    };

/**
 * Who a script belongs to, as its game tells owners apart.
 */
export type ScriptOwner = {
  /**
   * What it is, in each way the vocabulary's `ownerTraits` name:
   * `{ game: "adventure", character: "enemy" }`. A trait it leaves out
   * fits every word (a family's script, which may be any kind's).
   */
  traits: Readonly<Record<string, string>>;
  /** Facts about it that some words ask for or rule out: "attached-part". */
  tags?: readonly string[];
  /** Lists of its own names a slot can take: `{ poses: ["windup"] }`. */
  names?: Readonly<Record<string, readonly string[]>>;
  /** Words it has though a trait of its says otherwise, by word id. */
  grants?: readonly string[];
};

/** Owners picked out by what they are. Every part given must hold. */
export type OwnerTest = {
  /** For each trait named, the owner's is one of these. */
  traits?: Readonly<Record<string, readonly string[]>>;
  /** It has every one of these tags. */
  tags?: readonly string[];
  /** It has none of these tags. */
  withoutTags?: readonly string[];
  /** It has no names in any of these lists. */
  withoutNames?: readonly string[];
};

/** One way a vocabulary tells owners apart: by game, by kind of character. */
export type OwnerTraitDef = {
  /** Its name: "character". */
  key: string;
  /**
   * What it can be, and how messages name each: `{ enemy: { name:
   * "enemies" } }`. `among` says which owners can be it at all, by their
   * other traits, so a message lists only the ones that could be meant.
   */
  values: Readonly<
    Record<
      string,
      {
        name: string;
        among?: Readonly<Record<string, readonly string[]>>;
        /** How a message names one such script: "an enemy", "the game script". */
        one?: string;
        /**
         * The kind of thing such an owner is, when it is one a script can
         * hold in a @variable (`{me}`): "character".
         */
        thing?: string;
      }
    >
  >;
  /** How messages name a value that isn't listed. */
  other?: string;
  /** A word an owner was granted (ScriptOwner.grants) is its, whatever this trait says. */
  granted?: true;
  /**
   * The code of the message for a word that isn't the owner's by this
   * trait. Absent: "word.wrong-owner".
   */
  message?: string;
  /**
   * Only owners like this have the trait at all (a kind of object is an
   * object's). A word that is for some of its values is no word to
   * anyone else, who can give a function its name.
   */
  scoped?: Readonly<Record<string, readonly string[]>>;
};

/** One phrase a script can say. */
export type WordDef<Id extends string = string> = {
  id: Id;
  kind: ScriptWordKind;
  /**
   * The ways to write it. The first is how it is shown; `{blocks}`,
   * `{seconds}`, `{percent}` and `{text}` stand for what the kid fills in,
   * and `{Hero}` for an entity of the vocabulary's.
   */
  patterns: readonly string[];
  /** What clicking it in a word list adds: the first pattern, filled in. */
  example: string;
  /** One line for a word list and a help page. */
  help: string;
  /**
   * Who can say it: for each trait named, the owner's must be one of
   * these. Absent: everyone.
   */
  owners?: Readonly<Record<string, readonly string[]>>;
  /**
   * Owners it is never offered to, though a line of theirs that says it
   * still reads: any one of these that holds hides it.
   */
  hiddenFrom?: readonly OwnerTest[];
  /** Tighter limits than the usual ones for its numbers, by slot. */
  limits?: Readonly<Record<string, ScriptArgLimits>>;
  /** What its `{choice}` can be. */
  choices?: readonly string[];
  /** Choices only some owners have: a choice missing here is everyone's. */
  choiceOwners?: Readonly<
    Record<string, Readonly<Record<string, readonly string[]>>>
  >;
  /**
   * Its choice can come from a value ("my weapon is @old"), read when the
   * line runs.
   */
  choiceFromValue?: true;
  /**
   * Its step reads the property on a line like "say my row" by itself, so
   * the language doesn't work it out into the words. The game's line hooks
   * hand it on.
   */
  readsValue?: true;
  /** A rule the game starts: what its message brings, like `message power-up`. */
  brings?: readonly string[];
  /**
   * A rule the game starts at one thing among those that share its
   * owner's script: its `{message target}` is that thing.
   */
  target?: true;
  /** It can change slowly: "over 2 seconds", "slowly" (see SCRIPT_GLIDES). */
  glides?: true;
  /**
   * A move that goes a set way: it takes "over N seconds", "slowly" and
   * a timing, "with ease-in".
   */
  timed?: true;
  /**
   * Its seconds can be a range, "2 to 4 seconds": a new time is picked
   * from it each time. A mode's "for" and a glide's "over" always can.
   */
  secondsRange?: true;
  /**
   * "for N seconds" after it is its own `{seconds}` (a banner's "for 2
   * seconds" is how long it stays up), kept within these limits. The
   * language reads that ending itself, so leave it out of the patterns.
   */
  forIsSeconds?: ScriptArgLimits;
  /** How long its "over N seconds" can be, when not the usual. */
  overLimits?: ScriptArgLimits;
  /**
   * A written `{value}` can have at most as many letters as its `{count}`
   * says (`usual` when the line gives no count): a longer one is cut, with
   * the message this code names.
   */
  valueLetters?: { usual: number; message: string };
  /**
   * An old way of writing it, still read so a script using it gets a fix
   * button to the new way; never offered in a word list or help.
   */
  retired?: true;
  /**
   * Another way of writing a listed word, read but not offered on its own
   * in a word list or help.
   */
  unlisted?: true;
  /**
   * It gives its `{variable}` a value, so the @variable counts as set
   * for the note on a name that looks misspelt.
   */
  sets?: true;
  /**
   * What it puts in its `{variable}`, for the notes on a @variable set
   * to two kinds of value: a "number", "words", "yes_no" or "mixed"
   * (either of the first two); its "value"; a "list" of its value's
   * kind; an "answer" the player picks or types; or a "record".
   */
  variableType?:
    | "number"
    | "words"
    | "yes_no"
    | "mixed"
    | "value"
    | "list"
    | "answer"
    | "record";
  /** It says what its `{variable}` is for the whole game: "@x starts at 0". */
  declares?: true;
  /** Its `{variable}` is the script's own, not one every script shares. */
  own?: true;
  /** With `own`: no other script can read or change it. */
  secret?: true;
  /**
   * Only some kinds of thing can do it: the kinds, and how a message says
   * so ("doors, gates and chests open"), after "only".
   */
  things?: { kinds: readonly string[]; what: string };
  /**
   * Its `{id}` is one thing, never a list: the code of the message that
   * says what to do with a list instead.
   */
  oneThing?: string;
  /**
   * A step that ends a beat: one that takes its time ("wait 1 second",
   * "jump"). Format puts a blank line after it when more steps follow.
   */
  beat?: true;
  /**
   * It can end "and go": the script goes on to the next line without
   * waiting for it to finish ("I burrow over 2 seconds and go"). Its call
   * then has `go`.
   */
  andGo?: true;
};

/** How a message names one script like the owner's: "an enemy". */
export function scriptOwnerOne(splat: SplatScript, owner: ScriptOwner): string {
  for (const trait of scriptOwnerTraits(splat)) {
    const one = trait.values[owner.traits[trait.key] ?? ""]?.one;
    if (one !== undefined) return one;
  }
  return "this script";
}

/** The kind of thing the owner is as a value (`{me}`), if it is one. */
export function scriptOwnerThing(
  splat: SplatScript,
  owner: ScriptOwner,
): string | undefined {
  for (const trait of scriptOwnerTraits(splat)) {
    const thing = trait.values[owner.traits[trait.key] ?? ""]?.thing;
    if (thing !== undefined) return thing;
  }
  return undefined;
}

/** The most letters a variable holds. */
export const SCRIPT_VALUE_MAX_LETTERS = 1000;
/** The most letters one answer to pick from can have. */
export const SCRIPT_ANSWER_MAX_LETTERS = 30;

/**
 * How a look word can end to change slowly instead of at once, and how
 * many seconds each takes. A glide never holds up the next line.
 */
export const SCRIPT_GLIDES: readonly { words: string; seconds: number }[] = [
  { words: "very quickly", seconds: 0.25 },
  { words: "quickly", seconds: 0.5 },
  { words: "very slowly", seconds: 4 },
  { words: "slowly", seconds: 2 },
];

/** "over N seconds": how long a glide can take. */
export const SCRIPT_GLIDE_LIMITS: ScriptArgLimits = { min: 0.1, max: 30 };

/**
 * Any mode can end "for N seconds": it keeps doing it that long, then goes
 * on to the next step.
 */
export const SCRIPT_MODE_FOR_LIMITS: ScriptArgLimits = { min: 0.5, max: 30 };

/**
 * "repeat N times … end": how many times it can say. With a @variable
 * ("repeat @count times"), the variable is read when the loop starts and
 * kept within these too; words or nothing count as 0, and the loop is
 * skipped.
 */
export const SCRIPT_REPEAT_LIMITS: ScriptArgLimits = { min: 1, max: 20 };
/** A "repeat" with no count, or "repeat forever": it never runs out. */
export const SCRIPT_REPEAT_FOREVER = Number.MAX_SAFE_INTEGER;

type WordTables = {
  /** Every word the reader knows, old ways of writing things among them. */
  read: readonly WordDef[];
  /** The words a script can use: what a word list and help offer. */
  listed: readonly WordDef[];
  byId: ReadonlyMap<string, WordDef>;
  traits: readonly OwnerTraitDef[];
};

function tablesOf(splat: SplatScript): WordTables {
  return splat.kept("words", () => {
    const read = splat.words;
    return {
      read,
      listed: read.filter((word) => !word.retired && !word.unlisted),
      byId: new Map(read.map((word) => [word.id, word])),
      traits: splat.vocabulary.ownerTraits ?? [],
    };
  });
}

/** Every word the reader knows, in the order a line is tried against them. */
export function scriptReadWords(splat: SplatScript): readonly WordDef[] {
  return tablesOf(splat).read;
}

/** The words a script can use, in word-list order. */
export function scriptListedWords(splat: SplatScript): readonly WordDef[] {
  return tablesOf(splat).listed;
}

/** The word with this id. Throws when there is none. */
export function scriptWordOf(splat: SplatScript, id: string): WordDef {
  const word = tablesOf(splat).byId.get(id);
  if (!word) throw new Error(`Unknown script word: ${id}`);
  return word;
}

/** The ways the vocabulary tells owners apart, in the order they are checked. */
export function scriptOwnerTraits(
  splat: SplatScript,
): readonly OwnerTraitDef[] {
  return tablesOf(splat).traits;
}

/**
 * The first trait by which a word isn't this owner's, or undefined when it
 * is theirs by every one.
 */
export function scriptWordWrongTrait(
  splat: SplatScript,
  word: Pick<WordDef, "id" | "owners">,
  owner: ScriptOwner,
): OwnerTraitDef | undefined {
  if (!word.owners) return undefined;
  return tablesOf(splat).traits.find((trait) => {
    const allowed = word.owners?.[trait.key];
    const own = owner.traits[trait.key];
    return (
      allowed !== undefined &&
      own !== undefined &&
      !allowed.includes(own) &&
      !(trait.granted && owner.grants?.includes(word.id))
    );
  });
}

/** Whether an owner is one a test picks out. */
export function scriptOwnerIs(owner: ScriptOwner, test: OwnerTest): boolean {
  const tags = owner.tags ?? [];
  return (
    Object.entries(test.traits ?? {}).every(([trait, values]) => {
      const own = owner.traits[trait];
      return own !== undefined && values.includes(own);
    }) &&
    (test.tags ?? []).every((tag) => tags.includes(tag)) &&
    !(test.withoutTags ?? []).some((tag) => tags.includes(tag)) &&
    !(test.withoutNames ?? []).some((names) => owner.names?.[names]?.length)
  );
}

/**
 * Whether a line of this owner's that says a word reads as it: the word
 * is theirs by every trait.
 */
export function scriptWordReads(
  splat: SplatScript,
  word: Pick<WordDef, "id" | "owners">,
  owner: ScriptOwner,
): boolean {
  return scriptWordWrongTrait(splat, word, owner) === undefined;
}

/** Whether a word is offered to this owner: in its word list, and in fixes. */
export function scriptWordFits(
  splat: SplatScript,
  word: Pick<WordDef, "id" | "owners" | "hiddenFrom">,
  owner: ScriptOwner,
): boolean {
  return (
    scriptWordReads(splat, word, owner) &&
    !(word.hiddenFrom ?? []).some((test) => scriptOwnerIs(owner, test))
  );
}

/** The words a script's owner can use, in word-list order. */
export function scriptWordsFor(
  splat: SplatScript,
  owner: ScriptOwner,
): WordDef[] {
  return tablesOf(splat).listed.filter((word) =>
    scriptWordFits(splat, word, owner),
  );
}

/** The usual limits on a slot of this kind: the language's, or the vocabulary's. */
export function scriptKindLimits(
  splat: SplatScript,
  kind: string,
): ScriptArgLimits {
  if (Object.hasOwn(SCRIPT_CORE_ARG_LIMITS, kind))
    return SCRIPT_CORE_ARG_LIMITS[kind as ScriptCoreArgKind];
  const own = splat.vocabulary.argKinds?.[kind];
  return own?.type === "number" ? own.limits : { min: 0, max: 0 };
}

/** The limits on a word's number of a kind. */
export function scriptArgLimits(
  splat: SplatScript,
  word: Pick<WordDef, "limits">,
  kind: string,
): ScriptArgLimits {
  return word.limits?.[kind] ?? scriptKindLimits(splat, kind);
}

/**
 * Everything about an owner that can change how a line of its script
 * reads, as one piece of text: what every cache of readings is keyed by,
 * so none of them can leave a part out.
 */
export function scriptOwnerKey(owner: ScriptOwner): string {
  const list = (words: readonly string[] | undefined) =>
    words ? words.join(",") : "-";
  const record = (
    each: Readonly<Record<string, string | readonly string[]>> | undefined,
  ) =>
    Object.keys(each ?? {})
      .sort()
      .map((key) => {
        const value = each![key];
        return `${key}=${typeof value === "string" ? value : value.join(",")}`;
      })
      .join(";");
  return `${record(owner.traits)}|${list(owner.tags)}|${record(owner.names)}|${list(owner.grants)}`;
}
