/**
 * The things every Splat Labs script can name without them being on the
 * map: built-in IDs. `{Hero}` is the hero who set off the event a rule is
 * for; `{Heroes}` is every hero, as a family: `all {Heroes} …`, `when any
 * {Heroes} …`, `the remaining {Heroes}`. `{Heros}` reads as `{Heroes}`.
 * `{Enemies}` is every enemy in the hero's level, as a family, a boss
 * counted once. These names, and `{Boss}` (a boss's own body in its
 * scripts), can't be an ID or a family's name.
 */
import { scriptIdKey, type EntityDef } from "@splatlabsgames/splat-script";

/** How scripts write the built-in IDs. */
export const HERO_SCRIPT_ID = "Hero";
export const HEROES_SCRIPT_ID = "Heroes";
export const ENEMIES_SCRIPT_ID = "Enemies";
/** `{Game}`: the game itself. */
export const GAME_SCRIPT_ID = "Game";

/** `{Hero}` as scriptIdKey gives it. */
export const HERO_KEY = scriptIdKey(HERO_SCRIPT_ID);
/** `{Heroes}` as scriptIdKey gives it. */
export const HEROES_KEY = scriptIdKey(HEROES_SCRIPT_ID);
/** `{Enemies}` as scriptIdKey gives it. */
export const ENEMIES_KEY = scriptIdKey(ENEMIES_SCRIPT_ID);
/** `{Game}` as scriptIdKey gives it. */
export const GAME_KEY = scriptIdKey(GAME_SCRIPT_ID);

/** `{this one}`: in a `repeat all {Ghosts}` loop, the member the round is on. */
export const THIS_ONE_SCRIPT_ID = "this one";
export const THIS_ONE_KEY = scriptIdKey(THIS_ONE_SCRIPT_ID);

/**
 * In a block's script: `{Blocks}` is every block of its unit, as a family,
 * and `{First Block}`, `{Middle Block}`, `{Last Block}` are blocks of it in
 * reading order.
 */
export const BLOCKS_SCRIPT_ID = "Blocks";
export const BLOCKS_KEY = scriptIdKey(BLOCKS_SCRIPT_ID);
export const FIRST_BLOCK_SCRIPT_ID = "First Block";
export const MIDDLE_BLOCK_SCRIPT_ID = "Middle Block";
export const LAST_BLOCK_SCRIPT_ID = "Last Block";
export const FIRST_BLOCK_KEY = scriptIdKey(FIRST_BLOCK_SCRIPT_ID);
export const MIDDLE_BLOCK_KEY = scriptIdKey(MIDDLE_BLOCK_SCRIPT_ID);
export const LAST_BLOCK_KEY = scriptIdKey(LAST_BLOCK_SCRIPT_ID);

/** `{First Block}`, `{Middle Block}` or `{Last Block}`. */
export function isUnitBlockKey(key: string): boolean {
  return (
    key === FIRST_BLOCK_KEY ||
    key === MIDDLE_BLOCK_KEY ||
    key === LAST_BLOCK_KEY
  );
}

/** `{Blocks}`. */
export function isBlocksKey(key: string): boolean {
  return key === BLOCKS_KEY;
}

/** Names nothing in a game can have as its ID, a family's name too. */
export const RESERVED_SCRIPT_IDS: readonly string[] = [
  HERO_SCRIPT_ID,
  HEROES_SCRIPT_ID,
  "Heros",
  ENEMIES_SCRIPT_ID,
  GAME_SCRIPT_ID,
  "Boss",
  THIS_ONE_SCRIPT_ID,
  BLOCKS_SCRIPT_ID,
  FIRST_BLOCK_SCRIPT_ID,
  MIDDLE_BLOCK_SCRIPT_ID,
  LAST_BLOCK_SCRIPT_ID,
];

const RESERVED_KEYS = new Set(RESERVED_SCRIPT_IDS.map(scriptIdKey));

/** Whether `id` (as written, or as scriptIdKey gives it) is a reserved name. */
export function isReservedScriptId(id: string): boolean {
  const key = scriptIdKey(id);
  // "trigger…": `{trigger id}` and anything like it are the scripts' own.
  return RESERVED_KEYS.has(key) || key.startsWith("trigger");
}

/** The red note for a reserved name typed as an ID, or a family's name. */
export function reservedScriptIdProblem(id: string): string | null {
  if (!isReservedScriptId(id)) return null;
  return scriptIdKey(id).startsWith("trigger")
    ? `An ID can't start with "trigger": scripts use that word. Try another.`
    : `{${id.trim()}} is a name scripts already use. Try another.`;
}

/** `{Heroes}`, or the `{Heros}` slip. */
export function isHeroesKey(key: string): boolean {
  return key === HEROES_KEY || key === "heros";
}

/** `{Hero}`. */
export function isHeroKey(key: string): boolean {
  return key === HERO_KEY;
}

/** `{Game}`: the game itself, the only way to name it. */
export function isGameKey(key: string): boolean {
  return key === GAME_KEY;
}

/** `{Enemies}`: every enemy in the hero's level. */
export function isEnemiesKey(key: string): boolean {
  return key === ENEMIES_KEY;
}

/** A block's own unit is only a block's script's to name. */
const BLOCKS_OWN = {
  owners: { character: ["block"] },
  message: "splat-labs/block-own-id",
} as const;

/**
 * The built-in IDs as Splat Script reads them. "hero" is also a plain word
 * for `{Hero}`: "the hero's row", "my distance to the hero".
 */
export const SPLAT_LABS_ENTITIES: readonly EntityDef[] = [
  {
    id: HERO_SCRIPT_ID,
    word: "hero",
    plainWord: "hero",
    splitsVariable: true,
    // "the {Hero} is near the {Well} and they have 5 coins".
    they: true,
    one: true,
    type: { pointer: "character" },
  },
  {
    id: HEROES_SCRIPT_ID,
    plainWord: "heroes",
    also: ["Heros"],
    group: true,
    type: { list: "character" },
    notOne: "splat-labs/property-heroes",
  },
  {
    id: ENEMIES_SCRIPT_ID,
    group: true,
    type: { list: "character" },
    notOne: "splat-labs/property-enemies",
  },
  { id: GAME_SCRIPT_ID, type: { pointer: "game" } },
  { id: THIS_ONE_SCRIPT_ID, each: true, type: { pointer: "thing" } },
  { id: BLOCKS_SCRIPT_ID, group: true, type: { list: "block" }, ...BLOCKS_OWN },
  { id: FIRST_BLOCK_SCRIPT_ID, type: { pointer: "block" }, ...BLOCKS_OWN },
  { id: MIDDLE_BLOCK_SCRIPT_ID, type: { pointer: "block" }, ...BLOCKS_OWN },
  { id: LAST_BLOCK_SCRIPT_ID, type: { pointer: "block" }, ...BLOCKS_OWN },
];
