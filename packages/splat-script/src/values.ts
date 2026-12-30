/**
 * What a Splat Script value can be, and everything each kind knows about
 * itself, in one place: how a script writes
 * it, how `say` shows it, what it counts as in math, how `is` compares it,
 * and what kids call it. A new type is a new entry here, not an `if` in
 * every helper.
 *
 * Every value is plain JSON, because @variables go wherever the game goes:
 * the hero's state, the online match and saves.
 */

/**
 * A thing an ID in braces names, as placed: `{Slime King}`, `{trigger id}`,
 * `{this one}`. It points at the thing on the map, not one life of it, so
 * it still works after Try again and a respawn.
 */
export type ScriptPointer<Kind extends string = string> = {
  /** What kind of thing it is, as the game's vocabulary names its kinds. */
  pointer: Kind;
  /**
   * The thing, as its game knows it: a map object's id, a block's
   * "block:column,row" (where it was painted), a level's key.
   */
  ref: string;
  /** How `say` shows it: its ID, or what it is ("Slime"). */
  name: string;
  /**
   * The level it's placed in (scriptIdKey of the level's name), for a
   * thing on a map: map object ids can be the same in two levels, so a
   * pointer kept from another level isn't taken for one here. None for the
   * hero, places and the game.
   */
  level?: string;
};

/** A pointer to a thing. */
export function scriptPointer<Kind extends string>(
  pointer: Kind,
  ref: string,
  name: string,
  level?: string,
): ScriptPointer<Kind> {
  return level === undefined
    ? { pointer, ref, name }
    : { pointer, ref, name, level };
}

/**
 * A record: values by name, in the order their names were made. Pairs and
 * not an object, so any words can be a name ("__proto__" too).
 */
export type ScriptRecord = {
  readonly record: readonly (readonly [
    name: string,
    value: ScriptRecordValue,
  ])[];
};

/** What a record holds under a name: anything but a thing. */
export type ScriptRecordValue =
  ScriptLiteral | ScriptRecord | readonly ScriptRecordValue[];

/**
 * One value in a list. One that a script makes holds things, words, numbers
 * or records; one from JSON can hold any value but a thing.
 */
export type ScriptListItem<Kind extends string = string> =
  ScriptPointer<Kind> | ScriptLiteral | ScriptRecord | ScriptList<Kind>;

/**
 * A list: things (a family in reading order, top row first, left to right),
 * words, numbers or records. A list a script makes keeps one kind of value;
 * the notes on a script see to that. One that came from JSON may not.
 */
export type ScriptList<Kind extends string = string> =
  readonly ScriptListItem<Kind>[];

/** The most values a list holds. */
export const SCRIPT_LIST_MOST = 1000;

/** The things in a list, leaving out anything else. */
export function scriptListThings<Kind extends string>(
  list: ScriptList<Kind>,
): ScriptPointer<Kind>[] {
  return list.filter((one): one is ScriptPointer<Kind> => isScriptPointer(one));
}

/** A value a script can write as it is: 3, "words", yes, no or nothing. */
export type ScriptLiteral = number | string | boolean | null;

/**
 * A value a script can hold: a number, words, yes or no, nothing (null:
 * never set, or cleared), a pointer, a list or a record.
 */
export type ScriptValue<Kind extends string = string> =
  ScriptLiteral | ScriptPointer<Kind> | ScriptList<Kind> | ScriptRecord;

/** The kinds of value, one entry each in SCRIPT_TYPES. */
export type ScriptValueType =
  "number" | "words" | "yes_no" | "nothing" | "pointer" | "list" | "record";

/** Nothing: never set, or cleared. */
export const NOTHING = null;

export function isScriptPointer<Kind extends string>(
  value: ScriptValue<Kind>,
): value is ScriptPointer<Kind> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "pointer" in value
  );
}

export function isScriptList<Kind extends string>(
  value: ScriptValue<Kind>,
): value is ScriptList<Kind> {
  return Array.isArray(value);
}

export function isScriptRecord<Kind extends string>(
  value: ScriptValue<Kind>,
): value is ScriptRecord {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "record" in value
  );
}

/** Which kind of value this is. */
export function scriptValueType(value: ScriptValue): ScriptValueType {
  if (value === null) return "nothing";
  if (typeof value === "number") return "number";
  if (typeof value === "string") return "words";
  if (typeof value === "boolean") return "yes_no";
  if (isScriptList(value)) return "list";
  return isScriptRecord(value) ? "record" : "pointer";
}

/**
 * A number as a script writes one: digits, with a "-" in front and a
 * decimal part if it likes. Not everything JavaScript reads as a number
 * ("0x10", "1e3") is one here.
 */
const NUMBER_WORDS = /^-?(\d+(\.\d+)?|\.\d+)$/;

