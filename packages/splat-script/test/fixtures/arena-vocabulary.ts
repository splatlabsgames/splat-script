/**
 * A game with a flat kind and a 3D kind, for testing that one vocabulary
 * can hold both: guards that pace an arena, on a grid of rows and columns
 * in the flat games and at an x, y and z in the 3D ones.
 *
 * It checks three things a game with two such kinds needs:
 * - a place is `my row` in one and `my x` in the other, and the wrong one
 *   gets a message that names the right one;
 * - `forward` and `back` are ways to go in 3D only, beside `left` and
 *   `right`, which both have;
 * - a word says which kinds of game it is for, so adding the 3D kind
 *   changed no word of the flat one.
 */
import { defineVocabulary, type ScriptOwner } from "../../src/index";

export const FLAT_GUARD: ScriptOwner = {
  traits: { game: "flat", who: "guard" },
};
export const DEEP_GUARD: ScriptOwner = {
  traits: { game: "deep", who: "guard" },
};

const FLAT = [{ traits: { game: ["flat"] } }];
const DEEP = [{ traits: { game: ["deep"] } }];

export const ARENA_VOCABULARY = defineVocabulary({
  name: "arena",
  ownerTraits: [
    {
      key: "game",
      values: {
        flat: { name: "flat games" },
        deep: { name: "3D games" },
      },
    },
    {
      key: "who",
      values: { guard: { name: "guards", one: "a guard" } },
    },
  ],
  properties: [
    // Lines that set them one after another make one move.
    {
      key: "row",
      words: ["row"],
      assignable: true,
      beat: true,
      owners: FLAT,
      wrongOwner: "arena/row-in-3d",
    },
    {
      key: "column",
      words: ["column"],
      assignable: true,
      beat: true,
      owners: FLAT,
      wrongOwner: "arena/row-in-3d",
    },
    ...(["x", "y", "z"] as const).map((axis) => ({
      key: axis,
      words: [axis],
      assignable: true as const,
      beat: true as const,
      owners: DEEP,
      wrongOwner: "arena/xyz-in-flat",
    })),
  ],
  argKinds: {
    paces: {
      type: "number",
      units: ["pace", "paces"],
      unit: ["pace", "paces"],
      limits: { min: 0, max: 20 },
      needs: "how many paces",
      example: "3 paces",
    },
  },
  words: [
    {
      id: "when_start",
      kind: "event",
      patterns: ["when I start"],
      example: "when I start",
      help: "When the game starts.",
    },
    // Both kinds of game, said outright: a new kind gets a word only by
    // being added to its list.
    {
      id: "pace",
      kind: "step",
      patterns: ["pace {choice} {paces}"],
      example: "pace left 3 paces",
      help: "Walk a few paces one way.",
      owners: { game: ["flat", "deep"] },
      choices: ["left", "right", "forward", "back"],
      choiceOwners: {
        forward: { game: ["deep"] },
        back: { game: ["deep"] },
      },
      beat: true,
    },
    {
      id: "climb",
      kind: "step",
      patterns: ["climb the ladder"],
      example: "climb the ladder",
      help: "Go up the ladder I am standing at.",
      owners: { game: ["flat"] },
    },
    {
      id: "turn_around",
      kind: "step",
      patterns: ["turn around"],
      example: "turn around",
      help: "Face the other way.",
      owners: { game: ["deep"] },
    },
  ],
  examples: { rule: "when I start" },
  messages: {
    "arena/row-in-3d":
      'A 3D game has no "${shown}". Use "my x", "my y" and "my z".',
    "arena/xyz-in-flat":
      'Only a 3D game has "${shown}". Use "my row" and "my column".',
  },
});
