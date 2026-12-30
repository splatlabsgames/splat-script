/**
 * What a Splat Labs script can read about a thing as a value: where it is
 * ("my row", "the hero's column"), how far apart two things are ("my
 * distance to {Door}"), its settings ("my size", "{Guard}'s weapon"), its
 * ID, and what the builder's panel set ("settings belt speed"). Splat
 * Script calls each a property; these are the games' own, and how the
 * games name them in code.
 */
import {
  propertyVariable,
  readPropertyVariable,
  type PropertyDef,
  type PropertyStepDef,
  type ScriptPropertyValue,
  type ScriptWho as AnyScriptWho,
} from "@splatlabsgames/splat-script";

import {
  isScriptBuilderSetting,
  SCRIPT_BUILDER_SETTINGS,
  type ScriptBuilderSetting,
} from "./builder-settings";
import { GAME_SCRIPT_ID } from "./entities";

/**
 * Who a place value is about: the script's own character, the hero, or
 * the thing with this ID, as written.
 */
export type SplatLabsWho = AnyScriptWho<"hero">;

/**
 * The settings a script can read as values: "my size", "{Guard}'s weapon",
 * "{Hero} health". Numbers first, then the ones that hold words.
 */
export const SCRIPT_SETTING_VALUES = [
  "health",
  "lives",
  // An Adventure hero's hearts, full or not.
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
] as const;
export type ScriptSettingValue = (typeof SCRIPT_SETTING_VALUES)[number];

/** The settings that hold words ("my weapon"), not numbers. */
export const SCRIPT_WORD_SETTINGS: ReadonlySet<ScriptSettingValue> = new Set([
  "look",
  "effect",
  "weapon",
  "speed",
  "direction",
]);

/** Each number setting's example number, for when a check's number is missing. */
const SETTING_EXAMPLES: Partial<Record<ScriptSettingValue, number>> = {
  health: 50,
  lives: 2,
  hearts: 6,
  opacity: 50,
  hue: 90,
  angle: 45,
  size: 150,
  tilt: 1,
};

function isSettingValue(word: string | undefined): word is ScriptSettingValue {
  return (SCRIPT_SETTING_VALUES as readonly string[]).includes(word ?? "");
}

/**
 * Where something is, how far apart two things are, or one of its
 * settings: "my row", "the hero's column", "{Guard}'s row", "my distance
 * to {Door}", "my size".
 */
export type ScriptPlaceValue =
  | { kind: "row" | "column"; who: SplatLabsWho }
  | { kind: "distance"; who: SplatLabsWho; to: SplatLabsWho }
  | { kind: "identity"; identity: "id" | "internal id"; who: SplatLabsWho }
  | { kind: "setting"; setting: ScriptSettingValue; who: SplatLabsWho }
  /** `settings speed`: the builder's setting. */
  | { kind: "builder"; name: ScriptBuilderSetting; who: SplatLabsWho }
  /**
   * `{Game} warning labels`: the list of content labels a grown-up hid
   * for the player, or online for anyone in the room: "fighting",
   * "ghosts". Read only. `who` is always `{Game}`.
   */
  | { kind: "labels"; who: SplatLabsWho }
  /**
   * `{Game} timestamp`: the seconds the game has been played, with
   * thousandths. It stops while the game does, and everyone playing
   * together gets the same. Read only. `who` is always `{Game}`.
   */
  | { kind: "timestamp"; who: SplatLabsWho };

/**
 * The properties, in the order Splat Script tries them. Each key is the
 * name compiled scripts hold, so none of them can change.
 */
