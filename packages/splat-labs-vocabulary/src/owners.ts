/**
 * Who a Splat Labs script belongs to: an Adventure villager, a Platformer
 * enemy, the game itself. The games describe an owner in their own terms
 * (SplatLabsOwner); splatLabsOwner turns that into the traits, tags and names
 * Splat Script reads words by.
 */
import type { ScriptOwner as LanguageOwner } from "@splatlabsgames/splat-script";

/**
 * Who a script belongs to: a character, the game or one of its levels, the
 * hero, a terrain brush's blocks, or a placed object. In a script, "my"
 * means its owner: for a block, its whole unit.
 */
export type SplatLabsCharacter =
  "enemy" | "villager" | "game" | "level" | "hero" | "block" | "object";

/** A game's or a level's script, not a character's. */
export function isPlaceOwner(character: SplatLabsCharacter): boolean {
  return character === "game" || character === "level";
}

/**
 * Scripts with no body of their own to move (the game's, a level's and the
 * hero's) run every rule for an event side by side, each on its own track;
 * a character runs one rule at a time.
 */
export function scriptRunsTracks(character: SplatLabsCharacter): boolean {
  // A block's rules too: the same rule at two blocks runs at both, and a
  // group of objects' rules.
  return (
    isPlaceOwner(character) ||
    character === "hero" ||
    character === "block" ||
    character === "object"
  );
}

/** How messages name each owner's scripts. */
export const SCRIPT_OWNER_NAMES: Record<SplatLabsCharacter, string> = {
  enemy: "enemies",
  villager: "villagers",
  game: "the game script",
  level: "level scripts",
  hero: "the hero script",
  block: "blocks",
  object: "objects",
};

/** The games that run character scripts. */
export type SplatLabsGame = "adventure" | "platformer";

/** What runs a script: an Adventure villager, a Platformer enemy… */
export type SplatLabsOwner = {
  game: SplatLabsGame;
  character: SplatLabsCharacter;
  /**
   * The poses its art has, for "my pose is …": a boss part's. Absent: it
   * has none.
   */
  poses?: readonly string[];
  /** Attached parts ask their root to burrow instead. */
  attachedPart?: true;
  /**
   * A boss's script, or one of its parts': the names of its boss's parts,
   * for `{boss}` and `my {left head}` (none for a boss with no parts).
   * Absent: it isn't a boss's, and can't say `{boss}`.
   */
  bossParts?: readonly string[];
  /** Physical controls this exact boss part owns. */
  physical?: "swivel" | "string";
  /**
   * A placed object's script: what it is ("platform_spring"), for its own
   * words. Absent in a family's script, which
   * may be any object's.
   */
  objectKind?: string;
  /**
   * Words it has though its game doesn't: an Adventure's Swamp Toad leaps
   * ("jump toward the {Hero}"), its Floating Dragon dives ("charge at the
   * hero"). By word id.
   */
  ownWords?: readonly string[];
};

const OWNERS_WITH_POSES = new Map<
  SplatLabsOwner,
  Map<string, SplatLabsOwner>
>();
/**
 * An owner that also has these poses (a character addon's), after any it
 * has already. The same owner comes back
 * for the same poses, so a script read for it is read once.
 */
export function scriptOwnerWithPoses(
  owner: SplatLabsOwner,
  poses: readonly string[],
): SplatLabsOwner {
  if (poses.length === 0) return owner;
  let known = OWNERS_WITH_POSES.get(owner);
  if (!known) OWNERS_WITH_POSES.set(owner, (known = new Map()));
  const key = poses.join("\n");
  let withPoses = known.get(key);
  if (!withPoses) {
    // Pose names are kids' own, so the oldest goes when there are many.
    if (known.size >= 200) known.delete(known.keys().next().value!);
    known.set(
      key,
      (withPoses = {
        ...owner,
        poses: [...new Set([...(owner.poses ?? []), ...poses])],
      }),
    );
  }
  return withPoses;
}

/**
 * Whether this owner's "my speed" is in blocks a second (a block, an
 * object), not a word like "fast" (a character).
 */
export function scriptSpeedInBlocks(owner: SplatLabsOwner): boolean {
  return owner.character === "block" || owner.character === "object";
}

/**
 * Everything about an owner that can change how a line of its script
 * reads, as one piece of text: what every cache of readings is keyed by,
 * so none of them can leave a part out.
 */
