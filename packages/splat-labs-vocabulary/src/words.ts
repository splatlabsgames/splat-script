/**
 * The words a Splat Labs script can use. This one table drives the script
 * reader, the Scripts window's word list and autocomplete, and the help
 * page, so they never disagree.
 */
import {
  SCRIPT_CORE_WORDS,
  type OwnerTest,
  type ScriptArgLimits,
  type ScriptWordKind,
  type WordDef,
} from "@splatlabsgames/splat-script";

import type { ScriptArgKind } from "./arg-kinds";
import {
  SCRIPT_CHARACTER_EFFECT_WORDS,
  SCRIPT_DEFEAT_EFFECT_WORDS,
  SCRIPT_LEVEL_EFFECT_WORDS,
  SCRIPT_WEAPON_NAMES,
} from "./names";
import type { SplatLabsCharacter, SplatLabsGame } from "./owners";

export type ScriptWordId =
  // Events
  | "start"
  | "heard"
  | "see_hero"
  | "lose_hero"
  | "hero_swings"
  | "hit"
  | "beaten"
  | "hero_touches"
  | "every"
  | "after"
  | "talked_to"
  | "hero_near"
  | "hero_leaves"
  | "reach_edge"
  | "bump_wall"
  | "land"
  // Game and level events
  | "game_starts"
  | "level_starts"
  | "hero_enters"
  | "hero_exits"
  | "thing_beaten"
  | "thing_hit"
  | "family_beaten"
  | "hero_picks_up"
  | "hero_opens"
  | "switch_switched_on"
  | "switch_switched_off"
  | "hero_hurt"
  | "hero_beaten"
  | "hero_back"
  | "hero_coin"
  | "hero_talks_to"
  | "hero_shard"
  | "hero_goal_key"
  | "hero_skill"
  | "hero_heart"
  | "countdown_ends_event"
  | "game_over_event"
  | "game_won_event"
  | "game_lost_event"
  | "hero_checkpoint"
  | "hero_goal"
  | "hero_power_up"
  | "hero_extra_life"
  | "hero_spring"
  | "hero_shield_breaks"
  | "hero_mystery_box"
  // The hero script's own events, and game and level scripts' "when any
  // {Heroes} …"
  | "hero_jumps"
  | "hero_attacks"
  | "hero_crouches"
  | "hero_still"
  | "hero_join"
  | "heroes_join"
  | "heroes_leave"
  | "heroes_hurt"
  | "heroes_back"
  | "heroes_coin"
  | "heroes_shard"
  | "heroes_goal_key"
  | "heroes_skill"
  | "heroes_heart"
  | "heroes_power_up"
  | "heroes_extra_life"
  | "heroes_shield_breaks"
  | "heroes_jumps"
  | "heroes_attacks"
  | "heroes_crouches"
  // Farming
  | "hero_tills"
  | "hero_plants"
  | "hero_harvests"
  | "heroes_tills"
  | "heroes_plants"
  | "heroes_harvests"
  | "crop_ripe"
  // Pests
  | "hero_shoos"
  | "heroes_shoos"
  | "pest_comes"
  | "crop_set_back"
  // Helping a villager
  | "hero_helps"
  | "heroes_helps"
  | "helped"
  /** "when" and a check, as an "if" has: once each time it comes true. */
  | "becomes_true"
  // Modes
  | "patrol"
  | "wander"
  | "stand_guard"
  | "stand_still"
  | "chase"
  | "fight_smart"
  | "follow"
  | "flee"
  | "watch"
  | "charge"
  // Steps
  | "attack"
  | "stop_attacking"
  | "use_weapon"
  | "dodge"
  | "run_away"
  | "move_toward"
  | "move_direction"
  | "my_row"
  | "my_column"
  | "walk_uphill"
  | "walk_downhill"
  | "go_home"
  | "burrow"
  | "emerge"
  | "jump_back"
  | "wait"
  | "face_hero"
  | "say"
  | "log"
  | "log_value"
  | "dump"
  // Testing a script: read here, but nothing in a game starts them.
  | "testing"
  | "before_testing"
  | "before_test"
  | "after_test"
  | "after_testing"
  | "test"
  | "broadcast"
  | "stop_message"
  | "parent"
  | "block_steps_on"
  | "block_steps_off"
  | "block_hit_below"
  | "block_hit"
  | "object_bounced"
  | "object_reached"
  | "object_goes_through"
  | "object_touched"
  | "object_opened"
  | "object_switched_on"
  | "object_switched_off"
  | "object_picked_up"
  | "my_leads_to"
  | "object_lock_me"
  | "my_sinks_when_stood_on"
  | "object_unlock_me"
  | "my_key"
  | "my_message"
  | "object_close_me"
  | "animal_lie_down"
  | "animal_stand_up"
  | "animal_face"
  | "object_stop"
  | "object_go"
  | "object_turn_around"
  | "object_fly_by"
  | "object_follow"
  | "object_fly_home"
  | "object_press"
  | "object_cut"
  | "my_press_rest"
  | "object_sink"
  | "object_rise"
  | "chandelier_lower"
  | "chandelier_raise"
  | "chandelier_rock"
  | "chandelier_stop_rocking"
  | "solid"
  | "not_solid"
  | "my_launch_speed"
  | "hide_me"
  | "bring_me_back"
  | "my_pass_through"
  | "my_memory"
  | "flash"
  | "my_name"
  | "setting_goes_up"
  | "setting_goes_down"
  | "give_gift"
  | "turn_around"
  | "jump"
  | "jump_toward"
  | "jump_away"
  | "hop_direction"
  | "jump_direction"
  // Game and level steps
  | "show"
  // A story scroll
  | "show_scroll"
  | "hide_scroll"
  // Pictures on a scroll
  | "show_addon"
  | "show_picture"
  | "show_hero"
  | "show_my_picture"
  // Settings back to the builder's
  | "restore_my"
  | "restore_level"
  | "restore_game"
  | "open_thing"
  | "close_thing"
  | "lock_thing"
  | "unlock_thing"
  | "switch_on_thing"
  | "switch_off_thing"
  | "hide_thing"
  | "bring_back"
  | "send_home"
  | "take_item"
  | "take_coins"
  | "move_hero"
  | "hero_waits"
  | "hero_moves"
  | "countdown_start"
  | "countdown_stop"
  | "level_darkness"
  | "level_weather"
  | "level_effect"
  | "game_celebrate"
  | "beat_thing"
  | "game_won"
  | "game_lost"
  | "level_won"
  | "level_lost"
  | "my_health_set"
  | "my_lives_set"
  | "hero_cant"
  | "hero_can"
  | "hero_learn"
  | "hero_forget"
  | "hero_power"
  | "give_power"
  | "touch_spot"
  | "game_starting_lives"
  | "level_gravity"
  | "level_traction"
  | "level_autoscroll"
  | "level_autoscroll_speed"
  | "play_sound"
  | "level_music"
  | "game_boss_music"
  | "game_win_music"
  // Look words
  | "my_opacity"
  | "my_hue"
  // Spin, angle and size
  | "my_angle"
  | "my_swivel_angle"
  | "my_string_length"
  | "my_string_thickness"
  | "my_string_color"
  | "spin_start"
  | "spin_stop"
  | "my_size"
  | "my_size_grows"
  | "my_size_shrinks"
  | "my_look"
  | "my_pose"
  | "my_effect"
  | "my_direction"
  | "my_weapon"
  | "attack_every"
  | "my_defeat_effect"
  | "my_speed"
  | "my_block_speed"
  | "my_walk_left"
  | "my_walk_right"
  | "my_notice_left"
  | "my_notice_right"
  | "my_walk_distance"
  | "my_notice_distance"
  | "walk_down_stairs"
  | "no_walk_down_stairs"
  | "harmless"
  | "harmful"
  | "invulnerable"
  | "vulnerable"
  | "my_grip"
  | "my_weight"
  | "my_body_motion"
  | "my_custom_weapon"
  | "my_shot_speed"
  | "my_shot_size"
  | "shot_spins"
  | "shot_no_spin"
  // Remembering, asking and giving
  | "set_variable"
  | "set_whether"
  | "set_spy"
  | "set_random"
  | "set_count"
  | "set_count_left"
  | "my_variable"
  | "secret_my_variable"
  | "variable_starts_at"
  | "add_to_list"
  | "remove_from_list"
  | "set_item"
  | "remove_item"
  | "goes_up_by"
  | "goes_down_by"
  | "give_back"
  | "ask_answer"
  | "ask_typed"
  | "give_item"
  | "give_trophy"
  | "give_coins"
  | "give_from_bag"
  | "offer"
  | "offer_answer"
  | "set_bag_count"
  | "close_shop"
  | "open_shop"
  | "put_in_bag"
  | "take_from_bag"
  | "close_their_shop"
  | "open_their_shop"
  | "hero_makes_offer"
  | "accept_offer"
  | "accept_offer_for"
  | "turn_down_offer";

/**
 * The weapons a script can name ("my weapon is lobbed shot"): each
 * weapon's label in small letters, and the games that have it. A weapon
 * a game's builder no longer offers isn't named either.
 */
export const SCRIPT_WEAPON_CHOICES: readonly {
  word: string;
  weapon: string;
  games: readonly SplatLabsGame[];
}[] = SCRIPT_WEAPON_NAMES;

/** Speeds as Object settings name them. */
export const SCRIPT_SPEED_WORDS = [
  "slow",
  "normal",
  "fast",
  "extra fast",
] as const;

/** The settings "my … goes up" and "my … goes down" move a step. */
export const SCRIPT_STEP_SETTING_WORDS = [
  "speed",
  "shot speed",
  "shot size",
  "grip",
  "weight",
] as const;

/** Body motions as Object settings name them. */
export const SCRIPT_BODY_MOTION_WORDS = [
  "none",
  "bobbing",
  "pecking",
  "spluttering",
] as const;

/** Who can use a word, as the games say it. */
export type ScriptWordOwners = {
  /** Who can use it. */
  characters: readonly SplatLabsCharacter[];
  /** The games it works in; absent is every game. */
  games?: readonly SplatLabsGame[];
  /**
   * An object's word only some kinds of object have, by object type
   * ("platform_spring"); absent is every kind's.
   */
  objectKinds?: readonly string[];
};

/**
 * One of the games' words: a word as Splat Script reads it, and who can
 * use it as the games say it, which `owners` is worked out from.
 */
export type ScriptWord = Omit<WordDef<ScriptWordId>, "limits"> &
  ScriptWordOwners & {
    /** Tighter limits than the usual ones for its numbers, if any. */
    limits?: Partial<Record<ScriptArgKind, ScriptArgLimits>>;
    /** Choices only some games have: a choice missing here is every game's. */
    choiceGames?: Readonly<Partial<Record<string, readonly SplatLabsGame[]>>>;
  };

/** A word as the table below writes it, before its owners are worked out. */
type WrittenWord = Omit<ScriptWord, "owners" | "choiceOwners">;

/** The most variables a game keeps. */
export const SCRIPT_MAX_VARIABLES = 100;
/**
 * How many letters a typed answer (`the typed answer to …`) can have when
 * the script doesn't say.
 */
export const SCRIPT_TYPED_ANSWER_LETTERS = 20;

/**
 * What "restore my …" can put back on a character, object or block: each
 * setting's name as its "my … is" line says it.
 */
export const SCRIPT_RESTORE_MY_CHOICES = [
  "opacity",
  "hue",
  "angle",
  "size",
  "look",
  "effect",
  "pose",
  "weapon",
  "shot speed",
  "shot size",
  "shot spin",
  "attack time",
  "defeat effect",
  "speed",
  "walk left",
  "walk right",
  "walk distance",
  "notice left",
  "notice right",
  "notice distance",
  "walk down stairs",
  "grip",
  "weight",
  "body motion",
  "swivel angle",
  "length",
  "thickness",
  "color",
  "pass through",
  "memory",
  "rest between presses",
  "launch speed",
  "sinks when stood on",
  "leads to",
  "key",
] as const;

/** What "restore level …" can put back on the hero's level. */
export const SCRIPT_RESTORE_LEVEL_CHOICES = [
  "autoscroll speed",
  "autoscroll",
  "darkness",
  "gravity",
  "traction",
  "weather",
  "effect",
  "music",
] as const;
/** The most letters a script can say a typed answer has. */
export const SCRIPT_TYPED_ANSWER_MAX_LETTERS = 40;
/** How big "my size is" can make a character, in percent of its own size. */
export const SCRIPT_SIZE_LIMITS: ScriptArgLimits = { min: 10, max: 400 };

/** "I am spinning" with no speed said: turns a second. */
export const SCRIPT_SPIN_TURNS_PER_SECOND = 1;

/**
 * Every way to write "I am spinning": a start ("I start spinning"), which
 * way ("left"), and how fast ("2 turns a second", "2 turns per second").
 */
const SPIN_START_PATTERNS: readonly string[] = [
  "I am spinning",
  "I start spinning",
].flatMap((start) =>
  ["", " {choice}"].flatMap((way) =>
    ["", " {turns} a second", " {turns} per second"].map(
      (speed) => `${start}${way}${speed}`,
    ),
  ),
);

/** How high a jump can go, in blocks. */
export const SCRIPT_JUMP_LIMITS: ScriptArgLimits = { min: 0.5, max: 6 };
/** How far "hop left" and "jump left" can go across, in blocks. */
export const SCRIPT_HOP_ACROSS_LIMITS: ScriptArgLimits = { min: 0.5, max: 12 };

/**
 * Words that shape a script rather than doing something, for the word
 * list and the help page. The parser knows them itself.
 */
export const SCRIPT_BLOCK_WORDS = [
  {
    id: "repeat",
    label: "repeat 3 times … end",
    example: "repeat 3 times\n  \nend",
    help: "Do the steps between “repeat” and “end” this many times. “repeat forever”, or “repeat” on its own, keeps going until “stop repeating”.",
  },
  {
    id: "repeat_until",
    label: "repeat until … end",
    example: "repeat until the {Hero} is near\n  \nend",
    help: "Do the steps between “repeat” and “end” again and again, until the check is true. It checks before every round, so if it's true already, the steps are skipped.",
  },
  {
    id: "repeat_for",
    label: "repeat for … end",
    example: "repeat for @count from 1 to 5\n  \nend",
    help: "Count with a @variable: it's 1 the first time round, then 2, up to 5. “from 10 to 1” counts down, and “by 2” goes up in twos. The @variable is the repeat's own, and is gone after “end”.",
  },
  {
    id: "repeat_for_in",
    label: "repeat for … in … end",
    example: "repeat for @month in @months\n  \nend",
    help: "Do the steps once for each value in a list, or each one in a family: @month is the one it's on now. “repeat for @number, @month in @months” also counts where it is in the list, from 1. Both @variables are the repeat's own, and are gone after “end”.",
  },
  {
    id: "repeat_all",
    label: "repeat all {…} … end",
    example: "repeat all {Enemies}\n  \nend",
    help: "Do the steps once for each one in a family, like {Enemies}, {Heroes} or one of your own. Inside, {this one} is the one it's on now. It goes top row first, left to right, through the ones here as it starts.",
  },
  {
    id: "end",
    label: "end",
    example: "end",
    help: "Closes a block. Every “when”, “every”, “after”, “learn”, “repeat”, and complete “if” chain needs its own bare “end”.",
  },
  {
    id: "stop_repeating",
    label: "stop repeating",
    example: "stop repeating",
    help: "Leave the “repeat” early, like when a check inside it comes true.",
  },
] as const;

/** A script longer than this is cut off, so it can't slow the game down. */
export const SCRIPT_MAX_LINES = 500;
export const SCRIPT_MAX_CHARACTERS = 20_000;

const BOTH: readonly SplatLabsCharacter[] = ["enemy", "villager"];
const ENEMY: readonly SplatLabsCharacter[] = ["enemy"];
const VILLAGER: readonly SplatLabsCharacter[] = ["villager"];
/**
 * Every script: characters', the game's, its levels', the hero's, blocks'
 * and placed objects'.
 */
