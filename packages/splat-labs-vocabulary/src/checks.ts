/**
 * What a Splat Labs script can ask on an "if" line, beyond what every
 * Splat Script game can: how near things are, what the hero carries,
 * whether a door is locked or a switch on, who sent a trigger. Here are
 * what each check says once read (its atom), the list of checks for a
 * word list and help, and the words that shape an "if". The code that
 * reads them is in check-hooks.ts.
 */
import type {
  CheckDef,
  OwnerTest,
  ScriptCompare,
} from "@splatlabsgames/splat-script";

import type { SCRIPT_ITEM_NAMES } from "./names";
import type { SplatLabsCharacter, SplatLabsGame } from "./owners";
import type { SplatLabsWho } from "./place-values";
import { SCRIPT_ATTACHED_PARTS, splatLabsWordOwners } from "./words";

/** Where a burrowing enemy is: "I am underground". */
export type ScriptBurrowPhase =
  "underground" | "above ground" | "emerging" | "burrowing";

/** An Adventure's item, as the games name it in code. */
export type ScriptItemId = (typeof SCRIPT_ITEM_NAMES)[number]["id"];

/** What "the {Hero} has …" counts. */
export type ScriptHeroHas = "coins" | "shards" | "goal_keys" | "item" | "id";

/** Who can send a trigger, as "trigger is from …" checks it. */
export type ScriptTriggerFrom =
  | "me"
  | "hero"
  | "friend"
  | "enemy"
  | "boss"
  | "shop keeper"
  | "deals"
  | "game"
  | "level";

/** "trigger is from a boss": the words after "is", "a"/"an"/"the" left out. */
export const SCRIPT_TRIGGER_FROM: ReadonlyMap<string, ScriptTriggerFrom> =
  new Map([
    ["from me", "me"],
    ["from hero", "hero"],
    ["from friend", "friend"],
    ["from enemy", "enemy"],
    ["from boss", "boss"],
    ["from shop keeper", "shop keeper"],
    ["making deals", "deals"],
    ["from game", "game"],
    ["from level", "level"],
  ]);

/** The checks that are the Splat Labs games' own, as each is held once read. */
export type SplatLabsCheck =
  | { kind: "hero_within"; blocks: number }
  | { kind: "see_hero" }
  | { kind: "burrow_phase"; phase: ScriptBurrowPhase }
  /** Platformer: standing on a seesaw platform that has tipped. */
  | { kind: "tilting" }
  /** A block's "I am below the map": its unit fell out of the level. */
  | { kind: "below_map" }
  /** "I am spinning": round and round, or slowing to a stop. */
  | { kind: "spinning" }
  /**
   * Game and level scripts: what the hero carries, at least `count` of
   * it: coins, the goal's shards or keys, an item by name, or a thing by
   * its ID (a lock key's name).
   */
  | {
      kind: "hero_has";
      what: ScriptHeroHas;
      count: number;
      item?: ScriptItemId;
      /** As written, in its braces. */
      id?: string;
    }
  /**
   * Game and level scripts: "all {Heroes} are near {…}", every hero in
   * play within `blocks` of the thing with this ID (one hero is "within").
   */
  | {
      kind: "near_thing";
      id: string;
      blocks: number;
      every?: true;
    }
  /**
   * Two things within `blocks` of each other: "{Door} is within 5 blocks
   * of me", "I am near {Door}".
   */
  | { kind: "within"; who: SplatLabsWho; to: SplatLabsWho; blocks: number }
  /** Game and level scripts: the thing with this ID is locked, or open. */
  | { kind: "thing_is"; id: string; what: "locked" | "open" }
  /** "{Switch 1} is on" ("is off" is its `not`). */
  | { kind: "switch_is"; id: string }
  /**
   * Game and level scripts: how many enemies of the family with this name
   * are left in the hero's level.
   */
  | {
      kind: "family_left";
      id: string;
      op: ScriptCompare;
      value: number;
      /** "the number of {Heroes}": every hero, not only those in play. */
      every?: true;
    }
  /** "the game is online": friends play together. */
  | { kind: "online" }
  /**
   * In a `when "alarm"`: who sent the trigger, "trigger is from a boss",
   * "trigger is making deals".
   */
  | { kind: "trigger_from"; from: ScriptTriggerFrom };

