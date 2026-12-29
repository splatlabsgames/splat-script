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

/** Why a value can't go in a list with these others, if it can't. */
export function scriptListClash(
  others: readonly ScriptListItem[],
  added: readonly ScriptListItem[],
): { holds: string; is: string } | undefined {
  const first = others[0] ?? added[0];
  if (first === undefined) return undefined;
  const holds = listKind(first);
  const wrong = [...others, ...added].find((item) => listKind(item) !== holds);
  return wrong === undefined
    ? undefined
    : { holds, is: ONE_OF_KIND[listKind(wrong)] };
}

/** What kind of value goes in a list. */
function listKind(
  item: ScriptListItem,
): "words" | "numbers" | "things" | "records" {
  if (typeof item === "string") return "words";
  if (typeof item === "number") return "numbers";
  return isScriptRecord(item) ? "records" : "things";
}

const ONE_OF_KIND = {
  words: "words",
  numbers: "a number",
  things: "a thing",
  records: "a record",
} as const;

/** The first thing in a value, which a record can't hold. */
function thingIn(value: ScriptValue): ScriptValue | undefined {
  if (isScriptPointer(value)) return value;
  // (A record never has one.)
  return isScriptList(value) ? value.find(isScriptPointer) : undefined;
}

/** A change that can't be made, and why, for the script log. */
class Refused extends Error {}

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
    inRecord: boolean,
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
      const next = inside(now[place]!, at, inRecord);
      if (isScriptList(next) || next === NOTHING || typeof next === "boolean")
        throw new Refused(`${scriptValueWritten(next)} can't go in a list`);
      const clash = scriptListClash(others, [next]);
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
    const next = inside(names[index]?.[1] ?? NOTHING, at, true);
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
    inRecord: boolean,
  ): ScriptValue => {
    if (at < keys.length - 1) return withKey(now, at + 1, inRecord);
    const thing = inRecord ? thingIn(put!) : undefined;
    if (thing !== undefined)
      throw new Refused(
        `a record can't hold ${scriptValueWritten(thing)}. Keep its name in quotes instead`,
      );
    return put!;
  };

  try {
    const value = withKey(root, 0, false);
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