export const SPLAT_LABS_PROPERTIES: readonly PropertyDef[] = [
  { key: "identity.id", words: ["id"] },
  { key: "identity.internal id", words: ["internal", "id"] },
  {
    key: "labels",
    words: ["warning", "labels"],
    of: { entity: GAME_SCRIPT_ID },
  },
  { key: "timestamp", words: ["timestamp"], of: { entity: GAME_SCRIPT_ID } },
  // "my size is 150%" is a step that sets it; anywhere else it is a value.
  ...SCRIPT_SETTING_VALUES.map((setting): PropertyDef => ({
    key: `setting.${setting}`,
    words: [setting],
    setByStep: true,
    check: {
      example: `< ${SETTING_EXAMPLES[setting] ?? 1}`,
      // "my health is 100%".
      percent: true,
      // "my look is dark", "my weapon is lobbed shot": what the step that
      // sets it can say, in this script's game.
      ...(SCRIPT_WORD_SETTINGS.has(setting)
        ? { choicesOf: `my_${setting}` }
        : {}),
      // A block's or an object's speed is in blocks a second, not a word.
      ...(setting === "speed"
        ? { numberFor: [{ traits: { character: ["block", "object"] } }] }
        : {}),
      ...(setting === "weapon"
        ? { choicesMessage: "splat-labs/check-weapon-choices" }
        : {}),
    },
  })),
  // "my row is @row + 1" gives it a value, math and all. Setting one
  // jumps to a spot: "my column is 4" and "my row is 2" one after the other
  // make one move, so Format keeps them together.
  { key: "row", words: ["row"], assignable: true, beat: true },
  { key: "column", words: ["column"], assignable: true, beat: true },
  {
    key: "distance",
    words: ["distance"],
    to: ["to", "from"],
    assignable: true,
  },
  ...SCRIPT_BUILDER_SETTINGS.map((name): PropertyDef => ({
    key: `builder.${name}`,
    words: name.split(" "),
    of: { lead: "settings" },
    // The settings an object's panel set, and a Platformer enemy's.
    owners: [
      { traits: { character: ["object"] } },
      { traits: { character: ["enemy"], game: ["platformer"] } },
    ],
    wrongOwner: "splat-labs/property-builder-owner",
  })),
];

/** Steps that name a setting without reading it: none on the line is a value. */
export const SPLAT_LABS_PROPERTY_STEPS: readonly PropertyStepDef[] = [
  // "restore my size", "the {Guard} restore my size".
  { words: ["restore", "my"], line: "holds" },
  // "use my weapon" is a step, not my weapon's value.
  { words: [["use", "fire"], "my", "weapon"], line: "is" },
];

/** A place value as Splat Script holds it: its property's key, and whose. */
export function placeProperty(value: ScriptPlaceValue): ScriptPropertyValue {
  const property =
    value.kind === "setting"
      ? `setting.${value.setting}`
      : value.kind === "builder"
        ? `builder.${value.name}`
        : value.kind === "identity"
          ? `identity.${value.identity}`
          : value.kind;
  return {
    property,
    who: value.who,
    ...(value.kind === "distance" ? { to: value.to } : {}),
  };
}

/** The variable's name for a place value. */
export function placeVariable(value: ScriptPlaceValue): string {
  return propertyVariable(placeProperty(value));
}

function placeWho(who: AnyScriptWho | undefined): SplatLabsWho | undefined {
  return who === undefined ||
    (typeof who === "string" && who !== "me" && who !== "hero")
    ? undefined
    : (who as SplatLabsWho);
}

/** The place value a variable's name is, for "my row" and the like. */
export function readPlaceVariable(name: string): ScriptPlaceValue | undefined {
  const read = readPropertyVariable(name);
  const whom = placeWho(read?.who);
  if (!read || !whom) return undefined;
  const kind = read.property;
  if (kind === "row" || kind === "column") return { kind, who: whom };
  if (kind === "identity.id" || kind === "identity.internal id")
    return {
      kind: "identity",
      identity: kind.slice("identity.".length) as "id" | "internal id",
      who: whom,
    };
  if (kind === "labels" || kind === "timestamp") return { kind, who: whom };
  if (kind.startsWith("builder.")) {
    const name = kind.slice("builder.".length);
    return isScriptBuilderSetting(name)
      ? { kind: "builder", name, who: whom }
      : undefined;
  }
  if (kind.startsWith("setting.")) {
    const setting = kind.slice("setting.".length);
    return isSettingValue(setting)
      ? { kind: "setting", setting, who: whom }
      : undefined;
  }
  const toWhom = placeWho(read.to);
  return kind === "distance" && toWhom
    ? { kind, who: whom, to: toWhom }
    : undefined;
}
