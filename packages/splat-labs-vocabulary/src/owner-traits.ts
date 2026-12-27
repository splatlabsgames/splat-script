/**
 * The ways the Splat Labs games tell script owners apart, in the order a
 * word is checked against them: whose script it is (an enemy's, the
 * game's), what kind of object it is on, and which game it is in.
 */
import type { OwnerTraitDef } from "@splatlabsgames/splat-script";

import {
  SCRIPT_GAME_NAMES,
  SCRIPT_OBJECT_KIND_NAMES,
  SCRIPT_OWNER_NAMES,
  type SplatLabsCharacter,
  type SplatLabsGame,
} from "./owners";
import { ADVENTURE_OBJECT_KINDS, SCRIPT_READ_WORDS } from "./words";

/** How messages name one script of each owner's. */
const OWNER_ONE: Record<SplatLabsCharacter, string> = {
  enemy: "an enemy",
  villager: "a villager",
  game: "the game script",
  level: "a level script",
  hero: "the hero script",
  block: "a block's script",
  object: "an object's script",
};

/** The owners that are characters themselves. */
const BODIED: ReadonlySet<string> = new Set(["enemy", "villager", "hero"]);

/** How messages name a kind of object none of them has a name for. */
const SOME_OBJECT = "this object";

/**
 * Which games have a kind of object: an Adventure's things are only its,
 * but for doors and keys, which a Platformer has too.
 */
function objectKindGames(kind: string): readonly SplatLabsGame[] {
  const adventure = (ADVENTURE_OBJECT_KINDS as readonly string[]).includes(
    kind,
  );
  if (!adventure) return ["platformer"];
  return kind === "door" || kind === "lock_key"
    ? ["adventure", "platformer"]
    : ["adventure"];
}

/** Every kind of object a word or a message names. */
const OBJECT_KINDS = [
  ...new Set([
    ...Object.keys(SCRIPT_OBJECT_KIND_NAMES),
    ...ADVENTURE_OBJECT_KINDS,
    ...SCRIPT_READ_WORDS.flatMap((word) => word.objectKinds ?? []),
  ]),
];

export const SPLAT_LABS_OWNER_TRAITS: readonly OwnerTraitDef[] = [
  {
    key: "character",
    values: Object.fromEntries(
      Object.entries(SCRIPT_OWNER_NAMES).map(([character, name]) => [
        character,
        {
          name,
          one: OWNER_ONE[character as SplatLabsCharacter],
          // As a value, "@who is {me}": a character.
          ...(BODIED.has(character) ? { thing: "character" } : {}),
        },
      ]),
    ),
  },
  {
    key: "objectKind",
    values: Object.fromEntries(
      OBJECT_KINDS.map((kind) => [
        kind,
        {
          name: SCRIPT_OBJECT_KIND_NAMES[kind] ?? SOME_OBJECT,
          among: { game: objectKindGames(kind) },
        },
      ]),
    ),
    other: SOME_OBJECT,
    message: "splat-labs/word-wrong-object-kind",
    // An object's own words ("rise" for a floating platform) are no words
    // to anyone else: an enemy can still learn to rise.
    scoped: { character: ["object"] },
  },
  {
    key: "game",
    values: Object.fromEntries(
      Object.entries(SCRIPT_GAME_NAMES).map(([game, name]) => [game, { name }]),
    ),
    // A character's own words are its, whatever its game has.
    granted: true,
    message: "splat-labs/word-wrong-game",
  },
];
