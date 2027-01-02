/**
 * What a script does inside a record or a list: looks up a name or a place,
 * puts a value there, and takes one out. Nothing is changed in place: each
 * gives back a new value, so two @variables never share one.
 */
import {
  isScriptList,
  isScriptNumeric,
  isScriptPointer,
  isScriptRecord,
  NOTHING,
  type ScriptListItem,
  type ScriptRecordValue,
  scriptNameIndex,
  scriptNumber,
  type ScriptValue,
  scriptValueType,
  type ScriptValueType,
  scriptValueWritten,
} from "./values";

/** The most names a record holds. */
export const SCRIPT_RECORD_MOST = 1000;

/** How deep records and lists can be inside each other. */
export const SCRIPT_RECORD_DEPTH = 10;

/** A name in a record, or a place in a list. */
export type ScriptKey = string | number;

/**
 * What a value looks up: words a name, a number a place, a thing its name.
 * Nothing else is either.
 */
export function scriptKeyOf(value: ScriptValue): ScriptKey | undefined {
  if (typeof value === "string" || typeof value === "number") return value;
  return isScriptPointer(value) ? value.name : undefined;
}

/** A place in a list, from 0, or -1 when it has none there. */
function placeIn(list: readonly unknown[], key: ScriptKey): number {
  if (!isScriptNumeric(key)) return -1;
  const place = Math.round(scriptNumber(key));
  return place >= 1 && place <= list.length ? place - 1 : -1;
}

/** What a record has under a name, or a list at a place; else nothing. */
export function scriptInside(value: ScriptValue, key: ScriptKey): ScriptValue {
  if (isScriptRecord(value))
    return value.record[scriptNameIndex(value, key)]?.[1] ?? NOTHING;
  if (isScriptList(value)) return value[placeIn(value, key)] ?? NOTHING;
  return NOTHING;
}

/** How deep lists and records are inside each other in a value. */
export function scriptDepth(value: ScriptValue): number {
  return depthOf(value);
}

/** How many records and lists are inside each other, this one too. */
function depthOf(value: ScriptValue): number {
  const inside = isScriptRecord(value)
    ? value.record.map(([, one]) => one)
    : isScriptList(value)
      ? value
      : undefined;
  if (!inside) return 0;
  return (
    1 + inside.reduce<number>((most, one) => Math.max(most, depthOf(one)), 0)
  );
}

/**
 * Why values can't go in a list with these others, if they can't. A list
 * holds one kind of value, unless `was`, the list before, had more already,
 * as one from JSON may.
 */
export function scriptListClash(
  others: readonly ScriptListItem[],
  added: readonly ScriptListItem[],
  was: readonly ScriptListItem[] = others,
): { holds: string; is: string } | undefined {
  // Nothing fits a list of any kind.
  const all = [...others, ...added].filter((item) => item !== null);
  const first = all[0];
  if (first === undefined || isMixed(was)) return undefined;
  const holds = scriptValueType(first);
  const wrong = all.find((item) => scriptValueType(item) !== holds);
  return wrong === undefined
    ? undefined
    : { holds: KINDS[holds][1], is: KINDS[scriptValueType(wrong)][0] };
}

/**
 * Whether a value can go in a list at all. Yes, no, nothing and another list
 * only go where there are some already, or many kinds: in one from JSON. A
 * list in a list never has things in it.
 */
export function scriptListTakes(
  list: readonly ScriptListItem[],
  value: ScriptValue,
): boolean {
  const kind = scriptValueType(value);
  if (isScriptList(value) && value.some(isScriptPointer)) return false;
  // Yes and no go in as words do. Nothing and a list are only put where
  // there is one already, or many kinds, as it always was: a written list
  // is how a new one gets them.
  return (
    (kind !== "nothing" && kind !== "list") ||
    isMixed(list) ||
    list.some((one) => scriptValueType(one) === kind)
  );
}

/** More than one kind of value, not counting nothing, which fits any. */
function isMixed(list: readonly ScriptListItem[]): boolean {
  const some = list.filter((one) => one !== null);
  const first = some[0];
  return (
    first !== undefined &&
    some.some((one) => scriptValueType(one) !== scriptValueType(first))
  );
}

/** What messages call one of a kind of value, and a list's worth. */
const KINDS: Readonly<
  Record<ScriptValueType, readonly [one: string, many: string]>
> = {
  words: ["words", "words"],
  number: ["a number", "numbers"],
  pointer: ["a thing", "things"],
  record: ["a record", "records"],
  list: ["a list", "lists"],
  yes_no: ["yes or no", "yes and no"],
  nothing: ["nothing", "nothing"],
};

/** The first thing in a value, which a record can't hold. */
function thingIn(value: ScriptValue): ScriptValue | undefined {
  if (isScriptPointer(value)) return value;
  // (A record never has one, nor a list in a list.)
  return isScriptList(value) ? value.find(isScriptPointer) : undefined;
}