const EVERYONE: readonly SplatLabsCharacter[] = [
  "enemy",
  "villager",
  "game",
  "level",
  "hero",
  "block",
  "object",
];
/**
 * Every script but blocks', which only react to what happens to them: no
 * rules that keep checking or keep time.
 */
const EVERYONE_BUT_BLOCKS: readonly SplatLabsCharacter[] = [
  "enemy",
  "villager",
  "game",
  "level",
  "hero",
];
/** The game's and its levels' scripts. */
const PLACES: readonly SplatLabsCharacter[] = ["game", "level"];
/** A terrain brush's script, for its blocks. */
const BLOCK: readonly SplatLabsCharacter[] = ["block"];
/**
 * Blocks' and placed objects' scripts: things on the map that only react
 * and change how they look.
 */
const BLOCK_OR_OBJECT: readonly SplatLabsCharacter[] = ["block", "object"];
/** The hero's own script. */
const HERO: readonly SplatLabsCharacter[] = ["hero"];
const ADVENTURE: readonly SplatLabsGame[] = ["adventure"];
/**
 * The kinds of Adventure thing a script can go on. The game's own list of
 * them is kept the same as this one by a test of its engine's.
 */
export const ADVENTURE_OBJECT_KINDS = [
  "animal",
  "bush",
  "tree",
  "stone_wall",
  "log",
  "gateway",
  "hint",
  "house",
  "cave",
  "castle_gate",
  "furniture",
  "chest",
  "gate",
  "gem",
  "switch",
  "door",
  "stairs",
  "sign",
  "shop",
  "harbor",
  "castle",
  "lock_key",
  "lock_gate",
  "item",
] as const;
/** Adventure things the hero walks over (adventureWalkedOver). */
const ADVENTURE_WALKED_OVER = [
  "stairs",
  "hint",
  "item",
  "lock_key",
  "log",
  "gateway",
  "harbor",
  "castle",
] as const;
/** Adventure things with a door the hero goes through. */
const ADVENTURE_DOORS = ["door", "house", "cave", "castle_gate"] as const;
/** Adventure things that can be locked and opened. */
const ADVENTURE_LOCKABLE = [
  ...ADVENTURE_DOORS,
  "chest",
  "gate",
  "lock_gate",
] as const;
const PLATFORMER: readonly SplatLabsGame[] = ["platformer"];

/**
 * The Platformer's power-ups, as "I get a shield" and "{Game} give a shield
 * to the {Hero}" name them: every kind an egg can be.
 */
export const SCRIPT_POWER_UP_CHOICES = [
  "speed boost",
  "super jump",
  "super flight",
  "fireball",
  "invincible",
  "shield",
  "extra life",
] as const;

/** Every word the reader knows, old ways of writing things among them. */

/**
 * A boss's part that hangs off another: its root burrows, and is beaten,
 * for it.
 */
export const SCRIPT_ATTACHED_PARTS: readonly OwnerTest[] = [
  { tags: ["attached-part"] },
];
/** An enemy outside a Platformer. */
const ADVENTURE_ENEMIES: OwnerTest = {
  traits: { character: ["enemy"], game: ["adventure"] },
};