/** One of the things an `if` can ask, as the games list them. */
export type ScriptCheckWord = {
  id: string;
  example: string;
  help: string;
  characters: readonly SplatLabsCharacter[];
  /** Only in these kinds of game; absent: every kind. */
  games?: readonly SplatLabsGame[];
  /** Owners it is never offered to, though they are its kind's. */
  hiddenFrom?: readonly OwnerTest[];
};

/** How near "the {Hero} is near" means, in blocks, as for villagers' "comes near". */
export const SCRIPT_HERO_NEAR_BLOCKS = 3;

const BOTH: readonly SplatLabsCharacter[] = ["enemy", "villager"];
/** Characters' and the hero script's: "my" is a body that looks some way. */
const BODIES: readonly SplatLabsCharacter[] = ["enemy", "villager", "hero"];
const EVERYONE: readonly SplatLabsCharacter[] = [
  "enemy",
  "villager",
  "game",
  "level",
  "hero",
];

/**
 * The things an `if` can ask, for the Scripts window's word list, the help
 * page and Cooper. Every example reads (a test checks).
 */
export const SCRIPT_CONDITION_WORDS: readonly ScriptCheckWord[] = [
  {
    id: "health",
    example: "if my health < 50",
    help: "Check my health, in percent, using <, >, <=, >=, == or !=.",
    characters: ["enemy"],
  },
  {
    id: "opacity",
    example: "if my opacity >= 50",
    help: "Check how solid I look, from 0 to 100.",
    characters: BODIES,
  },
  {
    id: "hue",
    example: "if my hue > 0",
    help: "Check how far round the rainbow my colors are turned, from -180 to 180.",
    characters: BODIES,
  },
  {
    id: "angle",
    example: "if my angle > 45",
    help: "Check how far I'm tilted, clockwise, from -180 to 180; 0 is upright. While I spin, it's the angle I'm at now.",
    characters: BODIES,
  },
  {
    id: "spinning",
    example: "if I am spinning",
    help: "Whether I'm spinning, or slowing down to stop.",
    characters: BODIES,
  },
  {
    id: "size",
    example: "if my size > 150",
    help: "Check how big I am, in percent of my own size: 100 is my own size.",
    characters: BODIES,
  },
  {
    id: "look",
    example: "if my look == dark",
    help: "Check whether I look light, dark, or normal (as set in Colors).",
    characters: BODIES,
  },
  {
    id: "effect",
    example: "if my effect == fire",
    help: "Check the effect round me, or “none”.",
    characters: BODIES,
  },
  {
    id: "direction",
    example: "if my direction == left",
    help: "Check which way I'm facing: left, right, up or down.",
    characters: BOTH,
  },
  {
    id: "weapon",
    example: "if my weapon == lightning",
    help: "Check the weapon I carry, as Object settings or “my weapon =” set it, or “none”.",
    characters: ["enemy"],
  },
  {
    id: "speed",
    example: "if my speed == fast",
    help: "Check my speed setting: slow, normal, fast or extra fast.",
    characters: ["enemy"],
  },
  {
    id: "hero_near",
    example: "if the {Hero} is near",
    help: `Whether the hero is within ${SCRIPT_HERO_NEAR_BLOCKS} blocks of me.`,
    characters: BOTH,
  },
  {
    id: "hero_far",
    example: "if the {Hero} is far",
    help: `Whether the hero is more than ${SCRIPT_HERO_NEAR_BLOCKS} blocks from me: the other way round from “near”. “far away” works too, and so does “far from the {Door}”.`,
    characters: BOTH,
  },
  {
    id: "hero_within",
    example: "if the {Hero} is within 5 blocks",
    help: "Whether the {Hero} is within this many blocks of me.",
    characters: BOTH,
  },
  {
    id: "thing_near",
    example: "if the {Door} is within 5 blocks of me",
    help: `Whether the thing with this ID is within this many blocks of me, or “near” for ${SCRIPT_HERO_NEAR_BLOCKS}, and “far” for further. Measure between any two: “the {Goblin} is near the {Door}”, “I am far from the {Door}”, “the {Hero} is near the {Door}”.`,
    characters: BOTH,
  },
  {
    id: "my_place",
    example: "if my row > 1",
    help: "Check where I am: my row (row 1 is the bottom of the map) or my column (column 1 is the left edge).",
    characters: BOTH,
  },
  {
    id: "their_place",
    example: "if the {Hero}'s column > 10",
    help: "Check where the hero is, or a thing by its ID, like the {Guard}'s row. One that isn't here has no row or column.",
    characters: EVERYONE,
  },
  {
    id: "distance",
    example: "if my distance to the {Door} < 5",
    help: "How far apart two things are, in blocks, in a straight line: my distance to the {Door}, the {Goblin}'s distance to the {Hero}. “<= 5 blocks” means at most 5.",
    characters: BOTH,
  },
  {
    id: "see_hero",
    example: "if I see the {Hero}",
    help: "Whether the hero is in my view (my Notice distance in Object settings). “I see the {Hero} within 5 blocks” checks how near the hero is instead.",
    characters: ["enemy"],
  },
  {
    id: "burrow_phase",
    example: "if I am underground",
    help: "Check whether I am underground, above ground, emerging, or burrowing. Above ground means I have finished rising to the height in Object settings.",
    characters: ["enemy"],
    // An attached part's root burrows for it.
    hiddenFrom: SCRIPT_ATTACHED_PARTS,
  },
  {
    id: "tilting",
    example: "if I am tilting",
    help: "Whether the seesaw platform I stand on has tipped.",
    characters: ["enemy"],
    games: ["platformer"],
  },
  {
    id: "my_hero_health",
    example: "if my health < 30%",
    help: "Check my health, in percent of full. In an Adventure, full is every heart I have, however many that is.",
    characters: ["hero"],
  },
  {
    id: "my_hero_hearts",
    example: "if my hearts > 6",
    help: "Check how many hearts I have, full or not. I start with 5 (or what Game settings says) and can find more, up to 10.",
    characters: ["hero"],
    games: ["adventure"],
  },
  {
    id: "my_hero_lives",
    example: "if my lives < 2",
    help: "Check how many lives I have.",
    characters: ["hero"],
    games: ["platformer"],
  },
  {
    id: "hero_has",
    example: "if the {Hero} has at least 10 coins",
    help: "Whether the hero carries at least this much: coins, shards, goal keys, an item by its name in quotes, or a key by its {ID}. A villager checks the hero talking to them.",
    characters: ["game", "level", "villager"],
  },
  {
    id: "near_thing",
    example: "if the {Hero} is near the {Old well}",
    help: `Whether the hero is within ${SCRIPT_HERO_NEAR_BLOCKS} blocks of the thing with this ID, or “within 5 blocks of {…}”. “the {Hero} is far from the {Old well}” is the other way round. Any two things work too: “the {Goblin} is near the {Old well}”, and “the {Hero}'s distance to the {Old well}” is how far, in blocks.`,
    characters: ["game", "level"],
  },
  {
    id: "thing_is",
    example: "if the {North door} is locked",
    help: "Whether the door, gate or chest with this ID is locked, unlocked, open or closed.",
    characters: ["game", "level"],
  },
  {
    id: "switch_is",
    example: "if the {Switch 1} is on",
    help: "Whether the switch with this ID is on or off. It must be in the hero's level.",
    characters: [...EVERYONE, "block", "object"],
  },
  {
    id: "family_left",
    example: "if the remaining {Ghosts} < 3",
    help: "How many enemies of this family are still standing in the hero's level. Give a family its name in the Families tab.",
    characters: ["game", "level"],
  },
  {
    id: "hero_stat",
    example: "if the {Hero} health < 30%",
    help: "Check the {Hero}'s health, in percent of full: in a game or level script, the hero who set off this rule. In a Platformer, “the {Hero} lives < 2” too. In an Adventure, full is every heart the hero has, and “the {Hero} hearts > 6” checks how many that is.",
    characters: ["game", "level", "enemy", "villager"],
  },
  {
    id: "heroes_left",
    example: "if the remaining {Heroes} < 2",
    help: "How many heroes are still in play, wherever they are. “the number of {Heroes}” counts every hero in the game, beaten or not.",
    characters: ["game", "level", "hero"],
  },
  {
    id: "trigger_from",
    example: "if trigger is from a boss",
    help: "In a “when” with a name: who sent the trigger. From me, the hero, a friend, an enemy, a boss, a shop keeper, the game or a level; or “trigger is making deals” for a villager whose item is a deal.",
    characters: ["enemy", "villager", "game", "level", "hero"],
  },
  {
    id: "online",
    example: "if the game is online",
    help: "Whether friends are playing together online.",
    characters: ["game", "level", "hero"],
  },
  {
    id: "warning_labels",
    example: 'if "fighting" is in {Game} warning labels',
    help: "The list of things a grown-up has hidden for who is playing: magic, ghosts, graves, scary, monsters, beliefs or fighting. With fighting on it, weapons are bubble wands and enemies float away in a bubble; the game plays the same. Online, the list has what is hidden for anyone playing. A script can read it, not change it.",
    characters: EVERYONE,
    games: ["platformer", "adventure"],
  },
  {
    id: "game_timestamp",
    example: "if {Game} timestamp > 60",
    help: "The seconds since the game started, with thousandths, on the game's own clock: it stops while the game does. For a stopwatch, keep it with “@start = {Game} timestamp” and take that away later: “@took = {Game} timestamp - @start”. A script can read it, not change it.",
    characters: EVERYONE,
    games: ["platformer", "adventure"],
  },
  {
    id: "variable",
    example: "if @answer == yes",
    help: "Check what a @variable holds: yes, no, words (capitals don't matter), or a number with <, >, <= or >=. One never set is nothing, or 0 next to a number.",
    characters: EVERYONE,
  },
  {
    id: "variable_alone",
    example: "if @door_open",
    help: "A @variable alone asks whether it holds yes. “if not @door_open” is when it holds anything else.",
    characters: EVERYONE,
  },
  {
    id: "variable_nothing",
    example: "if @key == nothing",
    help: "Whether a @variable was never set, or was cleared with “@key = nothing”. 0 isn't nothing.",
    characters: EVERYONE,
  },
  {
    id: "chance",
    example: "if a 1 in 3 chance",
    help: "Sometimes: 1 time in 3, or write a percent, like “a 30% chance”.",
    characters: EVERYONE,
  },
  {
    id: "join",
    example: "if @count >= 3 and a 1 in 2 chance",
    help: "Join checks with “and” (all must be true) or “or” (any one will do). Put “not” in front of a check for the opposite, like “if not the {Chest} is open”.",
    characters: EVERYONE,
  },
];