/** Whether words read as a number ("3", "-2.5"). */
function wordsAreNumber(words: string) {
  const trimmed = words.trim();
  return NUMBER_WORDS.test(trimmed) && Number.isFinite(Number(trimmed));
}

/** A number for words: whole, or up to six places, as variables keep it. */
function numberText(value: number) {
  return String(value);
}

/** Names joined as kids write them: "A", "A and B", "A, B and C". */
function joined(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Two pointers to the same thing. */
function samePointer(a: ScriptPointer, b: ScriptPointer) {
  return a.pointer === b.pointer && a.ref === b.ref && a.level === b.level;
}

type ScriptTypeRules<Value extends ScriptValue> = {
  /** What kids call it, in notes: "a number", "a list of things". */
  kidName: string;
  /** As a script writes it: 3, "words", yes, nothing, {Baker}. */
  written: (value: Value) => string;
  /** As `say` shows it: 3, words, yes, Baker, "Slime, Slime and Baker". */
  text: (value: Value) => string;
  /** What it counts as in math. Only numbers (and words that are one) count. */
  number: (value: Value) => number;
};

/** Every type's rules (see ScriptTypeRules). */
const SCRIPT_TYPES: {
  number: ScriptTypeRules<number>;
  words: ScriptTypeRules<string>;
  yes_no: ScriptTypeRules<boolean>;
  nothing: ScriptTypeRules<null>;
  pointer: ScriptTypeRules<ScriptPointer>;
  list: ScriptTypeRules<ScriptList>;
  record: ScriptTypeRules<ScriptRecord>;
} = {
  number: {
    kidName: "a number",
    written: numberText,
    text: numberText,
    number: (value) => value,
  },
  words: {
    kidName: "words",
    written: (value) => `"${value}"`,
    text: (value) => value,
    number: (value) => (wordsAreNumber(value) ? Number(value.trim()) : 0),
  },
  yes_no: {
    kidName: "yes or no",
    written: (value) => (value ? "yes" : "no"),
    text: (value) => (value ? "yes" : "no"),
    number: () => 0,
  },
  nothing: {
    kidName: "nothing",
    written: () => "nothing",
    text: () => "",
    number: () => 0,
  },
  pointer: {
    kidName: "a thing",
    written: (value) => `{${value.name}}`,
    text: (value) => value.name,
    number: () => 0,
  },
  list: {
    kidName: "a list",
    // A list in a list is shown in its square brackets, so that its values
    // don't run into the others.
    written: (value) =>
      value.length
        ? joined(
            value.map((one) =>
              isScriptList(one)
                ? `[${one.map((each) => scriptValueWritten(each)).join(", ")}]`
                : scriptValueWritten(one),
            ),
          )
        : "an empty list",
    text: (value) =>
      joined(
        value.map((one) =>
          isScriptList(one)
            ? `[${one.map((each) => scriptValueText(each)).join(", ")}]`
            : scriptValueText(one),
        ),
      ),
    number: () => 0,
  },
  record: {
    kidName: "a record",
    written: (value) =>
      value.record.length
        ? `a record of ${joined(value.record.map(([name]) => `"${name}"`))}`
        : "an empty record",
    text: (value) => joined(value.record.map(([name]) => name)),
    number: () => 0,
  },
};

function rulesOf(value: ScriptValue): ScriptTypeRules<ScriptValue> {
  return SCRIPT_TYPES[scriptValueType(value)] as ScriptTypeRules<ScriptValue>;
}

/** What kids call a list: "a list of words", "a list of things". */
function listKidName(list: ScriptList): string {
  const first = list[0];
  if (first === undefined) return "an empty list";
  const kind = scriptValueType(first);
  // From JSON it can hold anything.
  if (list.some((one) => scriptValueType(one) !== kind)) return "a list";
  return {
    number: "a list of numbers",
    words: "a list of words",
    record: "a list of records",
    pointer: "a list of things",
    list: "a list of lists",
    yes_no: "a list of yes and no",
    nothing: "a list of nothing",
  }[kind];
}

/** How many letters a value has as JSON, for the most a @variable holds. */
export function scriptValueSize(value: ScriptValue): number {
  if (isScriptRecord(value))
    return value.record.reduce(
      (letters, [name, one]) =>
        letters + JSON.stringify(name).length + 1 + scriptValueSize(one),
      2 + Math.max(0, value.record.length - 1),
    );
  if (isScriptList(value))
    return value.reduce<number>(
      (letters, one) => letters + scriptValueSize(one),
      2 + Math.max(0, value.length - 1),
    );
  return JSON.stringify(value).length;
}

/** A value as a script writes it: 3, "words", yes, no, nothing, {Baker}. */
export function scriptValueWritten(value: ScriptValue): string {
  return rulesOf(value).written(value);
}

/** A value shown in words, as `say` shows it: yes, no, Baker, or as it is. */
export function scriptValueText(value: ScriptValue): string {
  return rulesOf(value).text(value);
}

/** What kids call a value's type: "a number", "words", "a thing". */
export function scriptValueKidName(value: ScriptValue): string {
  return isScriptList(value) ? listKidName(value) : rulesOf(value).kidName;
}

/**
 * A value as a number, for math: words that are one count as it; other
 * words, yes, no, nothing and things count as 0.
 */
export function scriptNumber(value: ScriptValue): number {
  return rulesOf(value).number(value);
}

/** Nothing: never set, or cleared. 0, "", yes and no aren't. */
export function isNothing(value: ScriptValue): value is null {
  return value === null;
}

/** Whether a value is a number, or words that read as one ("3", "-2.5"). */
export function isScriptNumeric(value: ScriptValue): boolean {
  return (
    typeof value === "number" ||
    (typeof value === "string" && wordsAreNumber(value))
  );
}

/** How a check compares two values. */
export type ScriptValueCompare = "eq" | "lt" | "le" | "gt" | "ge";

function compareNumbers(a: number, op: ScriptValueCompare, b: number) {
  switch (op) {
    case "eq":
      return a === b;
    case "lt":
      return a < b;
    case "le":
      return a <= b;
    case "gt":
      return a > b;
    case "ge":
      return a >= b;
  }
}

/**
 * Two values compared. Numbers and words are loose: as numbers when both
 * read as one, or for "is" as words, capitals and spaces at the ends not
 * mattering; nothing is 0 next to a number, so "if @count is 0" holds
 * before anything sets it. Yes is only ever yes, and no only no. Pointers
 * are the same when they point at the same thing, and lists when they hold
 * the same things in the same order. Records are when they have the same
 * names, with the same under each, in any order. Different kinds are never
 * the same.
 */
export function scriptValuesCompare(
  left: ScriptValue,
  op: ScriptValueCompare,
  right: ScriptValue,
): boolean {
  if (left === null && isScriptNumeric(right)) left = 0;
  else if (right === null && isScriptNumeric(left)) right = 0;
  const leftType = scriptValueType(left);
  const rightType = scriptValueType(right);
  const loose = (type: ScriptValueType) =>
    type === "number" || type === "words";
  if (loose(leftType) && loose(rightType)) {
    const a = left as number | string;
    const b = right as number | string;
    if (isScriptNumeric(a) && isScriptNumeric(b))
      return compareNumbers(scriptNumber(a), op, scriptNumber(b));
    if (op !== "eq")
      return compareNumbers(scriptNumber(a), op, scriptNumber(b));
    return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  }
  if (op !== "eq" || leftType !== rightType) return false;
  if (leftType === "pointer")
    return samePointer(left as ScriptPointer, right as ScriptPointer);
  if (leftType === "list") {
    const a = left as ScriptList;
    const b = right as ScriptList;
    return (
      a.length === b.length &&
      a.every((one, at) => scriptValuesCompare(one, "eq", b[at]))
    );
  }
  if (leftType === "record") {
    const a = left as ScriptRecord;
    const b = right as ScriptRecord;
    return (
      a.record.length === b.record.length &&
      a.record.every(([name, value]) => {
        const at = scriptNameIndex(b, name);
        return at >= 0 && scriptValuesCompare(value, "eq", b.record[at]![1]);
      })
    );
  }
  return left === right;
}

const looseName = (name: string) => name.trim().toLowerCase();

/**
 * Where a name is in a record, or -1: the one with the same letters, or
 * else the first that is the same but for capitals and spaces at the ends.
 */
export function scriptNameIndex(
  record: ScriptRecord,
  name: string | number,
): number {
  const wanted = String(name);
  const exact = record.record.findIndex(([one]) => one === wanted);
  if (exact >= 0) return exact;
  const loose = looseName(wanted);
  return record.record.findIndex(([one]) => looseName(one) === loose);
}

/**
 * Whether a list holds a value: a thing (`{Baker} is in @found`), or words
 * or a number (`"Feb" is in @months`), compared as "is" compares them.
 */
export function scriptListHas(list: ScriptList, value: ScriptValue): boolean {
  if (value === null) return false;
  return list.some((one) => scriptValuesCompare(one, "eq", value));
}

/**
 * The position of the first value in a list that is `value` (from 0), or
 * -1: what `remove … from @list` takes out.
 */
export function scriptListIndex(list: ScriptList, value: ScriptValue): number {
  if (value === null) return -1;
  return list.findIndex((one) => scriptValuesCompare(one, "eq", value));
}