const WRITTEN_WORDS: readonly WrittenWord[] = [
  // Events
  {
    ...SCRIPT_CORE_WORDS.heard,
    example: 'when "alarm"',
    characters: EVERYONE,
    help: "When any script broadcasts a message with this name, like broadcast “alarm”. Read what it brought with message @count, message 1st value, or sender name for who sent it.",
  },
  {
    id: "start",
    kind: "event",
    patterns: ["when I start"],
    example: "when I start",
    characters: [...BOTH, "hero", "block", "object"],
    help: "When the level starts, and when I come back after being beaten.",
  },
  {
    id: "block_steps_on",
    kind: "event",
    patterns: [
      "when the {Hero} steps on me",
      "when the {Hero} stands on me",
      "when the {Hero} lands on me",
    ],
    example: "when the {Hero} steps on me",
    characters: BLOCK_OR_OBJECT,
    objectKinds: [
      "moving_platform",
      "floating_platform",
      ...ADVENTURE_WALKED_OVER,
    ],
    help: "When the hero lands or walks onto me, and again each time they walk onto another of my blocks. {message target} is the block they're on.",
    target: true,
  },
  {
    id: "block_steps_off",
    kind: "event",
    patterns: ["when the {Hero} steps off me", "when the {Hero} leaves me"],
    example: "when the {Hero} steps off me",
    characters: BLOCK_OR_OBJECT,
    objectKinds: [
      "moving_platform",
      "floating_platform",
      ...ADVENTURE_WALKED_OVER,
    ],
    help: "When the hero isn't standing on any of my blocks any more. {message target} is the last block they were on.",
    target: true,
  },
  {
    id: "block_hit_below",
    kind: "event",
    patterns: [
      "when I get hit from below",
      "when I am hit from below",
      "when the {Hero} hits me from below",
    ],
    example: "when I get hit from below",
    characters: BLOCK,
    games: PLATFORMER,
    help: "When the hero jumps up and bumps their head on one of my blocks. {message target} is that block.",
    target: true,
  },
  {
    id: "block_hit",
    kind: "event",
    patterns: ["when I get hit", "when I am hit", "when the {Hero} hits me"],
    example: "when I get hit",
    characters: [...BLOCK, "object"],
    // Flyers, presses and saws; blocks have no
    // object kind, so they always can.
    objectKinds: [
      "flying_object",
      "hydraulic_press",
      "vertical_saw",
      ...ADVENTURE_OBJECT_KINDS,
    ],
    help: "When the hero's attack reaches me (or one of my blocks), once a swing. Nothing else happens to me unless my script says so. For blocks, {message target} is the block hit. For objects that share a script, it is the one hit.",
    target: true,
  },
  {
    id: "object_reached",
    kind: "event",
    patterns: ["when the {Hero} reaches me", "when the {Hero} touches me"],
    example: "when the {Hero} reaches me",
    characters: ["object"],
    objectKinds: [
      "checkpoint",
      "goal",
      "painted_object",
      ...ADVENTURE_OBJECT_KINDS,
    ],
    help: "When the hero reaches me. In an Adventure, when they walk up and touch me, once a touch. A painted object hears it when the hero touches its paint. A Platformer goal waits for this rule to finish, 5 seconds at most, before the level is won.",
    target: true,
  },
  {
    id: "object_touched",
    kind: "event",
    patterns: ["when I touch the {Hero}", "when I bump into the {Hero}"],
    example: "when I touch the {Hero}",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["flying_object", "painted_object"],
    help: "When the hero and I start touching. Harmful flyers and Dangerous painted objects hurt them too; say “I am harmless” to only hear it.",
    target: true,
  },
  {
    id: "object_goes_through",
    kind: "event",
    patterns: ["when the {Hero} goes through me", "when the {Hero} uses me"],
    example: "when the {Hero} goes through me",
    characters: ["object"],
    objectKinds: ["door", ...ADVENTURE_DOORS],
    help: "When the hero goes in through me.",
    target: true,
  },
  {
    id: "object_opened",
    kind: "event",
    patterns: ["when I am opened", "when the {Hero} opens me"],
    example: "when I am opened",
    characters: ["object"],
    objectKinds: ["door", "lock_block", ...ADVENTURE_LOCKABLE, "furniture"],
    help: "When the hero opens me.",
    target: true,
  },
  {
    id: "object_switched_on",
    kind: "event",
    patterns: ["when I am switched on", "when I get switched on"],
    example: "when I am switched on",
    characters: ["object"],
    objectKinds: ["switch"],
    help: "When I am switched on, by the hero or by a script. My blocks come back.",
    target: true,
  },
  {
    id: "object_switched_off",
    kind: "event",
    patterns: ["when I am switched off", "when I get switched off"],
    example: "when I am switched off",
    characters: ["object"],
    objectKinds: ["switch"],
    help: "When I am switched off, by the hero or by a script. My blocks are hidden.",
    target: true,
  },
  {
    id: "object_picked_up",
    kind: "event",
    patterns: ["when the {Hero} picks me up", "when I am picked up"],
    example: "when the {Hero} picks me up",
    characters: ["object"],
    objectKinds: ["lock_key", "item"],
    help: "When the hero picks me up. My script stops after this rule: I'm carried now.",
    target: true,
  },
  {
    id: "object_lock_me",
    kind: "step",
    patterns: ["lock me", "lock myself"],
    example: "lock me",
    characters: ["object"],
    objectKinds: ["door", "lock_block", ...ADVENTURE_LOCKABLE],
    help: "Lock, so the hero needs my key once more. A Platformer door with no key stays locked until a script unlocks it.",
  },
  {
    id: "object_unlock_me",
    kind: "step",
    patterns: ["unlock me", "open me", "unlock myself"],
    example: "unlock me",
    characters: ["object"],
    objectKinds: ["door", "lock_block", ...ADVENTURE_LOCKABLE],
    help: "Open, as if the hero had used my key.",
  },
  {
    id: "object_close_me",
    kind: "step",
    patterns: ["close me", "shut me", "close myself"],
    example: "close me",
    characters: ["object"],
    games: ADVENTURE,
    objectKinds: [...ADVENTURE_LOCKABLE],
    help: "Shut again, after being opened.",
  },
  {
    id: "my_leads_to",
    kind: "step",
    patterns: ["my leads to = {id}"],
    example: "my leads to = {Door 3}",
    characters: ["object"],
    objectKinds: ["door", ...ADVENTURE_DOORS],
    help: "Send the hero to another door, or to a level, by its name.",
  },
  {
    id: "my_key",
    kind: "step",
    patterns: ["my key = {id}"],
    example: "my key = {Key 2}",
    characters: ["object"],
    objectKinds: ["door", "lock_block", ...ADVENTURE_LOCKABLE],
    help: "The key that opens me now, by its name.",
  },
  {
    id: "my_message",
    kind: "step",
    patterns: ["my message = {text}", "my words are {text}"],
    example: 'my message = "Go north"',
    characters: ["object"],
    games: ADVENTURE,
    objectKinds: ["sign", "hint"],
    help: "What I say to the hero who reads me, in place of the words typed in the builder.",
  },
  {
    id: "animal_lie_down",
    kind: "step",
    patterns: ["lie down"],
    example: "lie down",
    characters: ["object"],
    games: ADVENTURE,
    objectKinds: ["animal"],
    help: "Lie down and rest where I am, until I hear “stand up” or “go”.",
  },
  {
    id: "animal_stand_up",
    kind: "step",
    patterns: ["stand up", "get up"],
    example: "stand up",
    characters: ["object"],
    games: ADVENTURE,
    objectKinds: ["animal"],
    help: "Get up and stand still.",
  },
  {
    id: "animal_face",
    kind: "step",
    patterns: ["face {choice}", "look {choice}"],
    example: "face left",
    characters: ["object"],
    games: ADVENTURE,
    objectKinds: ["animal"],
    choices: ["left", "right"],
    help: "Turn to face left or right.",
  },
  {
    id: "object_bounced",
    kind: "event",
    patterns: ["when the {Hero} bounces on me", "when I bounce the {Hero}"],
    example: "when the {Hero} bounces on me",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["platform_spring"],
    help: "When I launch the hero into the air.",
    target: true,
  },
  {
    id: "object_stop",
    kind: "step",
    patterns: ["stop"],
    example: "stop",
    characters: ["object"],
    objectKinds: [
      "platform_spring",
      "moving_platform",
      "hydraulic_press",
      "vertical_saw",
      "conveyor_belt",
      "flying_object",
      "painted_object",
      "animal",
      "stairs",
    ],
    help: "Stop what I always do until I hear “go”: a spring lies flat and doesn't bounce the hero; a platform, press, saw, belt or flyer stays still.",
  },
  {
    id: "object_go",
    kind: "step",
    patterns: ["go"],
    example: "go",
    characters: ["object"],
    objectKinds: [
      "platform_spring",
      "moving_platform",
      "hydraulic_press",
      "vertical_saw",
      "conveyor_belt",
      "flying_object",
      "painted_object",
      "animal",
      "stairs",
    ],
    help: "Start doing what I always do again, after “stop”.",
  },
  {
    id: "object_turn_around",
    kind: "step",
    patterns: ["turn around", "turn back"],
    example: "turn around",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["moving_platform", "conveyor_belt", "painted_object"],
    help: "Go back the way I came. A belt carries the other way.",
  },
  {
    id: "object_fly_by",
    kind: "step",
    beat: true,
    patterns: ["fly by", "fly by now"],
    example: "fly by",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["flying_object"],
    help: "Swoop across the screen now, along my fly-by path.",
  },
  {
    id: "object_follow",
    kind: "step",
    beat: true,
    patterns: ["follow the {Hero}"],
    example: "follow the {Hero}",
    characters: ["object"],
    objectKinds: ["flying_object", "animal"],
    help: "Go after the hero and stay by them, until I hear “fly home” (a flyer) or “go home” (an animal).",
  },
  {
    id: "object_fly_home",
    kind: "step",
    beat: true,
    patterns: ["fly home", "fly back home", "go home", "go back home"],
    example: "fly home",
    characters: ["object"],
    objectKinds: ["flying_object", "animal"],
    help: "Stop following and go back to where I was placed.",
  },
  {
    id: "object_press",
    kind: "step",
    beat: true,
    patterns: ["press", "press now"],
    example: "press",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["hydraulic_press"],
    help: "Start a press from the beginning now. After “stop”, I do just this one and wait.",
  },
  {
    id: "object_cut",
    kind: "step",
    patterns: ["cut", "cut now"],
    example: "cut",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["vertical_saw"],
    help: "Drop down and come back up now. After “stop”, I do just this one and wait at the top.",
  },
  {
    id: "my_press_rest",
    kind: "look",
    patterns: [
      "my rest between presses = {seconds} seconds",
      "my rest between presses = {seconds}",
      "my rest = {seconds} seconds",
    ],
    example: "my rest between presses = 2 seconds",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["hydraulic_press", "vertical_saw"],
    help: "How long I wait between presses (a saw: at the top and at the bottom). “settings rest between presses” is where it started.",
    limits: { seconds: { min: 0, max: 30 } },
  },
  {
    id: "object_sink",
    kind: "step",
    beat: true,
    patterns: ["sink"],
    example: "sink",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["floating_platform"],
    help: "Start sinking under the water now, as if the hero stood on me.",
  },
  {
    id: "object_rise",
    kind: "step",
    beat: true,
    patterns: ["rise", "float back up"],
    example: "rise",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["floating_platform"],
    help: "Float back up to the top of the water.",
  },
  // A chandelier's own words.
  {
    id: "chandelier_lower",
    kind: "look",
    patterns: ["lower {blocks}", "lower me {blocks}"],
    example: "lower 2 blocks over 1 second",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["chandelier"],
    glides: true,
    limits: { blocks: { min: 0.1, max: 20 } },
    help: "Let my chain out, so I hang this many blocks lower. With no time said, I go 2 blocks a second.",
  },
  {
    id: "chandelier_raise",
    kind: "look",
    patterns: ["raise {blocks}", "raise me {blocks}"],
    example: "raise 1 block",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["chandelier"],
    glides: true,
    limits: { blocks: { min: 0.1, max: 20 } },
    help: "Pull my chain in, so I hang this many blocks higher, up to where I hang from. With no time said, I go 2 blocks a second.",
  },
  {
    id: "chandelier_rock",
    kind: "look",
    patterns: [
      "I start rocking",
      "I am rocking",
      "I start rocking {degrees}",
      "I am rocking {degrees}",
    ],
    example: "I start rocking",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["chandelier"],
    limits: { degrees: { min: 1, max: 80 } },
    help: "Swing back and forth from where I hang, 15 degrees each way unless you say how far. A longer chain swings more slowly.",
  },
  {
    id: "chandelier_stop_rocking",
    kind: "look",
    patterns: ["I stop rocking", "I am not rocking"],
    example: "I stop rocking",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["chandelier"],
    help: "Stop swinging: I settle down to hang straight.",
  },
  {
    id: "my_sinks_when_stood_on",
    kind: "step",
    patterns: ["my sinks when stood on = {choice}"],
    choices: ["on", "off"],
    example: "my sinks when stood on = on",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["floating_platform"],
    help: "On: I start to sink when the hero stands on me. Off: I just float. “settings sinks when stood on” is where it started.",
  },
  {
    id: "my_launch_speed",
    kind: "look",
    patterns: [
      "my launch speed = {blocks} a second",
      "my launch speed = {blocks}",
    ],
    example: "my launch speed = 20 blocks a second",
    characters: ["object"],
    games: PLATFORMER,
    objectKinds: ["platform_spring"],
    help: "How fast I launch the hero, from 12 to 25 blocks a second. “settings launch speed” is where it started.",
    limits: { blocks: { min: 12, max: 25 } },
  },
  {
    id: "see_hero",
    kind: "event",
    patterns: [
      "when I see the {Hero}",
      "when I see the {Hero} within {blocks}",
    ],
    example: "when I see the {Hero} within 5 blocks",
    characters: ENEMY,
    help: "When the hero comes into view. Without “within”, my Notice distance in Object settings is used.",
    limits: { blocks: { min: 1, max: 20 } },
  },
  {
    id: "lose_hero",
    kind: "event",
    patterns: ["when I lose the {Hero}"],
    example: "when I lose the {Hero}",
    characters: ENEMY,
    help: "When the hero gets out of view.",
  },
  {
    id: "hero_swings",
    kind: "event",
    patterns: ["when the {Hero} swings at me"],
    example: "when the {Hero} swings at me",
    characters: ENEMY,
    help: "Just before the hero's swing would hit me. Good for “dodge”.",
  },
  {
    id: "hit",
    kind: "event",
    patterns: ["when I get hit", "when I am hit"],
    example: "when I get hit",
    characters: ENEMY,
    help: "When the hero hurts me and I'm not beaten yet.",
  },
  {
    id: "beaten",
    hiddenFrom: SCRIPT_ATTACHED_PARTS,
    kind: "event",
    patterns: ["when I am beaten", "when I get beaten"],
    example: "when I am beaten",
    characters: ENEMY,
    games: PLATFORMER,
    help: "When the hero beats me. My last rule: it runs to its end, and nothing else of mine starts. A boss that wins the level ends the level first, so turn off its “Wins the level” to use this.",
  },
  {
    id: "hero_touches",
    kind: "event",
    patterns: ["when the {Hero} touches me", "when I touch the {Hero}"],
    example: "when the {Hero} touches me",
    characters: ENEMY,
    help: "When I bump into the hero and hurt them.",
  },
  {
    ...SCRIPT_CORE_WORDS.every,
    example: "every 3 seconds",
    characters: EVERYONE_BUT_BLOCKS,
    help: "Again and again, this often, counted from when the script starts. “every 2 to 4 seconds” picks a new time between them each time, so characters don't keep step with each other. Add “and” with a check, like “every 3 seconds and @count == 3”, to skip the turns when it isn't true.",
  },
  {
    ...SCRIPT_CORE_WORDS.after,
    example: "after 3 seconds",
    characters: EVERYONE_BUT_BLOCKS,
    help: "Once, this long after I start.",
  },
  {
    id: "reach_edge",
    kind: "event",
    patterns: [
      "when I reach an edge",
      "when I reach the edge",
      "when I get to an edge",
      "when I get to the edge",
    ],
    example: "when I reach an edge",
    characters: ENEMY,
    games: PLATFORMER,
    help: "When my next step would walk off the floor I'm on.",
  },
  {
    id: "bump_wall",
    kind: "event",
    patterns: [
      "when I bump into a wall",
      "when I walk into a wall",
      "when I hit a wall",
    ],
    example: "when I bump into a wall",
    characters: ENEMY,
    games: PLATFORMER,
    help: "When I walk into a wall, or the side of the level.",
  },
  {
    id: "land",
    kind: "event",
    patterns: [
      "when I land",
      "when I hit the ground",
      "when I touch the ground",
    ],
    example: "when I land",
    characters: ENEMY,
    games: PLATFORMER,
    help: "When I come down on a floor after a jump or a fall.",
  },
  {
    id: "talked_to",
    kind: "event",
    patterns: ["when the {Hero} talks to me"],
    example: "when the {Hero} talks to me",
    characters: VILLAGER,
    help: "When the {Hero} talks to me.",
  },
  {
    id: "helped",
    kind: "event",
    patterns: ["when I am helped"],
    example: "when I am helped",
    characters: VILLAGER,
    games: ADVENTURE,
    help: "When the hero gives me what I need. It happens once.",
  },
  {
    id: "hero_makes_offer",
    kind: "event",
    patterns: ["when the {Hero} makes an offer"],
    example: "when the {Hero} makes an offer",
    characters: VILLAGER,
    games: ADVENTURE,
    help: "When the hero picks things to give me with Make offer. Count them with “… in the offer”, then “accept the offer” or “turn down the offer”. One I don't answer is turned down when this rule ends.",
  },
  {
    id: "hero_near",
    kind: "event",
    patterns: [
      "when the {Hero} comes near",
      "when the {Hero} comes within {blocks}",
    ],
    example: "when the {Hero} comes near",
    characters: VILLAGER,
    help: "When the hero walks up close: 3 blocks, unless you say how near.",
    limits: { blocks: { min: 1, max: 20 } },
  },
  {
    id: "hero_leaves",
    kind: "event",
    patterns: ["when the {Hero} walks away", "when the {Hero} goes away"],
    example: "when the {Hero} walks away",
    characters: VILLAGER,
    help: "When the hero goes more than 3 blocks away again.",
  },
  {
    ...SCRIPT_CORE_WORDS.becomes_true,
    example: "when @apples >= 3",
    characters: EVERYONE_BUT_BLOCKS,
    help: "“when” and any check an “if” can make: once each time it comes true, like “when the {Hero} has at least 10 coins”.",
  },
  {
    id: "countdown_ends_event",
    kind: "event",
    patterns: [
      "when the countdown ends",
      "when the countdown runs out",
      "when time runs out",
    ],
    example: "when the countdown ends",
    characters: PLACES,
    help: "When a countdown gets to 0.",
  },
  {
    id: "game_over_event",
    kind: "event",
    patterns: ["when the game is over", "when the game ends"],
    example: "when the game is over",
    characters: PLACES,
    help: "When the game ends, won or lost: the hero wins the level, or is beaten for good. A good place for tests.",
  },
  {
    id: "game_won_event",
    kind: "event",
    patterns: ["when the game is won"],
    example: "when the game is won",
    characters: PLACES,
    help: "When the hero wins: the level's goal is reached, or a script says the game is won.",
  },
  {
    id: "game_lost_event",
    kind: "event",
    patterns: ["when the game is lost"],
    example: "when the game is lost",
    characters: PLACES,
    help: "When the game is lost: the hero is beaten for good, or a script says the game is lost.",
  },
  {
    id: "game_starts",
    kind: "event",
    patterns: ["when the game starts", "when the game begins"],
    example: "when the game starts",
    characters: ["game"],
    help: "Once, as the game starts (and again after Try again or From start).",
  },
  {
    id: "level_starts",
    kind: "event",
    patterns: ["when the level starts", "when the level begins"],
    example: "when the level starts",
    characters: ["level"],
    help: "Once, as this level starts (and again when the level starts over). Coming back to the level doesn't set it off.",
  },
  {
    id: "hero_enters",
    kind: "event",
    patterns: [
      "when any {Heroes} enters",
      "when any {Heroes} comes in",
      "when any {Heroes} arrives",
      "when any {Heroes} enters {id}",
      "when any {Heroes} goes into {id}",
      "when any {Heroes} comes into {id}",
    ],
    example: "when any {Heroes} enters",
    characters: PLACES,
    help: "When the hero comes into this level, or into the place you name: a level, a world or a building, like the {Bakery}.",
  },
  {
    id: "hero_exits",
    kind: "event",
    patterns: [
      "when any {Heroes} leaves",
      "when any {Heroes} leaves {id}",
      "when any {Heroes} goes out of {id}",
    ],
    example: "when any {Heroes} leaves",
    characters: PLACES,
    help: "When the hero goes out of this level, or out of the place you name.",
  },
  {
    id: "thing_beaten",
    hiddenFrom: [{ ...ADVENTURE_ENEMIES, withoutTags: ["boss"] }],
    kind: "event",
    patterns: ["when {id} is beaten", "when {id} gets beaten"],
    example: "when the {Slime King} is beaten",
    characters: [...PLACES, "enemy"],
    help: "When the enemy with this ID is beaten, or a boss's part: {Slime King}'s {left head}. A boss's own scripts call it {boss}, and a part my {left head}. In a game or level script, “when any {Ghosts} is beaten” is each enemy in that family.",
  },
  {
    id: "thing_hit",
    kind: "event",
    patterns: ["when {id} gets hit", "when {id} is hit"],
    example: "when the {Slime King} gets hit",
    characters: ENEMY,
    games: ["platformer"],
    help: "When the enemy with this ID, or a boss's part ({Slime King}'s {left head}, or my {left head} in the boss's own scripts), takes a hit but isn't beaten yet.",
  },
  {
    // A family's last one.
    id: "family_beaten",
    kind: "event",
    patterns: ["when all {id} are beaten", "when every {id} is beaten"],
    example: "when all {Ghosts} are beaten",
    characters: PLACES,
    help: "When the last enemy in this family in the hero's level is beaten. For one at a time, write “when any {Ghosts} is beaten”.",
  },
  {
    id: "hero_picks_up",
    kind: "event",
    patterns: [
      "when any {Heroes} picks up {id}",
      "when any {Heroes} takes {id}",
      "when any {Heroes} picks up {item}",
    ],
    example: "when any {Heroes} picks up the {Gold key}",
    characters: PLACES,
    help: "When the hero picks up the thing with this ID, or an item by its name in quotes.",
  },
  {
    id: "hero_opens",
    kind: "event",
    patterns: ["when any {Heroes} opens {id}"],
    example: "when any {Heroes} opens the {North door}",
    characters: PLACES,
    help: "When the hero opens the door, lock or chest with this ID.",
  },
  {
    id: "switch_switched_on",
    kind: "event",
    patterns: ["when {id} is switched on", "when {id} gets switched on"],
    example: "when the {Switch 1} is switched on",
    characters: PLACES,
    help: "When the switch with this ID is switched on, by the hero or by a script. It must be in the hero's level.",
  },
  {
    id: "switch_switched_off",
    kind: "event",
    patterns: ["when {id} is switched off", "when {id} gets switched off"],
    example: "when the {Switch 1} is switched off",
    characters: PLACES,
    help: "When the switch with this ID is switched off, by the hero or by a script. It must be in the hero's level.",
  },
  {
    id: "hero_hurt",
    kind: "event",
    patterns: ["when I get hurt", "when I am hurt", "when I get hit"],
    example: "when I get hurt",
    characters: HERO,
    help: "Each time I'm hurt.",
  },
  {
    id: "heroes_hurt",
    kind: "event",
    patterns: [
      "when {id} gets hurt",
      "when {id} is hurt",
      "when {id} gets hit",
    ],
    example: "when any {Heroes} gets hurt",
    characters: PLACES,
    help: "Each time a hero is hurt. Inside the rule, the {Hero} is that hero.",
  },
  {
    id: "hero_beaten",
    kind: "event",
    patterns: ["when I am beaten", "when I get beaten"],
    example: "when I am beaten",
    characters: HERO,
    help: "When I run out of health.",
  },
  {
    id: "hero_back",
    kind: "event",
    patterns: ["when I come back", "when I am back"],
    example: "when I come back",
    characters: HERO,
    help: "When I come back to play after being beaten (online, with Respawn).",
  },
  {
    id: "heroes_back",
    kind: "event",
    patterns: ["when {id} comes back", "when {id} is back"],
    example: "when any {Heroes} comes back",
    characters: PLACES,
    help: "When a beaten hero comes back to play (online, with Respawn). Inside the rule, the {Hero} is that hero.",
  },
  {
    id: "hero_coin",
    kind: "event",
    patterns: [
      "when I collect a coin",
      "when I get a coin",
      "when I pick up a coin",
      "when I find coins",
    ],
    example: "when I collect a coin",
    characters: HERO,
    help: "Each time I pick up coins.",
  },
  {
    id: "heroes_coin",
    kind: "event",
    patterns: [
      "when {id} collects a coin",
      "when {id} gets a coin",
      "when {id} picks up a coin",
    ],
    example: "when any {Heroes} collects a coin",
    characters: PLACES,
    help: "Each time a hero picks up coins. Inside the rule, the {Hero} is that hero.",
  },
  {
    id: "hero_talks_to",
    kind: "event",
    patterns: ["when any {Heroes} talks to {id}"],
    example: "when any {Heroes} talks to the {Baker}",
    characters: PLACES,
    games: ADVENTURE,
    help: "When the hero talks to the villager with this ID.",
  },
  {
    id: "hero_shard",
    kind: "event",
    patterns: [
      "when I find a shard",
      "when I get a shard",
      "when I pick up a shard",
    ],
    example: "when I find a shard",
    characters: HERO,
    games: ADVENTURE,
    help: "Each time I find one of the goal's shards.",
  },
  {
    id: "heroes_shard",
    kind: "event",
    patterns: ["when {id} finds a shard", "when {id} gets a shard"],
    example: "when any {Heroes} finds a shard",
    characters: PLACES,
    games: ADVENTURE,
    help: "Each time a hero finds one of the goal's shards. Inside the rule, the {Hero} is that hero.",
  },
  {
    id: "hero_goal_key",
    kind: "event",
    patterns: ["when I get a goal key", "when I find a goal key"],
    example: "when I get a goal key",
    characters: HERO,
    games: ADVENTURE,
    help: "Each time I find one of the goal's keys.",
  },
  {
    id: "heroes_goal_key",
    kind: "event",
    patterns: ["when {id} gets a goal key", "when {id} finds a goal key"],
    example: "when any {Heroes} gets a goal key",
    characters: PLACES,
    games: ADVENTURE,
    help: "Each time a hero finds one of the goal's keys. Inside the rule, the {Hero} is that hero.",
  },
  {
    id: "hero_skill",
    kind: "event",
    patterns: ["when I gain a skill"],
    example: "when I gain a skill",
    characters: HERO,
    games: ADVENTURE,
    help: "When I gain a skill, like Dash. Inside the rule, message skill is which one: dash, smash or swim.",
    brings: ["skill"],
  },
  {
    id: "heroes_skill",
    kind: "event",
    patterns: ["when {id} gains a skill"],
    example: "when any {Heroes} gains a skill",
    characters: PLACES,
    games: ADVENTURE,
    help: "When a hero gains a skill, like Dash. Inside the rule, the {Hero} is that hero, and message skill is which one: dash, smash or swim.",
    brings: ["skill"],
  },
  {
    id: "hero_heart",
    kind: "event",
    patterns: ["when I gain a heart"],
    example: "when I gain a heart",
    characters: HERO,
    games: ADVENTURE,
    help: "When I get one more heart, however I got it: found, bought or given. With 10 hearts already, a Heart only fills them, so this does not happen.",
  },
  {
    id: "heroes_heart",
    kind: "event",
    patterns: ["when {id} gains a heart"],
    example: "when any {Heroes} gains a heart",
    characters: PLACES,
    games: ADVENTURE,
    help: "When a hero gets one more heart. Inside the rule, the {Hero} is that hero. In a team game every hero gains the heart, so it happens once for each of them.",
  },
  {
    id: "hero_tills",
    kind: "event",
    patterns: ["when I till"],
    example: "when I till",
    characters: HERO,
    games: ADVENTURE,
    help: "Each time my hoe turns a block of grass into tilled land.",
  },
  {
    id: "heroes_tills",
    kind: "event",
    patterns: ["when {id} tills"],
    example: "when any {Heroes} tills",
    characters: PLACES,
    games: ADVENTURE,
    help: "Each time a hero's hoe turns a block of grass into tilled land. Inside the rule, the {Hero} is that hero.",
  },
  {
    id: "hero_plants",
    kind: "event",
    patterns: ["when I plant"],
    example: "when I plant",
    characters: HERO,
    games: ADVENTURE,
    help: "Each time I plant a seed. Inside the rule, message crop is which crop: wheat, carrots, potatoes, cabbages or pumpkins.",
    brings: ["crop"],
  },
  {
    id: "heroes_plants",
    kind: "event",
    patterns: ["when {id} plants"],
    example: "when any {Heroes} plants",
    characters: PLACES,
    games: ADVENTURE,
    help: "Each time a hero plants a seed. Inside the rule, the {Hero} is that hero, and message crop is which crop: wheat, carrots, potatoes, cabbages or pumpkins.",
    brings: ["crop"],
  },
  {
    id: "hero_harvests",
    kind: "event",
    patterns: ["when I harvest"],
    example: "when I harvest",
    characters: HERO,
    games: ADVENTURE,
    help: "Each time I harvest a ripe crop. Inside the rule, message crop is which crop: wheat, carrots, potatoes, cabbages or pumpkins.",
    brings: ["crop"],
  },
  {
    id: "heroes_harvests",
    kind: "event",
    patterns: ["when {id} harvests"],
    example: "when any {Heroes} harvests",
    characters: PLACES,
    games: ADVENTURE,
    help: "Each time a hero harvests a ripe crop. Inside the rule, the {Hero} is that hero, and message crop is which crop: wheat, carrots, potatoes, cabbages or pumpkins.",
    brings: ["crop"],
  },
  {
    id: "hero_helps",
    kind: "event",
    patterns: ["when I help a villager"],
    example: "when I help a villager",
    characters: HERO,
    games: ADVENTURE,
    help: "Each time I give a villager what they need.",
  },
  {
    id: "heroes_helps",
    kind: "event",
    patterns: ["when {id} helps a villager"],
    example: "when any {Heroes} helps a villager",
    characters: PLACES,
    games: ADVENTURE,
    help: "Each time a hero gives a villager what they need. Inside the rule, the {Hero} is that hero.",
  },
  {
    id: "crop_ripe",
    kind: "event",
    patterns: ["when a crop is ripe", "when a crop is ready"],
    example: "when a crop is ripe",
    characters: PLACES,
    games: ADVENTURE,
    help: "When a crop in the hero's level is ready to harvest. It happens once for each kind of crop, not once for each plant. Inside the rule, message crop is which crop: wheat, carrots, potatoes, cabbages or pumpkins.",
    brings: ["crop"],
  },
  {
    id: "hero_shoos",
    kind: "event",
    patterns: ["when I shoo a pest"],
    example: "when I shoo a pest",
    characters: HERO,
    games: ADVENTURE,
    help: "Each time I scare a pest away from a crop. Inside the rule, message pest is which pest (raven, locusts or boar), and message crop is the crop it was after: wheat, carrots, potatoes, cabbages or pumpkins.",
    brings: ["pest", "crop"],
  },
  {
    id: "heroes_shoos",
    kind: "event",
    patterns: ["when {id} shoos a pest"],
    example: "when any {Heroes} shoos a pest",
    characters: PLACES,
    games: ADVENTURE,
    help: "Each time a hero scares a pest away from a crop. Inside the rule, the {Hero} is that hero, message pest is which pest (raven, locusts or boar), and message crop is the crop it was after: wheat, carrots, potatoes, cabbages or pumpkins.",
    brings: ["pest", "crop"],
  },
  {
    id: "pest_comes",
    kind: "event",
    patterns: ["when a pest comes"],
    example: "when a pest comes",
    characters: PLACES,
    games: ADVENTURE,
    help: "When a pest reaches a crop in the hero's level. The hero has a few seconds to shoo it. Inside the rule, message pest is which pest (raven, locusts or boar), and message crop is which crop: wheat, carrots, potatoes, cabbages or pumpkins.",
    brings: ["pest", "crop"],
  },
  {
    id: "crop_set_back",
    kind: "event",
    patterns: ["when a crop is set back"],
    example: "when a crop is set back",
    characters: PLACES,
    games: ADVENTURE,
    help: "When a pest was not shooed in time and set a crop back a stage. Inside the rule, message pest is which pest (raven, locusts or boar), and message crop is which crop: wheat, carrots, potatoes, cabbages or pumpkins.",
    brings: ["pest", "crop"],
  },
  {
    id: "hero_checkpoint",
    kind: "event",
    patterns: [
      "when any {Heroes} reaches a checkpoint",
      "when any {Heroes} gets to a checkpoint",
      "when any {Heroes} reaches {id}",
      "when any {Heroes} gets to {id}",
    ],
    example: "when any {Heroes} reaches a checkpoint",
    characters: PLACES,
    games: PLATFORMER,
    help: "When the hero reaches a checkpoint flag, or the one with this ID.",
  },
  {
    id: "hero_goal",
    kind: "event",
    patterns: [
      "when any {Heroes} reaches the goal",
      "when any {Heroes} gets to the goal",
    ],
    example: "when any {Heroes} reaches the goal",
    characters: PLACES,
    games: PLATFORMER,
    help: "When the hero reaches the goal flag, just as the level ends.",
  },
  {
    id: "hero_power_up",
    kind: "event",
    patterns: [
      "when I hatch a power-up",
      "when I hatch a power up",
      "when I get a power-up",
      "when I get a power up",
    ],
    example: "when I hatch a power-up",
    characters: HERO,
    games: PLATFORMER,
    help: "When I hatch a power-up egg. Inside the rule, message power-up is which one, like speed boost.",
    brings: ["power-up"],
  },
  {
    id: "heroes_power_up",
    kind: "event",
    patterns: [
      "when {id} hatches a power-up",
      "when {id} hatches a power up",
      "when {id} gets a power-up",
      "when {id} gets a power up",
    ],
    example: "when any {Heroes} hatches a power-up",
    characters: PLACES,
    games: PLATFORMER,
    help: "When a hero hatches a power-up egg. Inside the rule, the {Hero} is that hero, and message power-up is which one, like speed boost.",
    brings: ["power-up"],
  },
  {
    id: "hero_extra_life",
    kind: "event",
    patterns: ["when I get an extra life", "when I get a life"],
    example: "when I get an extra life",
    characters: HERO,
    games: PLATFORMER,
    help: "When I earn an extra life.",
  },
  {
    id: "heroes_extra_life",
    kind: "event",
    patterns: ["when {id} gets an extra life", "when {id} gets a life"],
    example: "when any {Heroes} gets an extra life",
    characters: PLACES,
    games: PLATFORMER,
    help: "When a hero earns an extra life. Inside the rule, the {Hero} is that hero.",
  },
  {
    id: "hero_spring",
    kind: "event",
    patterns: [
      "when any {Heroes} bounces on a spring",
      "when any {Heroes} bounces on {id}",
    ],
    example: "when any {Heroes} bounces on a spring",
    characters: PLACES,
    games: PLATFORMER,
    help: "When the hero bounces on a spring, or on the one with this ID.",
  },
  {
    id: "hero_shield_breaks",
    kind: "event",
    patterns: ["when my shield breaks", "when I lose a shield"],
    example: "when my shield breaks",
    characters: HERO,
    games: PLATFORMER,
    help: "When one of my shields breaks.",
  },
  {
    id: "heroes_shield_breaks",
    kind: "event",
    patterns: ["when {id} loses a shield"],
    example: "when any {Heroes} loses a shield",
    characters: PLACES,
    games: PLATFORMER,
    help: "When one of a hero's shields breaks. Inside the rule, the {Hero} is that hero.",
  },
  {
    id: "hero_jumps",
    kind: "event",
    patterns: ["when I jump"],
    example: "when I jump",
    characters: HERO,
    games: PLATFORMER,
    help: "Each time I jump.",
  },
  {
    id: "heroes_jumps",
    kind: "event",
    patterns: ["when {id} jumps"],
    example: "when any {Heroes} jumps",
    characters: PLACES,
    games: PLATFORMER,
    help: "Each time a hero jumps. Inside the rule, the {Hero} is that hero.",
  },
  {
    id: "hero_attacks",
    kind: "event",
    patterns: ["when I attack", "when I swing"],
    example: "when I attack",
    characters: HERO,
    help: "Each time I attack.",
  },
  {
    id: "heroes_attacks",
    kind: "event",
    patterns: ["when {id} attacks", "when {id} swings"],
    example: "when any {Heroes} attacks",
    characters: PLACES,
    help: "Each time a hero attacks. Inside the rule, the {Hero} is that hero.",
  },
  {
    id: "hero_crouches",
    kind: "event",
    patterns: ["when I crouch", "when I duck"],
    example: "when I crouch",
    characters: HERO,
    games: PLATFORMER,
    help: "Each time I crouch down.",
  },
  {
    id: "heroes_crouches",
    kind: "event",
    patterns: ["when {id} crouches", "when {id} ducks"],
    example: "when any {Heroes} crouches",
    characters: PLACES,
    games: PLATFORMER,
    help: "Each time a hero crouches down. Inside the rule, the {Hero} is that hero.",
  },
  {
    id: "hero_still",
    kind: "event",
    patterns: [
      "when I stand still for {seconds}",
      "when I stay still for {seconds}",
    ],
    example: "when I stand still for 5 seconds",
    characters: HERO,
    help: "When I've stood still this long. Moving again lets it happen again.",
  },
  {
    id: "hero_join",
    kind: "event",
    patterns: ["when I join", "when I join the game"],
    example: "when I join",
    characters: HERO,
    help: "When I come into the game, alone or online: the hero script's start.",
  },
  {
    id: "heroes_join",
    kind: "event",
    patterns: ["when {id} joins"],
    example: "when any {Heroes} joins",
    characters: ["game"],
    help: "Online, each time a hero joins the game, and for everyone at the start. Inside the rule, the {Hero} is the one who joined.",
  },
  {
    id: "heroes_leave",
    kind: "event",
    patterns: ["when {id} quits"],
    example: "when any {Heroes} quits",
    characters: ["game"],
    help: "Online, each time a hero leaves the game. Inside the rule, the {Hero} is the one who left.",
  },
  {
    id: "hero_mystery_box",
    kind: "event",
    patterns: [
      "when any {Heroes} opens a mystery box",
      "when any {Heroes} breaks a mystery box",
    ],
    example: "when any {Heroes} opens a mystery box",
    characters: PLACES,
    games: PLATFORMER,
    help: "When the hero breaks open a mystery box.",
  },

  // Modes
  {
    id: "patrol",
    kind: "mode",
    beat: true,
    patterns: ["patrol", "patrol {blocks}"],
    example: "patrol",
    characters: ENEMY,
    help: "Walk about near my start: as far as my Walk distance in Object settings, or as many blocks as you say.",
    limits: { blocks: { min: 1, max: 20 } },
  },
  {
    id: "wander",
    kind: "mode",
    beat: true,
    patterns: [
      "wander",
      "wander {blocks}",
      "wander around",
      "wander around {blocks}",
    ],
    example: "wander",
    characters: BOTH,
    help: "Stroll about near my start, turning when something's in the way: a little way, or as many blocks as you say.",
    limits: { blocks: { min: 1, max: 20 } },
  },
  {
    id: "stand_guard",
    kind: "mode",
    patterns: ["stand guard", "guard"],
    example: "stand guard",
    characters: ENEMY,
    help: "Stay put and turn to face a hero I see.",
  },
  {
    id: "stand_still",
    kind: "mode",
    patterns: ["stand still", "stay put", "stay still"],
    example: "stand still",
    characters: BOTH,
    help: "Stay on my block.",
  },
  {
    id: "chase",
    kind: "mode",
    beat: true,
    patterns: ["chase the {Hero}", "chase"],
    example: "chase the {Hero}",
    characters: ENEMY,
    help: "Run after the hero and bite.",
  },
  {
    id: "fight_smart",
    kind: "mode",
    beat: true,
    patterns: ["fight smart", "fight smartly"],
    example: "fight smart",
    characters: ENEMY,
    // Side-on, there's no circling round the hero.
    games: ADVENTURE,
    help: "Circle the hero, dart in to bite, and back off again.",
  },
  {
    id: "follow",
    kind: "mode",
    beat: true,
    patterns: ["follow the {Hero}", "follow"],
    example: "follow the {Hero}",
    characters: BOTH,
    help: "Stay a little way behind the hero, without hurting them.",
  },
  {
    id: "flee",
    kind: "mode",
    beat: true,
    patterns: ["run away", "keep away", "keep away from the {Hero}"],
    example: "run away",
    characters: BOTH,
    help: "Keep away from the {Hero} while I can see them.",
  },

  {
    id: "watch",
    kind: "mode",
    patterns: ["watch the {Hero}", "keep watching the {Hero}"],
    example: "watch the {Hero}",
    characters: BOTH,
    help: "Stand still and keep turning to face the {Hero}.",
  },
  {
    id: "charge",
    kind: "mode",
    beat: true,
    patterns: ["charge at the {Hero}", "charge the {Hero}", "charge"],
    example: "charge at the {Hero}",
    characters: ENEMY,
    games: PLATFORMER,
    help: "Swimmers: rush fast at the hero I can see. Walkers chase them.",
  },

  // Steps
  {
    id: "turn_around",
    kind: "step",
    patterns: ["turn around", "turn back"],
    example: "turn around",
    characters: ENEMY,
    games: PLATFORMER,
    help: "Face the other way, and walk that way if I'm walking.",
  },
  {
    id: "attack",
    kind: "step",
    patterns: ["attack", "attack the {Hero}", "start attacking"],
    example: "attack",
    characters: ENEMY,
    help: "Use my weapon on the hero whenever I can. With no weapon, I bite.",
  },
  {
    id: "stop_attacking",
    kind: "step",
    patterns: ["stop attacking"],
    example: "stop attacking",
    characters: ENEMY,
    help: "Stop using my weapon until I'm told to attack again.",
  },
  {
    id: "use_weapon",
    kind: "step",
    patterns: ["use my weapon", "fire my weapon"],
    example: "use my weapon",
    characters: ENEMY,
    games: PLATFORMER,
    help: "Use my weapon once, right now, at the hero, even after “stop attacking”. The next line waits until the shot is away. With no weapon, or Charge or Spooky, nothing happens.",
  },
  {
    id: "dodge",
    kind: "step",
    beat: true,
    patterns: ["dodge"],
    example: "dodge",
    characters: ENEMY,
    games: ADVENTURE,
    help: "Slip out of the way. Use it under “when the {Hero} swings at me”.",
  },
  {
    id: "run_away",
    kind: "step",
    beat: true,
    patterns: ["run away {blocks}", "back off {blocks}"],
    example: "run away 3 blocks",
    characters: BOTH,
    help: "Run this far away from the {Hero}, then carry on. Add “over 2 seconds” or “slowly” to set how long it takes.",
    limits: { blocks: { min: 1, max: 20 } },
    timed: true,
  },
  {
    id: "move_toward",
    kind: "step",
    beat: true,
    patterns: [
      "move toward the {Hero} {blocks}",
      "go toward the {Hero} {blocks}",
    ],
    example: "move toward the {Hero} 2 blocks",
    characters: BOTH,
    help: "Walk this far toward the hero, then carry on.",
    limits: { blocks: { min: 1, max: 20 } },
    timed: true,
  },
  {
    id: "move_direction",
    kind: "step",
    beat: true,
    patterns: [
      "move {choice} {blocks}",
      "walk {choice} {blocks}",
      "go {choice} {blocks}",
    ],
    example: "move left 3 blocks",
    characters: [...BOTH, "block", "object"],
    // Adventure things slide;
    // doors, houses, stairs and animals stay where they are.
    objectKinds: ADVENTURE_OBJECT_KINDS.filter(
      (kind) =>
        !["door", "house", "cave", "castle_gate", "stairs", "animal"].includes(
          kind,
        ),
    ),
    help: "Walk this far left, right, up or down (in a Platformer, left or right), then carry on. Blocks move all four ways, and carry whoever stands on them. Adventure things slide, and stop at anything in the way.",
    limits: { blocks: { min: 1, max: 20 } },
    choices: ["left", "right", "up", "down"],
    timed: true,
  },
  {
    // The lexer reads "my row" as one value, so the line is read as
    // setting it, and a phrase hook names it this word.
    id: "my_row",
    kind: "step",
    patterns: ["my row = {value}"],
    example: "my row = 2",
    characters: BOTH,
    help: "Jump straight to this row. Row 1 is the bottom of the map. If I can't stand there, I stay put.",
  },
  {
    id: "my_column",
    kind: "step",
    patterns: ["my column = {value}"],
    example: "my column = 4",
    characters: BOTH,
    help: "Jump straight to this column. Column 1 is the left edge of the map. Set my row on the next line, and I go to both at once.",
  },
  {
    id: "walk_uphill",
    kind: "step",
    beat: true,
    patterns: [
      "walk uphill {blocks}",
      "walk uphill",
      "go uphill {blocks}",
      "go uphill",
      "move uphill {blocks}",
      "move uphill",
    ],
    example: "walk uphill",
    characters: ENEMY,
    games: PLATFORMER,
    help: "On a tipped seesaw platform, walk up it until it's level, or this far, like “walk uphill 2 blocks”. Nothing when it's level.",
    limits: { blocks: { min: 1, max: 20 } },
  },
  {
    id: "walk_downhill",
    kind: "step",
    beat: true,
    patterns: [
      "walk downhill {blocks}",
      "walk downhill",
      "go downhill {blocks}",
      "go downhill",
      "move downhill {blocks}",
      "move downhill",
    ],
    example: "walk downhill",
    characters: ENEMY,
    games: PLATFORMER,
    help: "On a tipped seesaw platform, walk down it until it's level, or this far, like “walk downhill 2 blocks”. Nothing when it's level.",
    limits: { blocks: { min: 1, max: 20 } },
  },
  {
    id: "go_home",
    kind: "step",
    beat: true,
    patterns: ["go home", "go back home", "go back"],
    example: "go home",
    characters: BOTH,
    help: "Walk back to where I started.",
    timed: true,
  },
  {
    id: "jump_back",
    kind: "step",
    beat: true,
    patterns: ["jump back", "hop back"],
    example: "jump back",
    characters: ENEMY,
    help: "Hop a little way back from the {Hero}.",
  },
  {
    id: "jump",
    kind: "step",
    beat: true,
    patterns: ["jump", "jump up", "jump up {height}"],
    example: "jump",
    characters: ENEMY,
    games: PLATFORMER,
    help: "Jump straight up (2 blocks, or as high as it says, like “jump up 4 blocks”), and land before the next line.",
    limits: { height: SCRIPT_JUMP_LIMITS },
  },
  {
    id: "jump_toward",
    kind: "step",
    beat: true,
    patterns: [
      "jump toward the {Hero}",
      "jump at the {Hero}",
      "jump toward the {Hero}, up {height}",
      "jump at the {Hero}, up {height}",
      "jump up {height}, toward the {Hero}",
    ],
    example: "jump toward the {Hero}",
    characters: ENEMY,
    games: PLATFORMER,
    help: "Leap toward the hero, onto a ledge or over a gap, and land before the next line. “jump toward the {Hero}, up 3 blocks” says how high.",
    limits: { height: SCRIPT_JUMP_LIMITS },
  },
  {
    id: "jump_away",
    kind: "step",
    beat: true,
    patterns: [
      "jump away",
      "jump away from the {Hero}",
      "jump away, up {height}",
      "jump away from the {Hero}, up {height}",
      "jump up {height}, away",
      "jump up {height}, away from the {Hero}",
    ],
    example: "jump away",
    characters: ENEMY,
    games: PLATFORMER,
    help: "Leap away from the {Hero}, and land before the next line. “jump away, up 3 blocks” says how high.",
    limits: { height: SCRIPT_JUMP_LIMITS },
  },
  {
    id: "hop_direction",
    kind: "step",
    beat: true,
    patterns: ["hop {choice}", "hop {choice} {blocks}"],
    example: "hop left 1 block",
    characters: ENEMY,
    games: PLATFORMER,
    help: "A short, low hop left or right (1 block, or as far as it says), landing before the next line.",
    limits: { blocks: SCRIPT_HOP_ACROSS_LIMITS },
    choices: ["left", "right"],
  },
  {
    id: "jump_direction",
    kind: "step",
    beat: true,
    patterns: [
      "jump {choice}",
      "jump {choice} {blocks}",
      "jump {choice} {blocks}, up {height}",
      "jump {choice}, up {height}",
      "jump up {height}, {choice} {blocks}",
      "jump up {height}, {choice}",
    ],
    example: "jump left 3 blocks, up 3 blocks",
    characters: ENEMY,
    games: PLATFORMER,
    help: "One jump left or right this far (2 blocks if it doesn't say), 2 blocks high or as high as its “up” part says, landing before the next line. The parts can come in either order.",
    limits: { blocks: SCRIPT_HOP_ACROSS_LIMITS, height: SCRIPT_JUMP_LIMITS },
    choices: ["left", "right"],
  },
  {
    id: "burrow",
    // "I burrow over 2 seconds and go" carries on while it sinks.
    andGo: true,
    hiddenFrom: SCRIPT_ATTACHED_PARTS,
    overLimits: { min: 0, max: 30 },
    kind: "step",
    beat: true,
    patterns: ["I burrow"],
    example: "I burrow over 0.5 seconds",
    characters: ENEMY,
    timed: true,
    help: "Go underground, where nobody can touch or hurt me. Without a time it happens instantly. With a time, finish before the next line; add ‘and go’ to carry on while sinking.",
  },
  {
    id: "emerge",
    andGo: true,
    hiddenFrom: SCRIPT_ATTACHED_PARTS,
    overLimits: { min: 0, max: 30 },
    kind: "step",
    beat: true,
    patterns: ["I emerge"],
    example: "I emerge over 0.5 seconds",
    characters: ENEMY,
    timed: true,
    help: "Come out of the ground. Without a time it happens instantly. With a time, finish before the next line; add ‘and go’ to keep sensing while rising. Object settings choose how much is above ground.",
  },
  {
    ...SCRIPT_CORE_WORDS.wait,
    example: "wait 1 second",
    characters: EVERYONE,
    help: "Stand still this long. Short waits can be in words: “wait half a second”, “wait a quarter of a second”. “wait 1 to 3 seconds” picks a time between them.",
  },
  {
    id: "face_hero",
    kind: "step",
    patterns: ["face the {Hero}", "look at the {Hero}", "turn to the {Hero}"],
    example: "face the {Hero}",
    characters: BOTH,
    help: "Turn to look at the {Hero}.",
  },
  {
    id: "my_name",
    kind: "look",
    patterns: ["my name = {text}"],
    example: 'my name = "Goblin"',
    characters: [...BOTH, "hero"],
    help: "The name the messages I broadcast give as sender name. Until I set one, it's my brush's name, like “Bubble, green”. A name is words, not an ID: other scripts still point at me with my ID.",
  },
  {
    ...SCRIPT_CORE_WORDS.broadcast,
    example: 'broadcast "alarm"',
    characters: EVERYONE,
    help: "Set off every “when” with this name, in every script, and wait until they're all done. Give it values by name, like broadcast “alarm” with @count = 5, and they read them as message @count. End with “and go” to carry on straight away.",
  },
  {
    ...SCRIPT_CORE_WORDS.stop_message,
    example: "stop the message",
    characters: EVERYONE,
    help: "Inside a “when” with a name: the scripts after this one don't hear the message. Put it before any step that takes time.",
  },
  {
    id: "parent",
    kind: "step",
    patterns: ["parent"],
    example: "parent",
    characters: [...BOTH, "block", "object"],
    help: "Run my family's steps for this same “when”, right here. Add a rule's first line to run another of theirs, like parent when I start, or one of their functions, like parent cheer.",
  },
  {
    id: "say",
    kind: "step",
    patterns: ["say {text}", "shout {text}"],
    example: 'say "Hello!"',
    // (See readStep in line-hooks.ts.)
    readsValue: true,
    characters: [...BOTH, "hero", ...PLACES],
    help: "Show words in a bubble above me for a few seconds. While a scroll is open (“show a scroll”), write them on the scroll instead, and wait for the player to read them. The game and level scripts say things only on a scroll.",
  },
  {
    ...SCRIPT_CORE_WORDS.log,
    example: 'log "I am chasing the hero"',
    characters: EVERYONE,
    help: "Write a line in the builder's log, to see what a script is doing while you try the game. Put a @variable in it to see its value, like log “Health is @health”. Turn on Script log in Game settings to see it; players never do.",
  },
  {
    ...SCRIPT_CORE_WORDS.log_value,
    example: "log @count",
    characters: EVERYONE,
    help: "Write what a @variable holds in the builder's log, like “@count is 3”. For a thing, it says what the thing is, its ID, its level and where it is now; for a list, each thing in it.",
  },
  {
    ...SCRIPT_CORE_WORDS.dump,
    example: "dump @count",
    characters: EVERYONE,
    help: "Write what a @variable holds in the builder's log, the way a script writes it: words in quotes, and a list or a record with everything in it, on a line each when it is long. Turn on Script log in Game settings to see it; players never do.",
  },
  {
    ...SCRIPT_CORE_WORDS.test,
    example: "test if the {Hero} health == 50",
    characters: EVERYONE,
    help: 'Check the game, with any check an “if” can make, and say whether it passed or failed. It never changes the game. Give it a name to show instead of the check: test "The hero is safe" if the {Hero} health > 50. A unit challenge shows each test as a tick or a cross; in a game of your own, tests show while you try it.',
  },
  // The rules for testing a script are the language's, so a script that has
  // them reads here. No game starts them, so they are in no word list.
  ...(
    [
      "testing",
      "before_testing",
      "before_test",
      "after_test",
      "after_testing",
    ] as const
  ).map((id): ScriptWord => ({
    ...SCRIPT_CORE_WORDS[id],
    characters: EVERYONE,
    unlisted: true,
  })),
  {
    id: "show",
    forIsSeconds: { min: 1, max: 30 },
    kind: "step",
    // "for 5 seconds" is read as a mode's is (phrases.ts), into `seconds`.
    patterns: ["show {text}"],
    example: 'show "The gate is open!"',
    characters: PLACES,
    help: "Show words in a banner across the screen, for 4 seconds or as long as you say. Banners show one after another.",
    limits: { seconds: { min: 1, max: 30 } },
  },
  {
    // A story scroll.
    id: "show_scroll",
    kind: "step",
    patterns: ["show a scroll", "show a scroll with {choice}"],
    example: "show a scroll",
    characters: [...PLACES, "hero", "villager"],
    help: "Open a scroll for a story moment. Until “hide the scroll”, “say” writes on it and questions are asked on it, and the heroes stay still. Add “with typing effect” to type the words out, or “with auto scroll” to move on by itself after a pause.",
    choices: [
      "typing effect and auto scroll",
      "auto scroll and typing effect",
      "typing effect",
      "auto scroll",
    ],
  },
  {
    id: "hide_scroll",
    kind: "step",
    patterns: ["hide the scroll", "close the scroll"],
    example: "hide the scroll",
    characters: [...PLACES, "hero", "villager"],
    help: "Put away the scroll from “show a scroll”, and let the heroes move again.",
  },
  {
    // What scripts changed goes back to the builder's setting.
    id: "restore_my",
    kind: "step",
    patterns: ["restore my {choice}"],
    example: "restore my size",
    characters: [...BOTH, "hero", "block", "object"],
    help: "Put one of my settings back to how the builder set it, whatever scripts changed: my size, opacity, hue, angle, look, effect, pose, weapon, speed and the rest. Add “over 2 seconds” to change back slowly, where the setting can.",
    choices: SCRIPT_RESTORE_MY_CHOICES,
    glides: true,
  },
  {
    id: "restore_level",
    kind: "step",
    patterns: ["restore level {choice}", "restore my {choice}"],
    example: "restore level music",
    characters: PLACES,
    help: "Put a setting of the hero's level back to its Map settings: its music, darkness, weather, effect, gravity, traction or autoscroll. Add “over 2 seconds” to change darkness, gravity or traction back slowly.",
    choices: SCRIPT_RESTORE_LEVEL_CHOICES,
    glides: true,
  },
  {
    id: "restore_game",
    kind: "step",
    patterns: ["restore {Game} {choice}"],
    example: "restore {Game} boss music",
    characters: PLACES,
    help: "Put the game's boss music or win music back to its Game settings.",
    choices: ["boss music", "win music"],
  },
  {
    // A picture on the scroll. Its
    // one value, the pose, comes after "with" by place or by its name.
    id: "show_addon",
    kind: "step",
    patterns: [
      "show addon {text}",
      "show addon {text} with {value}",
      "show addon {text} with @pose = {value}",
    ],
    example: 'show addon "Game Logo"',
    characters: [...PLACES, "hero", "villager"],
    help: 'On a scroll: show one of the game\'s sprite addons by its name, playing, in the middle of the scroll. Choose a pose with “with @pose = "Walk left"”. A weapon shows still.',
  },
  {
    id: "show_picture",
    kind: "step",
    patterns: [
      "show picture {text}",
      "show picture {text} with {value}",
      "show picture {text} with @pose = {value}",
    ],
    example: 'show picture "Boar"',
    characters: [...PLACES, "hero", "villager"],
    help: 'On a scroll: show a built-in sprite by the name the builder gives it, like “Boar” or “Cooper”, playing, in the middle of the scroll. Choose a pose with “with @pose = "Walk left"”.',
  },
  {
    id: "show_hero",
    kind: "step",
    patterns: [
      "show the {Hero}",
      "show the {Hero} with {value}",
      "show the {Hero} with @pose = {value}",
    ],
    example: "show the {Hero}",
    characters: [...PLACES, "hero", "villager"],
    help: 'On a scroll: show the hero the player plays, looking out at them, in the middle of the scroll. Choose a pose with “with @pose = "Walk left"”.',
  },
  {
    // A villager's own picture on the scroll.
    id: "show_my_picture",
    kind: "step",
    patterns: [
      "show my picture",
      "show my picture with {value}",
      "show my picture with @pose = {value}",
    ],
    example: "show my picture",
    characters: VILLAGER,
    games: ADVENTURE,
    help: 'On my scroll: show my own sprite, looking out, in the middle of the scroll. Choose a pose with “with @pose = "Walk left"”.',
  },
  {
    id: "open_thing",
    things: { kinds: ["object"], what: "doors, gates and chests open" },
    hiddenFrom: [ADVENTURE_ENEMIES],
    kind: "step",
    patterns: ["open {id}"],
    example: "open the {North door}",
    characters: [...PLACES, "block", "object", "enemy"],
    help: "Open the door, gate or lock with this ID (unlocking it first). It must be in the hero's level. In a Platformer, enemies and bosses can say it too.",
  },
  {
    id: "close_thing",
    things: { kinds: ["object"], what: "doors close" },
    kind: "step",
    patterns: ["close {id}", "shut {id}"],
    example: "close the {North door}",
    characters: [...PLACES, "block", "object"],
    games: ADVENTURE,
    help: "Close the castle door with this ID again.",
  },
  {
    id: "lock_thing",
    things: { kinds: ["object"], what: "doors, gates and chests lock" },
    hiddenFrom: [ADVENTURE_ENEMIES],
    kind: "step",
    patterns: ["lock {id}"],
    example: "lock the {North door}",
    characters: [...PLACES, "block", "object", "enemy"],
    help: "Lock the door, gate or chest with this ID. A Platformer door locks even with no key: then only a script unlocks it. Other things need a lock in Object settings. In a Platformer, enemies and bosses can say it too.",
  },
  {
    id: "unlock_thing",
    things: { kinds: ["object"], what: "doors, gates and chests unlock" },
    hiddenFrom: [ADVENTURE_ENEMIES],
    kind: "step",
    patterns: ["unlock {id}"],
    example: "unlock the {North door}",
    characters: [...PLACES, "block", "object", "enemy"],
    help: "Take the lock off the door, gate or chest with this ID, as its key would. In a Platformer, enemies and bosses can say it too.",
  },
  {
    id: "switch_on_thing",
    things: { kinds: ["object"], what: "switches switch on" },
    kind: "step",
    patterns: ["switch on {id}", "switch {id} on"],
    example: "switch on the {Switch 1}",
    characters: [...PLACES, "block", "object"],
    help: "Switch on the switch with this ID, so its blocks come back. Nothing happens if it is on already. It must be in the hero's level.",
  },
  {
    id: "switch_off_thing",
    things: { kinds: ["object"], what: "switches switch off" },
    kind: "step",
    patterns: ["switch off {id}", "switch {id} off"],
    example: "switch off the {Switch 1}",
    characters: [...PLACES, "block", "object"],
    help: "Switch off the switch with this ID, so its blocks are hidden. Nothing happens if it is off already. It must be in the hero's level.",
  },
  {
    id: "hide_thing",
    things: {
      kinds: ["character", "object", "block", "blocks", "thing"],
      what: "things on the map can be hidden",
    },
    kind: "step",
    patterns: ["hide {id}"],
    example: "hide the {Bridge}",
    characters: [...PLACES, "block", "object"],
    help: "Take the thing with this ID out of play: it can't be seen, touched or walked on until it's brought back.",
  },
  {
    id: "bring_back",
    things: {
      kinds: ["character", "object", "block", "blocks", "thing"],
      what: "things on the map can be brought back",
    },
    kind: "step",
    patterns: ["bring back {id}"],
    example: "bring back the {Bridge}",
    characters: [...PLACES, "block", "object"],
    help: "Put a hidden thing back where it was.",
  },
  {
    id: "hide_me",
    kind: "step",
    patterns: ["hide me", "hide myself"],
    example: "hide me",
    characters: BLOCK_OR_OBJECT,
    help: "Take all my blocks out of play: they can't be seen, touched or stood on until they're brought back.",
  },
  {
    id: "bring_me_back",
    kind: "step",
    patterns: ["bring me back", "bring back me"],
    example: "bring me back",
    characters: BLOCK_OR_OBJECT,
    help: "Put my hidden blocks back.",
  },
  {
    id: "send_home",
    things: { kinds: ["character"], what: "characters walk home" },
    kind: "step",
    beat: true,
    patterns: ["send home {id}"],
    example: "send home the {Baker}",
    characters: PLACES,
    games: ADVENTURE,
    help: "The villager or enemy with this ID walks back to where it started.",
  },
  {
    id: "take_item",
    kind: "step",
    patterns: [
      "{Game} take {item} from the {Hero}",
      "{Game} take a {item} from the {Hero}",
      "{Game} take an {item} from the {Hero}",
    ],
    example: '{Game} take a "Sack of apples" from {Hero}',
    characters: PLACES,
    games: ADVENTURE,
    help: "Take one of this item out of the {Hero}'s bag, if they have it.",
  },
  {
    id: "take_coins",
    kind: "step",
    patterns: [
      "{Game} take {coins} coins from the {Hero}",
      "{Game} take {coins} coin from the {Hero}",
    ],
    example: "{Game} take 5 coins from the {Hero}",
    characters: PLACES,
    help: "Take coins from the {Hero} (all they have, if they have fewer).",
  },
  {
    id: "move_hero",
    oneThing: "splat-labs/hero-one-place",
    kind: "step",
    beat: true,
    patterns: ["move the {Hero} to {id}", "send the {Hero} to {id}"],
    example: "move the {Hero} to the {Old well}",
    characters: PLACES,
    help: "The screen fades and the hero is put by the thing with this ID, in the hero's level: just below it, or on the block itself.",
  },
  {
    id: "hero_waits",
    kind: "step",
    patterns: ["I freeze", "I wait", "I stand still"],
    example: "I freeze",
    characters: HERO,
    help: "Keep me still (for a story moment) until “I unfreeze”.",
  },
  {
    id: "hero_moves",
    kind: "step",
    patterns: ["I unfreeze", "I move again"],
    example: "I unfreeze",
    characters: HERO,
    help: "Let me move again after “I freeze”.",
  },
  {
    id: "hero_cant",
    kind: "step",
    patterns: ["my {choice} = off"],
    example: "my attack = off",
    characters: HERO,
    help: "Stop me attacking or jumping (in a peaceful village, a sneaky room), until “my attack = on” or “my jump = on”.",
    choices: ["attack", "jump"],
  },
  {
    id: "hero_can",
    kind: "step",
    patterns: ["my {choice} = on"],
    example: "my attack = on",
    characters: HERO,
    help: "Let me attack or jump again.",
    choices: ["attack", "jump"],
  },
  {
    id: "hero_learn",
    kind: "step",
    patterns: ["I gain {choice}"],
    example: "I gain dash",
    characters: HERO,
    games: ADVENTURE,
    help: "Gain a skill, as finding it would: dash, smash or swim.",
    choices: ["dash", "smash", "swim"],
  },
  {
    id: "hero_forget",
    kind: "step",
    patterns: ["I lose {choice}"],
    example: "I lose dash",
    characters: HERO,
    games: ADVENTURE,
    help: "Lose a skill I gained: dash, smash or swim.",
    choices: ["dash", "smash", "swim"],
  },
  {
    id: "hero_power",
    kind: "step",
    patterns: ["I get a {choice}", "I get {choice}"],
    example: "I get a speed boost",
    characters: HERO,
    games: PLATFORMER,
    help: "A power-up: speed boost, super jump, super flight, fireball, invincible, shield or extra life. Its egg appears on my spot and hatches, as if I found it.",
    choices: SCRIPT_POWER_UP_CHOICES,
  },
  {
    // The same power-ups, from the scripts around the hero. The item's
    // name is in quotes ("give_item"); a power-up's is not.
    id: "give_power",
    kind: "step",
    patterns: [
      "{Game} give a {choice} to the {Hero}",
      "{Game} give an {choice} to the {Hero}",
      "{Game} give {choice} to the {Hero}",
    ],
    example: "{Game} give a shield to the {Hero}",
    characters: ["game", "level", "block", "object"],
    games: PLATFORMER,
    help: "The game gives the hero a power-up: speed boost, super jump, super flight, fireball, invincible, shield or extra life. Its egg appears on the hero's spot and hatches, as if they found it.",
    choices: SCRIPT_POWER_UP_CHOICES,
  },
  {
    // Coordinates have an explicit comma between column and row.
    id: "touch_spot",
    kind: "step",
    patterns: ["touch {column}, {row}"],
    example: "touch 5, 2",
    characters: ["game", "level", "hero", "block", "object"],
    games: PLATFORMER,
    help: "Touch a spot on the map, as if the hero touched it: its column, then its row. Columns count from the left and rows count up from the bottom. A coin, key or power-up egg there is collected, a mystery box opens, a switch flips, a checkpoint or the goal is reached, and an enemy there takes one hit. An empty spot does nothing.",
  },
  {
    id: "countdown_start",
    kind: "step",
    patterns: [
      "start a countdown of {seconds}",
      "start the countdown of {seconds}",
      "countdown {seconds}",
    ],
    example: "start a countdown of 60 seconds",
    characters: PLACES,
    help: "Show a clock counting down on the screen. “when the countdown ends” says what happens then.",
    limits: { seconds: { min: 1, max: 600 } },
  },
  {
    id: "countdown_stop",
    kind: "step",
    // Not "end the countdown": a line starting "end" closes a block.
    patterns: ["stop the countdown"],
    example: "stop the countdown",
    characters: PLACES,
    help: "Stop the countdown and take it off the screen, without its “when the countdown ends”.",
  },
  {
    id: "my_health_set",
    kind: "step",
    patterns: ["my health = {percent}"],
    example: "my health = 50%",
    characters: HERO,
    games: ADVENTURE,
    help: "Set my health, in percent of full.",
    limits: { percent: { min: 1, max: 100 } },
  },
  {
    id: "level_darkness",
    kind: "step",
    patterns: [
      "level darkness = {percent}",
      "my darkness = {percent}",
      "level darkness = off",
      "my darkness = off",
    ],
    example: "level darkness = 80%",
    characters: PLACES,
    games: ["adventure", "platformer"],
    help: "How dark the hero's level is, 0 (lit) to 100, as its Darkness in Map settings; “off” is 0. Add “over 2 seconds” to fade.",
    limits: { percent: { min: 0, max: 100 } },
    glides: true,
  },
  {
    id: "level_weather",
    kind: "step",
    // Its name needs no quotes: "my weather is raining" (see phrases.ts).
    patterns: ["level weather = {text}", "my weather = {text}"],
    example: "my weather = raining",
    characters: PLACES,
    games: ["adventure", "platformer"],
    help: "Change the hero's level's weather: its name as its settings show it, like snow, fog or wind and rain, or a word like raining, stormy or sunny.",
  },
  {
    id: "play_sound",
    kind: "step",
    patterns: ["play the sound {text}"],
    example: 'play the sound "Coin"',
    characters: [...PLACES, "block", "object"],
    help: "Play a sound: one of your own (its name in Media), or a built-in one, like “Coin”, “Door open” or “Fanfare”.",
  },
  {
    id: "level_music",
    kind: "step",
    patterns: ["level music = {text}", "my music = {text}"],
    example: 'level music = "Midnight Dash"',
    characters: PLACES,
    help: "Change the hero's level's music: one of your own songs, or a built-in one by its name in the Music list.",
  },
  {
    id: "game_boss_music",
    kind: "step",
    patterns: ["{Game} boss music = {text}"],
    example: '{Game} boss music = "Shadow Sneak"',
    characters: PLACES,
    help: "Change the game's Boss music for the rest of the run.",
  },
  {
    id: "game_win_music",
    kind: "step",
    patterns: ["{Game} win music = {text}"],
    example: '{Game} win music = "Zoomies"',
    characters: PLACES,
    help: "Change the game's Win music for the rest of the run.",
  },
  {
    id: "game_celebrate",
    kind: "step",
    patterns: ["{Game} celebrate"],
    example: "{Game} celebrate",
    characters: EVERYONE,
    games: PLATFORMER,
    help: "Fireworks go up, the ones a beaten level sets off. The level goes on, and the script does not wait for them.",
  },
  {
    // A line that starts with an ID is a telling, so the reader sends this
    // one to the steps first (read/statements.ts).
    id: "beat_thing",
    things: { kinds: ["character"], what: "enemies can be beaten" },
    kind: "step",
    patterns: ["{id} are beaten", "{id} is beaten"],
    example: "all {Enemies} are beaten",
    characters: PLACES,
    games: PLATFORMER,
    help: "Beat every enemy in the level at once, bosses too: all {Enemies} are beaten. With a family, only its enemies: all {Ghosts} are beaten. With one ID, only that enemy: the {Slimy} is beaten. Each goes as if the hero beat it.",
  },
  {
    id: "game_won",
    kind: "step",
    patterns: ["{Game} is won", "{Game} is won with {text}"],
    example: "{Game} is won",
    characters: EVERYONE,
    help: 'The game is won, there and then, whatever its goal: its ending plays. Add words to show: {Game} is won with "You saved the village!"',
  },
  {
    id: "game_lost",
    kind: "step",
    patterns: ["{Game} is lost", "{Game} is lost with {text}"],
    example: "{Game} is lost",
    characters: EVERYONE,
    help: "Game over, there and then. Try again keeps the @variables.",
  },
  {
    id: "level_won",
    kind: "step",
    patterns: ["level = won", "level = beaten", "finish the level"],
    example: "level = won",
    characters: EVERYONE,
    games: PLATFORMER,
    help: "The level is beaten, as if the hero reached the goal: on to the next level.",
  },
  {
    id: "level_lost",
    kind: "step",
    patterns: ["level = lost"],
    example: "level = lost",
    characters: EVERYONE,
    games: PLATFORMER,
    help: "The hero loses a life and goes back to the last checkpoint, as falling into a pit does.",
  },
  {
    id: "my_lives_set",
    kind: "step",
    patterns: ["my lives = {count}", "my lives are {count}"],
    example: "my lives = 5",
    characters: HERO,
    games: PLATFORMER,
    help: "Set how many lives I have.",
    limits: { count: { min: 1, max: 99 } },
  },
  {
    id: "game_starting_lives",
    kind: "look",
    patterns: ["{Game} starting lives = {count}"],
    example: "{Game} starting lives = 6",
    characters: ["game"],
    games: PLATFORMER,
    help: "How many lives the hero starts the game with. It goes at the top of the game script, before any “when” line.",
    limits: { count: { min: 1, max: 99 } },
  },
  {
    id: "level_gravity",
    kind: "step",
    patterns: ["level gravity = {percent}", "my gravity = {percent}"],
    example: "level gravity = 60%",
    characters: PLACES,
    games: PLATFORMER,
    help: "The hero's level's gravity, 50% to 200%, as Gravity in Map settings: lower jumps higher and falls slower. Add “over 2 seconds” to change it slowly.",
    limits: { percent: { min: 50, max: 200 } },
    glides: true,
  },
  {
    id: "level_traction",
    kind: "step",
    patterns: ["level traction = {percent}", "my traction = {percent}"],
    example: "level traction = 20%",
    characters: PLACES,
    games: PLATFORMER,
    help: "How well the hero grips the ground, 5% (slippery as ice) to 200%, as Traction in Map settings.",
    limits: { percent: { min: 5, max: 200 } },
    glides: true,
  },
  {
    id: "level_autoscroll",
    kind: "step",
    patterns: ["level autoscroll = {choice}", "my autoscroll = {choice}"],
    choices: ["on", "off"],
    example: "level autoscroll = on",
    characters: PLACES,
    games: PLATFORMER,
    help: "Start or stop the camera moving on by itself, as Autoscroll in Map settings.",
  },
  {
    id: "level_autoscroll_speed",
    kind: "step",
    patterns: [
      "level autoscroll speed = {blocks}",
      "level autoscroll speed = {blocks} a second",
      "my autoscroll speed = {blocks}",
    ],
    example: "level autoscroll speed = 3 blocks a second",
    characters: PLACES,
    games: PLATFORMER,
    help: "How fast an autoscrolling camera moves, in blocks a second (half a block to 6).",
    limits: { blocks: { min: 0.5, max: 6 } },
  },
  {
    id: "setting_goes_up",
    kind: "step",
    patterns: ["my {choice} goes up"],
    example: "my speed goes up",
    characters: BOTH,
    help: "Move one of my settings up a step: speed (slow, normal, fast, extra fast), and for enemies shot speed, shot size, grip (slippery, normal, sticky) or weight (normal, heavy). At the top step it stays there.",
    choices: SCRIPT_STEP_SETTING_WORDS,
  },
  {
    id: "setting_goes_down",
    kind: "step",
    patterns: ["my {choice} goes down"],
    example: "my speed goes down",
    characters: BOTH,
    help: "Move one of my settings down a step, the other way from “my … goes up”. At the bottom step it stays there.",
    choices: SCRIPT_STEP_SETTING_WORDS,
  },
  {
    id: "give_gift",
    kind: "step",
    patterns: ["give my gift to the {Hero}", "give my gift"],
    example: "give my gift to the {Hero}",
    characters: VILLAGER,
    help: "Hand the hero what “Gives the hero” is set to in Object settings.",
  },

  // Look words
  {
    id: "my_opacity",
    kind: "look",
    patterns: ["my opacity = {percent}"],
    example: "my opacity = 50",
    characters: [...BOTH, "hero", "block", "object"],
    help: "How solid I look: 100 is solid, 0 is invisible (I can still be touched). Add “slowly” or “over 2 seconds” to fade.",
    limits: { percent: { min: 0, max: 100 } },
    glides: true,
  },
  // Every block and object.
  {
    id: "solid",
    kind: "look",
    patterns: ["I am solid"],
    example: "I am solid",
    characters: ["block", "object"],
    help: "The hero can stand on me and rides along when I move. A block that was pass through blocks everyone again.",
  },
  {
    id: "not_solid",
    kind: "look",
    patterns: ["I am not solid"],
    example: "I am not solid",
    characters: ["block", "object"],
    help: "Everyone goes through me as if I'm not there, though I can still be seen and still do what I do.",
  },
  {
    id: "my_pass_through",
    kind: "look",
    patterns: [
      "my pass through = {choice}",
      "my pass thru = {choice}",
      "my passthru = {choice}",
      "my passthrough = {choice}",
    ],
    example: "my pass through = on",
    characters: BLOCK,
    help: "On: everyone goes through me as if I'm not there, though I can still be seen. Off: I'm solid again.",
    choices: ["on", "off"],
  },
  {
    // What a block remembers when the hero leaves and comes back.
    id: "my_memory",
    kind: "look",
    patterns: ["my memory = {choice}"],
    example: "my memory = on",
    characters: ["block", "object"],
    games: PLATFORMER,
    help: "On: I stay how I am when the hero loses a life, so a broken brick stays broken. Off: I go back to how I was built. Game over starts everything again.",
    choices: ["on", "off"],
  },
  {
    id: "flash",
    forIsSeconds: { min: 0.1, max: 30 },
    kind: "step",
    patterns: ["flash"],
    example: "flash for 1 second",
    characters: BLOCK_OR_OBJECT,
    help: "Blink on and off this long (half a second if it doesn't say), then carry on.",
  },
  {
    id: "my_hue",
    kind: "look",
    patterns: ["my hue = {degrees}"],
    example: "my hue = 25",
    characters: [...BOTH, "hero", "block", "object"],
    help: "Turn my colors round the rainbow, from -180 to 180; 0 is my own colors. Add “slowly” or “over 2 seconds” to shift.",
    glides: true,
  },
  // Spin, angle and size: they change
  // how I'm drawn, and size changes where I can hit and be hit too.
  {
    id: "my_angle",
    kind: "look",
    patterns: ["my angle = {degrees}"],
    example: "my angle = 45",
    characters: [...BOTH, "hero", "block", "object"],
    help: "Tilt me clockwise, from -180 to 180; 0 is upright, and -90 tips me the other way. Only my picture turns. Add “slowly” or “over 2 seconds” to turn.",
    glides: true,
  },
  {
    id: "spin_start",
    kind: "look",
    patterns: SPIN_START_PATTERNS,
    example: "I am spinning",
    characters: [...BOTH, "hero", "object"],
    help: "Spin round where I am, clockwise, 1 turn a second, until “I am not spinning”. Only my picture turns, so I can spin anywhere, even in the air. “left” spins the other way. Say how fast with “2 turns a second”, “slowly” or “quickly”.",
    choices: ["right", "left"],
    glides: true,
  },
  {
    id: "spin_stop",
    kind: "look",
    patterns: ["I am not spinning", "I stop spinning"],
    example: "I am not spinning",
    characters: [...BOTH, "hero", "object"],
    help: "Stop spinning, and stay at the angle I'm at. “I stop spinning slowly” or “over 1 second” slows me down until I'm upright.",
    glides: true,
  },
  {
    id: "my_size",
    kind: "look",
    patterns: ["my size = {percent}", "my size = normal"],
    example: "my size = 150%",
    characters: [...BOTH, "hero", "block", "object"],
    help: "How big I am, from 10% to 400%, growing from my feet; “normal” is my own size, 100%. Add “slowly” or “over 2 seconds” to grow.",
    limits: { percent: SCRIPT_SIZE_LIMITS },
    glides: true,
  },
  {
    id: "my_size_grows",
    kind: "look",
    patterns: ["my size goes up by {percent}"],
    example: "my size goes up by 20%",
    characters: [...BOTH, "hero", "block", "object"],
    help: "Grow by this much of my own size: from 100%, “goes up by 20%” makes 120%, up to 400%. Add “slowly” to grow gradually.",
    limits: { percent: { min: 1, max: SCRIPT_SIZE_LIMITS.max } },
    glides: true,
  },
  {
    id: "my_size_shrinks",
    kind: "look",
    patterns: ["my size goes down by {percent}"],
    example: "my size goes down by 25%",
    characters: [...BOTH, "hero", "block", "object"],
    help: "Shrink by this much of my own size: from 100%, “goes down by 25%” makes 75%, down to 10%. Add “slowly” to shrink gradually.",
    limits: { percent: { min: 1, max: SCRIPT_SIZE_LIMITS.max } },
    glides: true,
  },
  {
    id: "my_look",
    choiceFromValue: true,
    kind: "look",
    patterns: ["my look = {choice}"],
    example: "my look = dark",
    characters: [...BOTH, "hero"],
    help: "Look light or dark, or normal: as set in Colors.",
    choices: ["light", "dark", "normal"],
  },
  {
    id: "my_effect",
    choiceFromValue: true,
    kind: "look",
    patterns: ["my effect = {choice}"],
    example: "my effect = frost",
    characters: [...BOTH, "hero", "object"],
    help: `Put an effect round me: ${SCRIPT_CHARACTER_EFFECT_WORDS.join(", ")}, or none.`,
    choices: [...SCRIPT_CHARACTER_EFFECT_WORDS, "none"],
  },
  {
    // A level's effect. A character's "my effect is frost" is its own
    // word: the one the script's owner can use wins.
    // It comes after "my_effect", so a character's "my effect is none"
    // keeps its colors (scriptPhraseTrace takes the first that fits).
    id: "level_effect",
    kind: "step",
    patterns: ["level effect = {choice}", "my effect = {choice}"],
    example: "level effect = rainbow",
    characters: PLACES,
    games: ["adventure", "platformer"],
    help: "Change the hero's level's effect, the look over the whole level, as its Effect in Map settings: a style like sunny cartoon, arcade, crystal night, alien deep, pocket green or sunset, a big effect like black and white, sepia, super color, rainbow or night vision, or none.",
    choices: SCRIPT_LEVEL_EFFECT_WORDS,
  },
  {
    id: "my_direction",
    choiceFromValue: true,
    kind: "look",
    patterns: ["my direction = {choice}"],
    example: "my direction = left",
    characters: BOTH,
    help: "Turn to face left, right, up or down.",
    choices: ["left", "right", "up", "down"],
  },
  {
    id: "my_pose",
    hiddenFrom: [{ withoutNames: ["poses"] }],
    kind: "look",
    patterns: ["my pose = {pose}"],
    example: "my pose = windup",
    characters: [...ENEMY, "block"],
    help: 'Show one of my art\'s poses, until another one. A pose you named in the Addon Lab goes in quotes: my pose is "Anger". “normal” goes back to walking and standing.',
  },

  // Object settings
  {
    id: "my_weapon",
    choiceFromValue: true,
    kind: "look",
    patterns: ["my weapon = {choice}"],
    example: "my weapon = lightning",
    characters: ENEMY,
    help: `Carry a weapon, as in Object settings: ${SCRIPT_WEAPON_CHOICES.map((choice) => choice.word).join(", ")}, or none. A weapon of your own from the Addon Lab goes by its name in quotes: my weapon is "Ninja star".`,
    choices: [...SCRIPT_WEAPON_CHOICES.map((choice) => choice.word), "none"],
    choiceGames: Object.fromEntries(
      SCRIPT_WEAPON_CHOICES.map((choice) => [choice.word, choice.games]),
    ),
  },
  {
    // A weapon addon by name. The word
    // list shows "my weapon is" once, through my_weapon's help, so this
    // one is read but not listed.
    id: "my_custom_weapon",
    kind: "look",
    patterns: ["my weapon = {text}"],
    example: 'my weapon = "Ninja star"',
    characters: ENEMY,
    help: "Carry a weapon of your own from the Addon Lab, by its name in quotes.",
    unlisted: true,
  },
  {
    id: "my_shot_speed",
    kind: "look",
    patterns: ["my shot speed = {choice}"],
    example: "my shot speed = slow",
    characters: ENEMY,
    help: "How fast my shots fly: slow, normal or fast. For a weapon that shoots or throws.",
    choices: ["slow", "normal", "fast"],
  },
  {
    id: "my_shot_size",
    kind: "look",
    patterns: ["my shot size = {choice}"],
    example: "my shot size = big",
    characters: ENEMY,
    help: "How big my shots are: small, normal or big. For a weapon that shoots or throws.",
    choices: ["small", "normal", "big"],
  },
  {
    id: "shot_spins",
    kind: "look",
    patterns: ["my shot spin = on"],
    example: "my shot spin = on",
    characters: ENEMY,
    help: "My shots turn round and round as they fly.",
  },
  {
    id: "shot_no_spin",
    kind: "look",
    patterns: ["my shot spin = off"],
    example: "my shot spin = off",
    characters: ENEMY,
    help: "My shots fly without turning.",
  },
  {
    id: "attack_every",
    kind: "look",
    patterns: ["my attack time = {seconds}"],
    example: "my attack time = 2 seconds",
    characters: ENEMY,
    help: "How often I use my weapon, as Attacks every in Object settings. “1 to 3 seconds” picks a time between them.",
    limits: { seconds: { min: 0.25, max: 10 } },
    secondsRange: true,
  },
  {
    id: "my_defeat_effect",
    kind: "look",
    patterns: ["my defeat effect = {choice}"],
    example: "my defeat effect = splat",
    characters: ENEMY,
    help: `How I go when I'm beaten, as Defeat effect in Object settings: ${SCRIPT_DEFEAT_EFFECT_WORDS.join(", ")}.`,
    choices: SCRIPT_DEFEAT_EFFECT_WORDS,
  },
  {
    id: "my_speed",
    choiceFromValue: true,
    kind: "look",
    patterns: ["my speed = {choice}"],
    example: "my speed = fast",
    characters: BOTH,
    help: "How fast I move, as an enemy's Speed in Object settings: slow, normal, fast or extra fast. “my speed goes up” and “my speed goes down” move it a step.",
    choices: SCRIPT_SPEED_WORDS,
  },
  {
    id: "my_block_speed",
    kind: "look",
    patterns: ["my speed = {blocks} a second", "my speed = {blocks}"],
    example: "my speed = 4 blocks a second",
    characters: [...BLOCK, "object"],
    objectKinds: [
      "moving_platform",
      "hydraulic_press",
      "vertical_saw",
      "conveyor_belt",
      "flying_object",
      "painted_object",
      ...ADVENTURE_OBJECT_KINDS,
    ],
    help: "How fast my blocks move when a “move” doesn't say how long to take. 2 blocks a second to start with.",
    limits: { blocks: { min: 0.25, max: 20 } },
  },
  {
    id: "my_grip",
    kind: "look",
    patterns: ["my grip = {choice}"],
    example: "my grip = slippery",
    characters: ENEMY,
    games: PLATFORMER,
    help: "How well I keep my footing on a tipped seesaw platform, as Grip in Object settings: sticky (I never slide), normal or slippery (I slide twice as fast).",
    choices: ["sticky", "normal", "slippery"],
  },
  {
    id: "my_weight",
    kind: "look",
    patterns: ["my weight = {choice}"],
    example: "my weight = heavy",
    characters: ENEMY,
    games: PLATFORMER,
    help: "How hard I land, as Weight in Object settings: normal, or heavy to tip a seesaw platform where I stand and land.",
    choices: ["normal", "heavy"],
  },
  {
    id: "my_walk_left",
    kind: "look",
    patterns: ["my walk left = {blocks}"],
    example: "my walk left = 4 blocks",
    characters: ENEMY,
    games: PLATFORMER,
    help: "How far left of my start I walk, as Walk left in Object settings.",
    limits: { blocks: { min: 0, max: 40 } },
  },
  {
    id: "my_walk_right",
    kind: "look",
    patterns: ["my walk right = {blocks}"],
    example: "my walk right = 4 blocks",
    characters: ENEMY,
    games: PLATFORMER,
    help: "How far right of my start I walk, as Walk right in Object settings.",
    limits: { blocks: { min: 0, max: 40 } },
  },
  {
    id: "my_notice_left",
    kind: "look",
    patterns: ["my notice left = {blocks}"],
    example: "my notice left = 8 blocks",
    characters: ENEMY,
    games: PLATFORMER,
    help: "How near on my left the hero must come before I notice them, as Notice left in Object settings.",
    limits: { blocks: { min: 0, max: 40 } },
  },
  {
    id: "my_notice_right",
    kind: "look",
    patterns: ["my notice right = {blocks}"],
    example: "my notice right = 8 blocks",
    characters: ENEMY,
    games: PLATFORMER,
    help: "How near on my right the hero must come before I notice them, as Notice right in Object settings.",
    limits: { blocks: { min: 0, max: 40 } },
  },
  {
    id: "my_walk_distance",
    kind: "look",
    patterns: ["my walk distance = {blocks}"],
    example: "my walk distance = 4 blocks",
    characters: ENEMY,
    games: ADVENTURE,
    help: "How far from my start I walk, each way, as Walk distance in Object settings.",
    limits: { blocks: { min: 0, max: 40 } },
  },
  {
    id: "my_notice_distance",
    kind: "look",
    patterns: ["my notice distance = {blocks}"],
    example: "my notice distance = 8 blocks",
    characters: ENEMY,
    games: ADVENTURE,
    help: "How near the {Hero} must come before I notice them, as Notice distance in Object settings.",
    limits: { blocks: { min: 0, max: 40 } },
  },
  {
    id: "walk_down_stairs",
    kind: "look",
    patterns: ["my walk down stairs = on"],
    example: "my walk down stairs = on",
    characters: ENEMY,
    games: PLATFORMER,
    help: "Go down with the floor when it drops, as Walk down stairs in Object settings.",
  },
  {
    id: "no_walk_down_stairs",
    kind: "look",
    patterns: ["my walk down stairs = off"],
    example: "my walk down stairs = off",
    characters: ENEMY,
    games: PLATFORMER,
    help: "Turn around where the floor drops: Walk down stairs off.",
  },
  {
    id: "harmless",
    kind: "look",
    beat: true,
    patterns: ["I am harmless"],
    example: "I am harmless",
    characters: [...ENEMY, "object"],
    objectKinds: ["flying_object", "chandelier", "painted_object", "animal"],
    help: "I can't hurt the hero: touching me does nothing, and I stop using my weapon. Shots already in the air still hurt. The hero can still beat me.",
  },
  {
    id: "harmful",
    kind: "look",
    beat: true,
    patterns: ["I am harmful", "I am not harmless"],
    example: "I am harmful",
    characters: [...ENEMY, "object"],
    objectKinds: ["flying_object", "chandelier", "painted_object", "animal"],
    help: "I can hurt the hero again, by touch and with my weapon: “I am harmless” off.",
  },
  {
    id: "invulnerable",
    kind: "look",
    patterns: ["I am invulnerable"],
    example: "I am invulnerable",
    characters: ENEMY,
    help: "The hero's attacks and stomps cannot hurt me. This does not change whether touching me hurts the hero.",
  },
  {
    id: "vulnerable",
    kind: "look",
    patterns: ["I am vulnerable", "I am not invulnerable"],
    example: "I am vulnerable",
    characters: ENEMY,
    help: "The hero's attacks and stomps can hurt me again. This does not change whether touching me hurts the hero.",
  },
  {
    id: "my_body_motion",
    kind: "look",
    patterns: ["my body motion = {choice}"],
    example: "my body motion = bobbing",
    characters: ENEMY,
    games: PLATFORMER,
    help: "Bob, peck or splutter as I go, as Body motion in Object settings. How far and how fast stay as set there.",
    choices: SCRIPT_BODY_MOTION_WORDS,
  },
  {
    id: "my_swivel_angle",
    hiddenFrom: [{ withoutTags: ["swivel"] }],
    kind: "look",
    patterns: ["my swivel angle = {degrees}"],
    example: "my swivel angle = 180 degrees over 1 second",
    characters: ENEMY,
    games: PLATFORMER,
    glides: true,
    help: "Turn my physical swivel to this angle. A timed turn starts now and continues while the script runs its next step.",
  },
  {
    id: "my_string_length",
    hiddenFrom: [{ withoutTags: ["string"] }],
    kind: "look",
    patterns: ["my length = {blocks}"],
    example: "my length = 2 blocks over 1 second",
    characters: ENEMY,
    games: PLATFORMER,
    glides: true,
    limits: { blocks: { min: 0.05, max: 40 } },
    help: "Set how many blocks long my physical string is. A timed change reels it while the script continues.",
  },
  {
    id: "my_string_thickness",
    hiddenFrom: [{ withoutTags: ["string"] }],
    kind: "look",
    patterns: ["my thickness = {blocks}"],
    example: "my thickness = 0.06 blocks",
    characters: ENEMY,
    games: PLATFORMER,
    glides: true,
    limits: { blocks: { min: 0.01, max: 2 } },
    help: "Set the drawn width of my string in blocks. This does not change its collision shape.",
  },
  {
    id: "my_string_color",
    hiddenFrom: [{ withoutTags: ["string"] }],
    kind: "look",
    patterns: ["my color = {text}"],
    example: 'my color = "#292827"',
    characters: ENEMY,
    games: PLATFORMER,
    help: 'Set a physical string\'s color with six hexadecimal digits, such as "#292827".',
  },

  // Remembering
  {
    ...SCRIPT_CORE_WORDS.set_variable,
    example: "@count = 0",
    characters: EVERYONE,
    help: "Remember a number, words in quotes, yes or no in a @variable. Every character in the game shares it, until a new game starts. “@count = nothing” clears it. Put it in “say” to show it, like say “You have @count”. For a list, put the values in square brackets, with commas between them: @months = [“Jan”, “Feb”, “Mar”]. “@picked = a list of words” starts an empty one. For a record, put each name and its value in two curly brackets: @baker = {{ name: “Alice”, age: 23 }}.",
  },
  {
    ...SCRIPT_CORE_WORDS.add_to_list,
    example: 'add "May" to @months',
    characters: EVERYONE,
    help: "Put a value on the end of a list. A @variable holding nothing becomes a list. A list holds up to 1000 values.",
  },
  {
    ...SCRIPT_CORE_WORDS.remove_from_list,
    example: 'remove "Jan" from @months',
    characters: EVERYONE,
    help: "Take a value out of a list: the first one that matches. If it isn't there, nothing changes.",
  },
  {
    ...SCRIPT_CORE_WORDS.set_item,
    example: 'set item 2 of @months to "Feb"',
    characters: EVERYONE,
    // The place is checked when the line runs: past the end changes nothing.
    help: "Change the value at a place in a list: item 1 is the first. Past the end of the list, nothing changes.",
  },
  {
    ...SCRIPT_CORE_WORDS.remove_item,
    example: "remove @people.Baker",
    characters: EVERYONE,
    help: "Take a name and its value out of a record, like remove @people.Baker, or what's at one place out of a list, like remove @months.2. If it isn't there, nothing changes.",
  },
  {
    ...SCRIPT_CORE_WORDS.set_whether,
    example: "@seen = whether I see the {Hero}",
    characters: EVERYONE,
    help: "Remember the answer to any check an “if” can make: yes or no. Then “if @seen” asks it again later.",
  },
  // A spy is for the rules for testing, which are in no word list either.
  { ...SCRIPT_CORE_WORDS.set_spy, characters: EVERYONE, unlisted: true },
  {
    // A character's own @variable.
    id: "my_variable",
    sets: true,
    own: true,
    kind: "look",
    patterns: ["my {variable} = {value}"],
    example: "my @range = 5",
    characters: ["enemy", "villager", "level", "hero", "block", "object"],
    help: "Give me a @variable of my own, at the top of my script. Each copy of me has its own, set each time I start. In my script, @range means mine; write “shared @range” for the game's. Other scripts can use it too, as {my ID} @range.",
  },
  {
    // A @variable of its own no other script can use. "my" after a line's
    // first word
    // is dropped from its tokens (see scopedVariables), so the pattern has
    // none.
    id: "secret_my_variable",
    sets: true,
    own: true,
    secret: true,
    kind: "look",
    patterns: ["secret {variable} = {value}"],
    example: 'secret my @mood = "grumpy"',
    characters: ["enemy", "villager", "level", "hero", "block", "object"],
    help: "Give me a @variable of my own that only my script can use. Other scripts can't read or change it.",
  },
  {
    id: "variable_starts_at",
    sets: true,
    variableType: "value",
    declares: true,
    kind: "look",
    patterns: ["{variable} = {value}"],
    example: "@coins_needed = 10",
    characters: ["game"],
    help: "What a shared @variable holds when a new game starts. It goes at the top of the game script, before any “when” line.",
  },
  {
    ...SCRIPT_CORE_WORDS.set_random,
    example: "@roll = a random number from 1 to 100",
    characters: EVERYONE,
    help: "Pick a whole number at random, from the first number to the last, both included, and remember it in a @variable. Either end can be a @variable. Every player in an online game gets the same number.",
  },
  {
    // "the remaining {Heroes}" as a value.
    id: "set_count_left",
    sets: true,
    variableType: "number",
    kind: "remember",
    patterns: ["{variable} = the remaining {id}"],
    example: "@left = the remaining {Heroes}",
    characters: PLACES,
    help: "Remember how many of a family are still standing in the hero's level, like {Ghosts}. For {Heroes}, how many heroes are still in play, wherever they are.",
  },
  {
    id: "set_count",
    sets: true,
    variableType: "number",
    kind: "remember",
    patterns: ["{variable} = the number of {id}"],
    example: "@team = the number of {Heroes}",
    characters: PLACES,
    help: "Remember how many heroes are in the game, beaten or not. Only for {Heroes}: for a family, write “the remaining {Ghosts}”.",
  },
  {
    ...SCRIPT_CORE_WORDS.goes_up_by,
    example: "@count = @count + (1)",
    characters: EVERYONE,
    help: "Add to the number in a @variable. The same as “@count = @count + 1”.",
  },
  {
    ...SCRIPT_CORE_WORDS.goes_down_by,
    example: "@count = @count - (1)",
    characters: EVERYONE,
    help: "Take away from the number in a @variable. The same as “@count = @count - 1”.",
  },
  {
    ...SCRIPT_CORE_WORDS.give_back,
    example: "give back @a + @b",
    characters: EVERYONE,
    help: "Inside a function: end it here, and hand a value back to the line that used it, like “@total = sum with 2, 3”.",
  },
  {
    id: "ask_answer",
    sets: true,
    variableType: "answer",
    kind: "remember",
    patterns: ["{variable} = the answer to {text} with {answers}"],
    example:
      '@answer = the answer to "Would you like some apples?" with yes, no',
    characters: ["villager", "game", "level", "hero"],
    help: "Ask the hero a question, and remember the answer they pick. List 2 to 6 answers, with commas: yes, no, or words in quotes. Or give one list on its own, like “with @fruits”, and its values are the answers. The script waits for the answer. A villager asks only in “when the {Hero} talks to me”.",
  },
  {
    // An answer the player types. Its values, how many letters and then the
    // answer it starts with, come after "with" by place or by their names,
    // as a function's would.
    id: "ask_typed",
    sets: true,
    variableType: "mixed",
    valueLetters: {
      usual: SCRIPT_TYPED_ANSWER_LETTERS,
      message: "splat-labs/typed-answer-long",
    },
    kind: "remember",
    patterns: [
      "{variable} = the typed answer to {text}",
      "{variable} = the typed answer to {text} with {count}",
      "{variable} = the typed answer to {text} with {count}, {value}",
      "{variable} = the typed answer to {text} with @letters = {count}",
      "{variable} = the typed answer to {text} with @default = {value}",
      "{variable} = the typed answer to {text} with @letters = {count}, @default = {value}",
      "{variable} = the typed answer to {text} with @default = {value}, @letters = {count}",
    ],
    example: '@name = the typed answer to "What\'s your name?"',
    characters: ["villager", "game", "level", "hero"],
    help: 'Ask the hero a question they answer by typing, and remember what they type. Up to 20 letters, or say how many: “with @letters = 30” (at most 40). “@default = "Hero"” starts the box with an answer, which is also the answer if they close it. In order: “with 30, "Hero"”. The script waits for the answer. A villager asks only in “when the {Hero} talks to me”.',
    limits: { count: { min: 1, max: SCRIPT_TYPED_ANSWER_MAX_LETTERS } },
  },
  {
    id: "give_item",
    kind: "step",
    patterns: [
      "{Game} give {item} to the {Hero}",
      "{Game} give a {item} to the {Hero}",
      "{Game} give an {item} to the {Hero}",
    ],
    example: '{Game} give a "Sack of apples" to {Hero}',
    characters: ["villager", "game", "level"],
    // Items are the Adventure's. A Platformer's "{Game} give a shield to
    // the {Hero}" is "give_power".
    games: ADVENTURE,
    help: "The game makes an item and puts it in the {Hero}'s bag: its name in quotes, as the bag shows it. Only the game can make things: a villager gives from their own bag with “give”.",
  },
  {
    // A kid's Trophy addon: only the
    // player can earn one, so there's no "to the {Hero}". A game has one
    // trophy, so every line that gives one names the same.
    id: "give_trophy",
    kind: "step",
    patterns: ["{Game} give trophy {text}"],
    example: '{Game} give trophy "Gold Star"',
    characters: EVERYONE,
    help: "The player wins your trophy, there and then, and keeps it on their trophy shelf: one of your Trophy addons, its name in quotes. A game has one trophy, so every line that gives one names the same, and the game's and levels' settings can't give another.",
  },
  {
    // A villager's own: from their bag, never from nothing.
    id: "give_from_bag",
    kind: "step",
    patterns: [
      "give {item} to the {Hero}",
      "give a {item} to the {Hero}",
      "give an {item} to the {Hero}",
    ],
    example: 'give a "Sack of apples" to {Hero}',
    characters: VILLAGER,
    games: ADVENTURE,
    help: "Give the {Hero} an item from my own bag, if it's in there. To make a new one from nothing, the game does it: {Game} give.",
  },
  {
    id: "give_coins",
    kind: "step",
    patterns: [
      "{Game} give {coins} coins to the {Hero}",
      "{Game} give {coins} coin to the {Hero}",
    ],
    example: "{Game} give 5 coins to the {Hero}",
    characters: ["villager", "game", "level", "block", "object"],
    help: "The game gives the hero coins, made from nothing.",
  },
  {
    // Read by the parser (readOfferLine).
    id: "offer",
    kind: "step",
    patterns: [],
    example: 'offer "Health egg" to {Hero} for 3 "Sack of apples"',
    characters: ["villager", "game", "level"],
    games: ADVENTURE,
    help: "Offer the hero a deal: what they get, then “for” and what they give. Each side is an item in quotes, with how many in front, or coins. The hero sees both sides and picks Deal or No thanks. A villager gives from their bag, and what the hero gives goes into it. The script waits for the answer.",
  },
  {
    // Read by the parser (readOfferLine).
    id: "offer_answer",
    variableType: "yes_no",
    kind: "remember",
    patterns: [],
    example: '@deal = offer "Health egg" to {Hero} for 3 "Sack of apples"',
    characters: ["villager", "game", "level"],
    games: ADVENTURE,
    help: "Offer the hero a deal, and remember yes if they took it, or no if they said no or couldn't.",
  },
  {
    // Read by the parser (readBagCount).
    id: "set_bag_count",
    variableType: "number",
    kind: "remember",
    patterns: [],
    example: '@apples = the number of "Sack of apples" in the {Hero}\'s bag',
    characters: ["villager", "game", "level"],
    help: "Remember how many of something there is: an item in the {Hero}'s bag or in my bag (a shop keeper's shelves), or the {Hero}'s coins, shards or goal keys.",
  },
  {
    id: "close_shop",
    kind: "step",
    patterns: ["close my shop"],
    example: "close my shop",
    characters: VILLAGER,
    games: ADVENTURE,
    help: "My stall stays shut until “open my shop”. Put it first in “when the {Hero} talks to me” to talk or make deals instead.",
  },
  {
    id: "open_shop",
    kind: "step",
    patterns: ["open my shop"],
    example: "open my shop",
    characters: VILLAGER,
    games: ADVENTURE,
    help: "My talk box has its Shop button again.",
  },
  {
    id: "accept_offer",
    kind: "step",
    patterns: ["accept the offer"],
    example: "accept the offer",
    characters: VILLAGER,
    games: ADVENTURE,
    help: "Take what the hero offered, and give them the item “Gives the hero” is set to, if I still have it.",
  },
  {
    id: "accept_offer_for",
    kind: "step",
    patterns: ["accept the offer for {item}"],
    example: 'accept the offer for "Health egg"',
    characters: VILLAGER,
    games: ADVENTURE,
    help: "Take what the hero offered, and give them this item from my bag.",
  },
  {
    id: "turn_down_offer",
    kind: "step",
    patterns: ["turn down the offer", "refuse the offer"],
    example: "turn down the offer",
    characters: VILLAGER,
    games: ADVENTURE,
    help: "Say no to what the hero offered: they keep everything.",
  },
  {
    id: "put_in_bag",
    kind: "step",
    patterns: [
      "put {item} in {id}'s bag",
      "put {item} in {id}'s bag for {coins} coins",
      "put {item} in {id}'s bag for {coins} coin",
    ],
    example: `put "Health egg" in the {Baker}'s bag`,
    characters: PLACES,
    games: ADVENTURE,
    help: "Put an item in the bag of the villager with this ID, if it has room. A shop keeper's bag is his shelves: add “for 10 coins” to set its price.",
  },
  {
    id: "take_from_bag",
    kind: "step",
    patterns: ["take {item} from {id}'s bag"],
    example: `take "Health egg" from the {Baker}'s bag`,
    characters: PLACES,
    games: ADVENTURE,
    help: "Take one of this item out of the bag of the villager with this ID, if they have it.",
  },
  {
    id: "close_their_shop",
    kind: "step",
    patterns: ["close {id}'s shop"],
    example: "close the {Baker}'s shop",
    characters: PLACES,
    games: ADVENTURE,
    help: "The talk box of the shop keeper with this ID has no Shop button, until “open the {Baker}'s shop”.",
  },
  {
    id: "open_their_shop",
    kind: "step",
    patterns: ["open {id}'s shop"],
    example: "open the {Baker}'s shop",
    characters: PLACES,
    games: ADVENTURE,
    help: "The talk box of the shop keeper with this ID has its Shop button again.",
  },
];

