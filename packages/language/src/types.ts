/**
 * The types a @variable can have, worked out before a script runs: a
 * number, words, yes or no, a record, a thing of some kind, or a list. The kinds of
 * thing are the game's (its vocabulary's `thingKinds`); "thing" is every
 * game's, and the widest.
 *
 * Only types live here; the values a running script holds are values.ts.
 */
import type { SplatScript } from "./language";

/**
 * What a list holds: things of a kind, or words, numbers or records.
 */
export type ScriptListOf<Pointer extends string = string> =
  Pointer | "words" | "number" | "record";

/** A @variable's type. */
export type ScriptType<Pointer extends string = string> =
  | "number"
  | "words"
  | "yes_no"
  | "record"
  /** A question with mixed answers: it takes anything later too. */
  | "mixed"
  | { pointer: Pointer }
  | { list: ScriptListOf<Pointer> };

/** The kind every thing is, in every game. */
export const SCRIPT_THING = "thing";

type TypeTables = {
  /** The wider kind each kind also is: a character is a thing. */
  parent: ReadonlyMap<string, string>;
  /** How messages name one of a kind, and many. */
  names: ReadonlyMap<string, readonly [one: string, many: string]>;
};

function tablesOf(splat: SplatScript): TypeTables {
  return splat.kept("types", () => {
    const kinds = splat.vocabulary.thingKinds ?? [];
    return {
      parent: new Map(
        kinds.flatMap((kind) =>
          kind.parent === undefined ? [] : [[kind.id, kind.parent] as const],
        ),
      ),
      names: new Map<string, readonly [string, string]>([
        [SCRIPT_THING, ["a thing", "things"]],
        ...kinds.map((kind) => [kind.id, kind.name] as const),
      ]),
    };
  });
}

/** Whether a list holds words, numbers or records, not things. */
export function isPlainListOf(of: string): of is "words" | "number" | "record" {
  return of === "words" || of === "number" || of === "record";
}

/** How messages name one of a kind of thing, and many: "a robot", "robots". */
export function scriptThingKindName(
  splat: SplatScript,
  kind: string,
): readonly [one: string, many: string] {
  return tablesOf(splat).names.get(kind) ?? [`a ${kind}`, `${kind}s`];
}

/** What kids call a type: "a number", "a character", "a list of things". */
export function scriptTypeName(splat: SplatScript, type: ScriptType): string {
  if (type === "number") return "a number";
  if (type === "words") return "words";
  if (type === "yes_no") return "yes or no";
  if (type === "record") return "a record";
  if (type === "mixed") return "anything";
  if ("pointer" in type) return scriptThingKindName(splat, type.pointer)[0];
  if (type.list === "words") return "a list of words";
  if (type.list === "number") return "a list of numbers";
  if (type.list === "record") return "a list of records";
  return `a list of ${scriptThingKindName(splat, type.list)[1]}`;
}

function pointerFits(splat: SplatScript, from: string, into: string) {
  return from === into || tablesOf(splat).parent.get(from) === into;
}

/** Whether a list of `from` can go where a list of `into` is wanted. */
function listFits(splat: SplatScript, from: string, into: string) {
  if (isPlainListOf(from) || isPlainListOf(into)) return from === into;
  return pointerFits(splat, from, into);
}

/** Whether a value of type `from` can go where `into` is wanted. */
export function scriptTypeFits(
  splat: SplatScript,
  from: ScriptType,
  into: ScriptType,
): boolean {
  if (into === "mixed" || from === into) return true;
  if (typeof from === "string" || typeof into === "string") return false;
  if ("pointer" in from && "pointer" in into)
    return pointerFits(splat, from.pointer, into.pointer);
  if ("list" in from && "list" in into)
    return listFits(splat, from.list, into.list);
  return false;
}

/** Whether a type is a list, whatever it holds. */
export function isScriptListType(type: ScriptType | undefined): boolean {
  return typeof type === "object" && "list" in type;
}

/** Whether a type is a list of things. */
export function isThingListType(type: ScriptType | undefined): boolean {
  return (
    typeof type === "object" && "list" in type && !isPlainListOf(type.list)
  );
}

/** What one value of a list of this type is: "words" for a list of words. */
export function scriptItemType<Pointer extends string>(
  type: ScriptType<Pointer> | undefined,
): ScriptType<Pointer> | undefined {
  if (typeof type !== "object" || !("list" in type)) return undefined;
  return isPlainListOf(type.list) ? type.list : { pointer: type.list };
}

/** A list of values of this type: a list of words for words. */
export function scriptListTypeOf<Pointer extends string>(
  type: ScriptType<Pointer> | undefined,
): ScriptType<Pointer> | undefined {
  if (type === "words" || type === "number" || type === "record")
    return { list: type };
  if (typeof type !== "object") return undefined;
  return "pointer" in type ? { list: type.pointer } : type;
}

/**
 * Two types one @variable is set to, as one: the wider of the two (a
 * character and a thing are a thing; a character and an object are both
 * things). Undefined when they can't be one: a number and words.
 */
export function joinScriptTypes(
  splat: SplatScript,
  a: ScriptType,
  b: ScriptType,
): ScriptType | undefined {
  if (scriptTypeFits(splat, a, b)) return b;
  if (scriptTypeFits(splat, b, a)) return a;
  if (typeof a === "object" && typeof b === "object") {
    const { parent } = tablesOf(splat);
    const parentA = "pointer" in a ? parent.get(a.pointer) : undefined;
    const parentB = "pointer" in b ? parent.get(b.pointer) : undefined;
    if (parentA && parentA === parentB) return { pointer: parentA };
    const listA =
      "list" in a && !isPlainListOf(a.list) ? parent.get(a.list) : undefined;
    const listB =
      "list" in b && !isPlainListOf(b.list) ? parent.get(b.list) : undefined;
    if (listA && listA === listB) return { list: listA };
  }
  return undefined;
}

/** The kind of thing a type points at, for a pointer or a list of things. */
export function scriptTypePointer<Pointer extends string>(
  type: ScriptType<Pointer> | undefined,
): Pointer | undefined {
  if (typeof type !== "object") return undefined;
  if ("pointer" in type) return type.pointer;
  return isPlainListOf(type.list) ? undefined : type.list;
}
