/**
 * Which Splat Labs scripts can read which property as a value: "my row"
 * needs a place of its own, and each setting ("my size", "my weapon") is
 * only some characters', in some games.
 */
import {
  scriptOwnerOne,
  scriptSaid,
  scriptWordFits,
  scriptWordOf,
  type ScriptOwner as LanguageOwner,
  type ScriptPropertyValue,
  type ScriptSaid,
  type SplatScript,
} from "@splatlabsgames/splat-script";

import {
  isPlaceOwner,
  type SplatLabsCharacter,
  type SplatLabsGame,
} from "./owners";
import { SCRIPT_SETTING_VALUES, type ScriptSettingValue } from "./place-values";

/**
 * Who has each setting a script reads as a value ("my size"), in which
 * game; absent is every game.
 */
const SETTING_OWNERS: Record<
  ScriptSettingValue,
  { who: readonly SplatLabsCharacter[]; game?: SplatLabsGame; for: string }
> = {
  health: { who: ["enemy", "hero"], for: "enemies and the hero" },
  lives: { who: ["hero"], game: "platformer", for: "a Platformer's hero" },
  hearts: { who: ["hero"], game: "adventure", for: "an Adventure's hero" },
  opacity: { who: ["enemy", "villager", "hero"], for: "characters" },
  hue: { who: ["enemy", "villager", "hero"], for: "characters" },
  angle: { who: ["enemy", "villager", "hero"], for: "characters" },
  size: { who: ["enemy", "villager", "hero"], for: "characters" },
  tilt: { who: ["enemy"], game: "platformer", for: "a Platformer's enemies" },
  look: { who: ["enemy", "villager", "hero"], for: "characters" },
  effect: { who: ["enemy", "villager", "hero"], for: "characters" },
  weapon: { who: ["enemy"], for: "enemies" },
  speed: { who: ["enemy", "villager"], for: "enemies and villagers" },
  direction: { who: ["enemy", "villager"], for: "enemies and villagers" },
};

/** The setting a property is, if it is one: "setting.size" is "size". */
function settingOf(property: string): ScriptSettingValue | undefined {
  const setting = property.startsWith("setting.")
    ? property.slice("setting.".length)
    : undefined;
  return (SCRIPT_SETTING_VALUES as readonly string[]).includes(setting ?? "")
    ? (setting as ScriptSettingValue)
    : undefined;
}

/**
 * Why a script can't read this property, or undefined when it can: "my
 * row" in a game's script, "my weapon" in a villager's, or the hero's
 * size, which only the hero script knows.
 */
export function splatLabsPropertyProblem(
  value: ScriptPropertyValue,
  script: { splat: SplatScript; owner: LanguageOwner; shown: string },
): ScriptSaid | undefined {
  const { splat, owner, shown } = script;
  const character = owner.traits.character as SplatLabsCharacter;
  const game = owner.traits.game;
  const whos = value.to === undefined ? [value.who] : [value.who, value.to];
  if (isPlaceOwner(character) && whos.includes("me"))
    return scriptSaid(splat, "splat-labs/property-no-place", {
      owner: scriptOwnerOne(splat, owner).replace(/^./, (first) =>
        first.toUpperCase(),
      ),
      shown,
    });
  const setting = settingOf(value.property);
  if (setting === undefined || typeof value.who === "object") return undefined;
  if (value.who === "hero") {
    if (setting === "health") return undefined;
    if (setting === "lives" && game === "platformer") return undefined;
    if (setting === "hearts" && game === "adventure") return undefined;
    return scriptSaid(splat, "splat-labs/property-hero-only", {
      also:
        game === "platformer"
          ? " and lives"
          : game === "adventure"
            ? " and hearts"
            : "",
      setting,
    });
  }
  // A block's or moving object's speed: blocks a second, as it sets it.
  if (setting === "speed" && (character === "block" || character === "object"))
    return scriptWordFits(splat, scriptWordOf(splat, "my_block_speed"), owner)
      ? undefined
      : scriptSaid(splat, "splat-labs/property-speed-owner");
  const has = SETTING_OWNERS[setting];
  if (has.who.includes(character) && (!has.game || has.game === game))
    return undefined;
  return scriptSaid(splat, "splat-labs/property-setting-owner", {
    setting,
    owners: has.for,
  });
}