/** Who can say a word, as Splat Script reads it: by character, kind of object and game. */
export function splatLabsWordOwners(
  word: ScriptWordOwners,
): Readonly<Record<string, readonly string[]>> {
  return {
    character: word.characters,
    ...(word.objectKinds ? { objectKind: word.objectKinds } : {}),
    ...(word.games ? { game: word.games } : {}),
  };
}

function withOwners(word: WrittenWord): ScriptWord {
  return {
    ...word,
    owners: splatLabsWordOwners(word),
    ...(word.choiceGames
      ? {
          choiceOwners: Object.fromEntries(
            Object.entries(word.choiceGames).flatMap(([choice, games]) =>
              games ? [[choice, { game: games }]] : [],
            ),
          ),
        }
      : {}),
  };
}

/** Every word the reader knows, old ways of writing things among them. */
export const SCRIPT_READ_WORDS: readonly ScriptWord[] =
  WRITTEN_WORDS.map(withOwners);

/** The words a script can use: what the word list, help and Cooper offer. */
export const SCRIPT_WORDS: readonly ScriptWord[] = SCRIPT_READ_WORDS.filter(
  (word) => !word.retired && !word.unlisted,
);

/** Whether a word works in this game (or for this character, its own). */
export function scriptWordInGame(
  word: { id?: string; games?: readonly SplatLabsGame[] },
  game: SplatLabsGame,
  owner?: { ownWords?: readonly string[] },
): boolean {
  return (
    !word.games ||
    word.games.includes(game) ||
    Boolean(word.id && owner?.ownWords?.includes(word.id))
  );
}

/** Word-list headings for each kind of word. */
export const SCRIPT_WORD_KIND_LABELS: Record<ScriptWordKind, string> = {
  event: "Events",
  mode: "Behaviors",
  step: "Actions",
  look: "Settings",
  remember: "Variables",
};
