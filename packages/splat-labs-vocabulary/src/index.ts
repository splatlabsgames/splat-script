/**
 * The vocabulary of the Splat Labs games: what their scripts can say.
 *
 * Everything a host can use is named here. A file in this package that
 * isn't exported from this one is private, and can change at any time.
 */
export {
  SPLAT_LABS,
  SPLAT_LABS_COLORS,
  SPLAT_LABS_PARTS,
  SPLAT_LABS_THING_KINDS,
} from "./vocabulary";

export {
  ADVENTURE_ENEMY,
  ADVENTURE_GAME,
  ADVENTURE_HERO,
  ADVENTURE_LEVEL,
  ADVENTURE_VILLAGER,
  isPlaceOwner,
  PLATFORMER_ENEMY,
  PLATFORMER_GAME,
  PLATFORMER_HERO,
  PLATFORMER_LEVEL,
  SCRIPT_GAME_NAMES,
  SCRIPT_OBJECT_KIND_NAMES,
  SCRIPT_OWNER_NAMES,
  splatLabsOwnerKey,
  scriptOwnerWithPoses,
  scriptRunsTracks,
  scriptSpeedInBlocks,
  splatLabsOwner,
} from "./owners";
export type {
  SplatLabsCharacter,
  SplatLabsGame,
  SplatLabsOwner,
} from "./owners";
export { SPLAT_LABS_OWNER_TRAITS } from "./owner-traits";

export { SCRIPT_ARG_LIMITS, SPLAT_LABS_ARG_KINDS } from "./arg-kinds";
export type { ScriptArgKind } from "./arg-kinds";

export {
  ADVENTURE_OBJECT_KINDS,
  SCRIPT_ATTACHED_PARTS,
  SCRIPT_BLOCK_WORDS,
  SCRIPT_BODY_MOTION_WORDS,
  SCRIPT_HOP_ACROSS_LIMITS,
  SCRIPT_JUMP_LIMITS,
  SCRIPT_MAX_CHARACTERS,
  SCRIPT_MAX_LINES,
  SCRIPT_MAX_VARIABLES,
  SCRIPT_POWER_UP_CHOICES,
  SCRIPT_READ_WORDS,
  SCRIPT_RESTORE_LEVEL_CHOICES,
  SCRIPT_RESTORE_MY_CHOICES,
  SCRIPT_SIZE_LIMITS,
  SCRIPT_SPEED_WORDS,
  SCRIPT_SPIN_TURNS_PER_SECOND,
  SCRIPT_STEP_SETTING_WORDS,
  SCRIPT_TYPED_ANSWER_LETTERS,
  SCRIPT_TYPED_ANSWER_MAX_LETTERS,
  SCRIPT_WEAPON_CHOICES,
  SCRIPT_WORD_KIND_LABELS,
  SCRIPT_WORDS,
  scriptWordInGame,
  splatLabsWordOwners,
} from "./words";
export type { ScriptWord, ScriptWordId, ScriptWordOwners } from "./words";

export {
  SCRIPT_CHARACTER_EFFECT_WORDS,
  SCRIPT_DEFEAT_EFFECT_WORDS,
  SCRIPT_ITEM_NAMES,
  SCRIPT_LEVEL_EFFECT_WORDS,
  SCRIPT_WEAPON_NAMES,
  SCRIPT_WEATHER_NAMES,
  scriptWeatherByName,
} from "./names";
export type { ScriptWeatherName } from "./names";

export { SPLAT_LABS_MESSAGES } from "./messages";
export { SPLAT_LABS_PHRASE_HOOKS } from "./phrase-hooks";
export {
  SPLAT_LABS_LINE_HOOKS,
  VILLAGER_ASKS,
  VILLAGER_TALK_RULES,
} from "./line-hooks";
export { readDealSide, SCRIPT_DEAL_MOST_ITEMS } from "./deals";
export type { ScriptBagCount, ScriptDeal, ScriptDealSide } from "./deals";

export {
  SCRIPT_CONDITION_WORDS,
  SCRIPT_HERO_NEAR_BLOCKS,
  SCRIPT_IF_WORDS,
  SCRIPT_MESSAGE_FROM,
  SPLAT_LABS_CHECK_THING_WORDS,
  SPLAT_LABS_CHECK_UNITS,
  SPLAT_LABS_CHECKS,
} from "./checks";
export type {
  ScriptBurrowPhase,
  ScriptCheckWord,
  ScriptHeroHas,
  ScriptItemId,
  ScriptMessageFrom,
  SplatLabsCheck,
} from "./checks";
export { SPLAT_LABS_CHECK_HOOKS } from "./check-hooks";
export { heroScriptMoved } from "./hero-moves";

export {
  BLOCKS_KEY,
  BLOCKS_SCRIPT_ID,
  ENEMIES_KEY,
  ENEMIES_SCRIPT_ID,
  FIRST_BLOCK_KEY,
  FIRST_BLOCK_SCRIPT_ID,
  GAME_KEY,
  GAME_SCRIPT_ID,
  HERO_KEY,
  HERO_SCRIPT_ID,
  HEROES_KEY,
  HEROES_SCRIPT_ID,
  isBlocksKey,
  isEnemiesKey,
  isGameKey,
  isHeroesKey,
  isHeroKey,
  isReservedScriptId,
  isUnitBlockKey,
  LAST_BLOCK_KEY,
  LAST_BLOCK_SCRIPT_ID,
  MIDDLE_BLOCK_KEY,
  MIDDLE_BLOCK_SCRIPT_ID,
  RESERVED_SCRIPT_IDS,
  reservedScriptIdProblem,
  SPLAT_LABS_ENTITIES,
  THIS_ONE_KEY,
  THIS_ONE_SCRIPT_ID,
} from "./entities";

export {
  isScriptBuilderSetting,
  SCRIPT_BUILDER_SETTING_WORDS,
  SCRIPT_BUILDER_SETTINGS,
} from "./builder-settings";
export type { ScriptBuilderSetting } from "./builder-settings";

export {
  placeProperty,
  placeVariable,
  readPlaceVariable,
  SCRIPT_SETTING_VALUES,
  SCRIPT_WORD_SETTINGS,
  SPLAT_LABS_PROPERTIES,
  SPLAT_LABS_PROPERTY_STEPS,
} from "./place-values";
export type {
  ScriptPlaceValue,
  ScriptSettingValue,
  SplatLabsWho,
} from "./place-values";

export { SPLAT_LABS_MESSAGE_VALUES, MESSAGE_BROUGHT } from "./message-values";

export { splatLabsPropertyProblem } from "./property-rules";
export { SPLAT_LABS_RETIRED } from "./retired";
export { SPLAT_LABS_REVIEW_HOOKS } from "./review-hooks";
