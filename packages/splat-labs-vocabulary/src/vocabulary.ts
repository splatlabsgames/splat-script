/**
 * What the Splat Labs games (Adventure and Platformer) tell Splat Script
 * about themselves.
 */
import {
  defineVocabulary,
  type ColorsDef,
  type PartsDef,
  type ThingKindDef,
} from "@splatlabsgames/splat-script";

import { SPLAT_LABS_ARG_KINDS } from "./arg-kinds";
import { SPLAT_LABS_CHECK_HOOKS } from "./check-hooks";
import {
  SPLAT_LABS_CHECK_THING_WORDS,
  SPLAT_LABS_CHECK_UNITS,
  SPLAT_LABS_CHECKS,
} from "./checks";
import { SPLAT_LABS_ENTITIES } from "./entities";
import { SPLAT_LABS_LINE_HOOKS } from "./line-hooks";
import { SPLAT_LABS_MESSAGES } from "./messages";
import { SPLAT_LABS_OWNER_TRAITS } from "./owner-traits";
import { SPLAT_LABS_PHRASE_HOOKS } from "./phrase-hooks";
import {
  SPLAT_LABS_PROPERTIES,
  SPLAT_LABS_PROPERTY_STEPS,
} from "./place-values";
import { splatLabsPropertyProblem } from "./property-rules";
import { SPLAT_LABS_RETIRED } from "./retired";
import { SPLAT_LABS_REVIEW_HOOKS } from "./review-hooks";
import { SPLAT_LABS_MESSAGE_VALUES } from "./message-values";
import { SCRIPT_READ_WORDS } from "./words";

/**
 * A boss and its parts: "my {left head}" in a boss's scripts is "boss,
 * left head", and "my {body}" is the boss itself.
 */
export const SPLAT_LABS_PARTS: PartsDef = {
  own: "boss",
  whole: "body",
  names: "bossParts",
};

/**
 * The kinds of thing an ID can name. A character, an object and a block
 * are things; a level and a world are places.
 */
export const SPLAT_LABS_THING_KINDS: readonly ThingKindDef[] = [
  /** Enemies, villagers, bosses, heroes and boss parts. */
  {
    id: "character",
    name: ["a character", "characters"],
    parent: "thing",
    listed: true,
  },
  /** Doors, keys, springs, flags, chests and the other placed things. */
  {
    id: "object",
    name: ["an object", "objects"],
    parent: "thing",
    listed: true,
  },
  /** One terrain block. */
  { id: "block", name: ["a block", "blocks"], parent: "thing", listed: true },
  /** A unit of blocks, or the blocks that share an ID. */
  { id: "blocks", name: ["blocks", "groups of blocks"], parent: "thing" },
  { id: "level", name: ["a level", "levels"], parent: "place", listed: true },
  { id: "world", name: ["a world", "worlds"], parent: "place", listed: true },
  { id: "game", name: ["the game", "games"] },
  { id: "place", name: ["a place", "places"], listed: true },
];

/**
 * What the colors are told of, where the words above can't say it. The
 * checks' words are listed because the games' own code reads their checks
 * ("the {Hero} is near", "I am underground"), and the words of a property
 * because only these have ever been colored as one inside math.
 */
export const SPLAT_LABS_COLORS: ColorsDef = {
  units: ["high"],
  checks: [
    "near",
    "far",
    "within",
    "of",
    "has",
    "see",
    "out",
    "sight",
    "locked",
    "unlocked",
    "open",
    "closed",
    "online",
    "offline",
    "spinning",
    "underground",
    "emerging",
    "burrowing",
    "above",
    "tilting",
    "remaining",
    "number",
  ],
  checkFunctions: ["remaining", "number of"],
  // `@apples is the number of "Sack of apples" in the {Hero}'s bag`.
  valueOptions: ["in", "bag"],
  properties: [
    "row",
    "column",
    "distance",
    "to",
    "from",
    "health",
    "lives",
    "hearts",
    "opacity",
    "hue",
    "angle",
    "size",
    "tilt",
    "look",
    "effect",
    "weapon",
    "speed",
    "direction",
    "hero's",
    // "{Game} warning labels".
    "warning",
    "labels",
    // "{Game} timestamp".
    "timestamp",
  ],
};

export const SPLAT_LABS = defineVocabulary({
  name: "splat-labs",
  // Variables are saved with a game, and sent to everyone in an online one, so
  // one holds less here than it can elsewhere: enough for a few hundred things.
  limits: { lines: 500, characters: 20_000, value: 40_000 },
  entities: SPLAT_LABS_ENTITIES,
  properties: SPLAT_LABS_PROPERTIES,
  propertySteps: SPLAT_LABS_PROPERTY_STEPS,
  messageValues: SPLAT_LABS_MESSAGE_VALUES,
  // What the checks on a message's sender were, for the converter.
  was: {
    phrases: [
      { was: "trigger is making deals", now: "sender is making deals" },
      { was: "trigger is from", now: "message is from" },
    ],
    ids: { trigger_from: "message_from", trigger_family: "parent" },
  },
  parts: SPLAT_LABS_PARTS,
  ownerTraits: SPLAT_LABS_OWNER_TRAITS,
  words: SCRIPT_READ_WORDS,
  argKinds: SPLAT_LABS_ARG_KINDS,
  thingKinds: SPLAT_LABS_THING_KINDS,
  checks: SPLAT_LABS_CHECKS,
  checkUnits: SPLAT_LABS_CHECK_UNITS,
  checkThingWords: SPLAT_LABS_CHECK_THING_WORDS,
  examples: {
    check: "the {Hero} is near",
    group: "{Enemies}",
    rule: "when I start",
    step: "jump",
  },
  // A step in one of the game script's functions may be any character's
  // (a villager calling it can "say"): it is read as each in turn.
  sharedReaders: [
    { character: "game" },
    { character: "villager" },
    { character: "enemy" },
    { character: "level" },
  ],
  // Scripts with no body of their own to move run every rule for an
  // event side by side; so do a block's (the same rule at two blocks runs
  // at both) and a group of objects'. A character runs one at a time.
  everyRule: [
    { traits: { character: ["game", "level", "hero", "block", "object"] } },
  ],
  familyRules: {
    notFor: [{ traits: { character: ["hero", "game", "level"] } }],
    // A brush's blocks each have a family of their own, or none.
    noTip: [{ traits: { character: ["block"] } }],
  },
  colors: SPLAT_LABS_COLORS,
  messages: SPLAT_LABS_MESSAGES,
  hooks: {
    phrases: SPLAT_LABS_PHRASE_HOOKS,
    checks: SPLAT_LABS_CHECK_HOOKS,
    lines: SPLAT_LABS_LINE_HOOKS,
    property: splatLabsPropertyProblem,
    retired: SPLAT_LABS_RETIRED,
    review: SPLAT_LABS_REVIEW_HOOKS,
  },
});