/** A change that can't be made, and why, for the script log. */
class Refused extends Error {}

/** What can hold no thing: neither can what is inside them. */
type ThingLess = "a record" | "a list in a list";

type Changed = {
  value: ScriptValue;
  /** Names on the way that weren't there beside the others, and are now. */
  made: string[];
};

function changed(
  root: ScriptValue,
  keys: readonly ScriptKey[],
  /** What the last key gets; undefined takes it out. */
  put: ScriptValue | undefined,
): Changed | { why: string } {
  const made: string[] = [];

  const withKey = (
    now: ScriptValue,
    at: number,
    /** What it is in that can hold no thing, if anything. */
    holder: ThingLess | undefined,
  ): ScriptValue => {
    const key = keys[at]!;
    const last = at === keys.length - 1;
    if (isScriptList(now)) {
      const place = placeIn(now, key);
      if (place < 0)
        throw new Refused(
          `there's no place ${key} in a list of ${now.length === 1 ? "1 value" : `${now.length} values`}`,
        );
      const others = now.filter((_, index) => index !== place);
      if (last && put === undefined) return others;
      const next = inside(
        now[place]!,
        at,
        holder ?? (last ? undefined : "a list in a list"),
      );
      if (!scriptListTakes(now, next))
        throw new Refused(`${scriptValueWritten(next)} can't go in a list`);
      const clash = scriptListClash(others, [next], now);
      if (clash)
        throw new Refused(
          `the list holds ${clash.holds}, and ${scriptValueWritten(next)} is ${clash.is}`,
        );
      return now.map((one, index) => (index === place ? next : one));
    }
    // Nothing becomes a record, for a name. A number is a place in a list,
    // and there is no list.
    if (now === NOTHING && put !== undefined) {
      if (typeof key === "number")
        throw new Refused(`there's nothing there to have a place ${key}`);
    } else if (!isScriptRecord(now))
      throw new Refused(
        now === NOTHING
          ? `there's nothing to take "${key}" out of`
          : `${scriptValueWritten(now)} has nothing inside it`,
      );
    const names = now === NOTHING ? [] : now.record;
    const index = now === NOTHING ? -1 : scriptNameIndex(now, key);
    if (last && put === undefined) {
      if (index < 0) throw new Refused(`it has no "${key}"`);
      return { record: names.filter((_, one) => one !== index) };
    }
    // One more name beside others may have a typo in it.
    if (!last && index < 0 && names.length > 0) made.push(String(key));
    const next = inside(names[index]?.[1] ?? NOTHING, at, "a record");
    if (index < 0 && names.length >= SCRIPT_RECORD_MOST)
      throw new Refused(`a record holds ${SCRIPT_RECORD_MOST} names`);
    // (`inside` lets no thing into a record.)
    const value = next as ScriptRecordValue;
    return {
      record:
        index < 0
          ? [...names, [String(key), value]]
          : names.map((one, each) => (each === index ? [one[0], value] : one)),
    };
  };

  /** What is at the key `at` now, once what comes after it is done. */
  const inside = (
    now: ScriptValue,
    at: number,
    holder: ThingLess | undefined,
  ): ScriptValue => {
    if (at < keys.length - 1) return withKey(now, at + 1, holder);
    const thing = holder ? thingIn(put!) : undefined;
    if (thing !== undefined)
      throw new Refused(
        `${holder} can't hold ${scriptValueWritten(thing)}. Keep its name in quotes instead`,
      );
    return put!;
  };

  try {
    const value = withKey(root, 0, undefined);
    if (depthOf(value) > SCRIPT_RECORD_DEPTH)
      throw new Refused(
        `records and lists can be ${SCRIPT_RECORD_DEPTH} deep inside each other`,
      );
    return { value, made };
  } catch (refused) {
    if (!(refused instanceof Refused)) throw refused;
    return { why: refused.message };
  }
}

/** `root` with a value at the end of a path of names and places, or why not. */
export function scriptWith(
  root: ScriptValue,
  keys: readonly ScriptKey[],
  value: ScriptValue,
): Changed | { why: string } {
  return changed(root, keys, value);
}

/** `root` without what is at the end of a path, or why it can't be taken out. */
export function scriptWithout(
  root: ScriptValue,
  keys: readonly ScriptKey[],
): Changed | { why: string } {
  return changed(root, keys, undefined);
}

/** A value as JSON, a record's names in their own order. */
export function scriptValueJson(value: ScriptValue): string {
  if (isScriptRecord(value))
    return `{${value.record
      .map(([name, one]) => `${JSON.stringify(name)}: ${scriptValueJson(one)}`)
      .join(", ")}}`;
  if (isScriptList(value))
    return `[${value.map((one) => scriptValueJson(one)).join(", ")}]`;
  return JSON.stringify(isScriptPointer(value) ? value.name : value);
}