export function splatLabsOwnerKey(owner: SplatLabsOwner): string {
  const list = (words: readonly string[] | undefined) =>
    words ? words.join(",") : "-";
  return `${owner.game}|${owner.character}|${list(owner.poses)}|${list(owner.bossParts)}|${list(owner.ownWords)}|${owner.physical ?? "-"}|${owner.attachedPart ? "part" : "root"}|${owner.objectKind ?? "-"}`;
}

export const ADVENTURE_ENEMY: SplatLabsOwner = {
  game: "adventure",
  character: "enemy",
};
export const ADVENTURE_VILLAGER: SplatLabsOwner = {
  game: "adventure",
  character: "villager",
};
export const PLATFORMER_ENEMY: SplatLabsOwner = {
  game: "platformer",
  character: "enemy",
};
export const ADVENTURE_GAME: SplatLabsOwner = {
  game: "adventure",
  character: "game",
};
export const ADVENTURE_LEVEL: SplatLabsOwner = {
  game: "adventure",
  character: "level",
};
/** The hero's own script: one a game, every hero runs it. */
export const ADVENTURE_HERO: SplatLabsOwner = {
  game: "adventure",
  character: "hero",
};
export const PLATFORMER_HERO: SplatLabsOwner = {
  game: "platformer",
  character: "hero",
};
export const PLATFORMER_GAME: SplatLabsOwner = {
  game: "platformer",
  character: "game",
};
export const PLATFORMER_LEVEL: SplatLabsOwner = {
  game: "platformer",
  character: "level",
};

/** How the problems list and help name each game. */
export const SCRIPT_GAME_NAMES: Record<SplatLabsGame, string> = {
  adventure: "Adventure",
  platformer: "Platformer",
};

/** How messages name a kind of object ("springs"). */
export const SCRIPT_OBJECT_KIND_NAMES: Readonly<Record<string, string>> = {
  hydraulic_press: "presses",
  vertical_saw: "saws",
  fire_snake: "fire snakes",
  painted_object: "painted objects",
  conveyor_belt: "belts",
  moving_platform: "moving platforms",
  floating_platform: "floating platforms",
  balanced_platform: "seesaw platforms",
  platform_spring: "springs",
  flying_object: "flyers",
  checkpoint: "checkpoints",
  goal: "goals",
  door: "doors",
  lock_block: "lock blocks",
  lock_key: "keys",
  chandelier: "chandeliers",
  // An Adventure's things.
  animal: "animals",
  bush: "bushes",
  tree: "trees",
  stone_wall: "stone walls",
  log: "hollow logs",
  gateway: "gateways",
  hint: "hints",
  house: "houses",
  cave: "caves",
  castle_gate: "castle gates",
  furniture: "furniture",
  chest: "chests",
  gate: "gates",
  gem: "gems",
  switch: "switches",
  stairs: "stairs",
  sign: "signs",
  shop: "shops",
  harbor: "harbor things",
  castle: "castle things",
  lock_gate: "lock gates",
  item: "items",
};

const LANGUAGE_OWNERS = new WeakMap<SplatLabsOwner, LanguageOwner>();

/**
 * A Splat Labs owner as Splat Script sees it: its game, kind of character
 * and (for an object) kind of object as traits; "attached-part", "boss",
 * "swivel" and "string" as tags; its poses and its boss's parts as names;
 * and the words it has though its game doesn't as grants. The same owner
 * gives the same answer back, so a script read for it is read once.
 */
export function splatLabsOwner(owner: SplatLabsOwner): LanguageOwner {
  let known = LANGUAGE_OWNERS.get(owner);
  if (known) return known;
  const tags = [
    ...(owner.attachedPart ? ["attached-part"] : []),
    ...(owner.bossParts ? ["boss"] : []),
    ...(owner.physical ? [owner.physical] : []),
  ];
  known = {
    traits: {
      character: owner.character,
      ...(owner.objectKind === undefined
        ? {}
        : { objectKind: owner.objectKind }),
      game: owner.game,
    },
    ...(tags.length ? { tags } : {}),
    names: {
      ...(owner.poses ? { poses: owner.poses } : {}),
      ...(owner.bossParts ? { bossParts: owner.bossParts } : {}),
    },
    ...(owner.ownWords ? { grants: owner.ownWords } : {}),
  };
  LANGUAGE_OWNERS.set(owner, known);
  return known;
}