/** The lines that shape an `if`, for the word list and the help page. */
export const SCRIPT_IF_WORDS = [
  {
    id: "if",
    example: "if the {Hero} is near\n  \nelse\n  \nend",
    help: "Do the steps under “if” when its check is true, or else the ones under “else”. Close it with “end”.",
  },
  {
    id: "else_if",
    example: "else if a 1 in 2 chance",
    help: "Another check, tried when the ones above it weren't true.",
  },
  {
    id: "else",
    example: "else",
    help: "What to do when no check above it was true.",
  },
] as const;

/** The checks as Splat Script lists them: who can ask each, by trait. */
export const SPLAT_LABS_CHECKS: readonly CheckDef[] =
  SCRIPT_CONDITION_WORDS.map(({ characters, games, ...check }) => ({
    ...check,
    owners: splatLabsWordOwners({ characters, games }),
  }));

/** Units a number in a check can have after it. */
export const SPLAT_LABS_CHECK_UNITS = [
  "percent",
  "%",
  "degree",
  "degrees",
  "block",
  "blocks",
  "tile",
  "tiles",
] as const;

/**
 * Words after "is" or "are" that check a thing ("locked", "near"), not a
 * value: "@door is locked" reads the @variable as the thing it points at.
 * "@far is within 5" compares a number; "@guard is within 5 blocks of me"
 * is how near a thing is, and its "of" tells them apart.
 */
export const SPLAT_LABS_CHECK_THING_WORDS = [
  "locked",
  "unlocked",
  "open",
  "opened",
  "closed",
  "shut",
  "on",
  "off",
  "near",
  { word: "within", needs: "of" },
  "far",
] as const;
