/**
 * IDs: the names a script uses to point at things in its game, written in
 * braces, `{Old well}`. The game says what has an ID; the language only
 * needs the names.
 *
 * Capitals and extra spaces don't count, so `{Old well}` and `{old  well}`
 * are the same thing. Braces and commas can't be in an ID.
 *
 * A part of a thing is named with words: `my {left head}` in the thing's
 * own script, `{Big Flower}'s {left head}` anywhere else. The lexer makes
 * each one ID, the thing's and the part's name with a comma between ("Big
 * Flower, left head"), which is how the rest of the code knows a part
 * (scriptThingKey). A game that has parts says so in its vocabulary.
 */

/**
 * An ID slot a @variable fills ("open @door", "@boss attack"): the
 * variable's name after a mark no written ID can have. The runner reads
 * the variable when the step runs.
 */
const SCRIPT_VARIABLE_ID = "\uE011";

/** The ID a step holds for a @variable in its ID slot. */
export function scriptVariableId(name: string): string {
  return `${SCRIPT_VARIABLE_ID}${name}`;
}

/** The @variable's name, when an ID slot holds one ("open @door"). */
export function variableOfScriptId(id: string): string | undefined {
  return id.startsWith(SCRIPT_VARIABLE_ID)
    ? id.slice(SCRIPT_VARIABLE_ID.length)
    : undefined;
}

/**
 * `me` as a value ("@x is me"): the one whose script it is, as a pointer.
 * A mark no written ID can be.
 */
export const SCRIPT_ME_ID = "\uE012me";

/** The most letters an ID can have. */
export const SCRIPT_ID_MAX = 40;

/**
 * An ID as typed, made fit to save: no braces, no commas (once a script is
 * read, a comma parts a thing's ID from its part's name), single spaces,
 * short enough.
 */
export function cleanScriptId(text: string): string {
  return text
    .replace(/[{}]/g, "")
    .replace(/,/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SCRIPT_ID_MAX)
    .trim();
}

/**
 * An ID as a script writes it in braces: cleaned like a typed ID, but a
 * comma stays, so the lexer can say how a part is written.
 */
export function cleanScriptThing(text: string): string {
  return text.split(",").map(cleanScriptId).filter(Boolean).join(", ");
}

/** How two IDs are compared: capitals and spaces don't count. */
export function scriptIdKey(id: string): string {
  let key = ID_KEYS.get(id);
  if (key === undefined) {
    key = cleanScriptId(id).toLowerCase();
    if (ID_KEYS.size >= MAX_ID_KEYS)
      ID_KEYS.delete(ID_KEYS.keys().next().value!);
    ID_KEYS.set(id, key);
  }
  return key;
}

/**
 * Keys already worked out, by the ID as written: the same few IDs are
 * compared every tick, by every script and every place.
 */
const ID_KEYS = new Map<string, string>();
const MAX_ID_KEYS = 2000;

/**
 * How a thing a script names is compared, when it may be a part:
 * `{Slime King}'s {left head}` is its owner's ID and the part's name, each
 * as scriptIdKey gives it, joined by ", ".
 */
export function scriptThingKey(id: string): string {
  return id.split(",").map(scriptIdKey).filter(Boolean).join(", ");
}

/**
 * A thing as a script writes it: `{Old well}`, and a part (an ID with a
 * comma, see scriptThingKey) `{Big Flower}'s {left head}`. A part of the
 * script's own thing, whose owner is `own` (the vocabulary's parts.own,
 * "boss"), is `my {left head}`.
 */
export function scriptThingShown(id: string, own?: string): string {
  const comma = id.indexOf(",");
  if (comma < 0) return `{${id.trim()}}`;
  const owner = id.slice(0, comma).trim();
  const part = id.slice(comma + 1).trim();
  return own !== undefined && scriptIdKey(owner) === scriptIdKey(own)
    ? `my {${part}}`
    : `{${owner}}'s {${part}}`;
}

/**
 * An ID's two halves: "Slime King, left head", as the lexer makes
 * `the {Slime King}'s {left head}`, is a thing and its part.
 */
export function idParts(value: string): [string, string | undefined] {
  const comma = value.indexOf(",");
  return comma < 0
    ? [value.trim(), undefined]
    : [value.slice(0, comma).trim(), value.slice(comma + 1).trim()];
}
