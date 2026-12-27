/**
 * The names a Splat Labs script can say: weapons, effects, items and
 * weathers, as kids write them. The game's own catalogs are checked against
 * these lists, so a name a script reads is always one the game has.
 */

/** Effects round a character: "my effect is sparkles". */
export const SCRIPT_CHARACTER_EFFECT_WORDS = [
  "sparkles",
  "fire",
  "electric",
  "frost",
  "shadow",
  "hearts",
  "music",
  "bubbles",
  "dizzy",
  "petals",
] as const;

/** Effects over a level: "level effect is gray". */
export const SCRIPT_LEVEL_EFFECT_WORDS: readonly string[] = [
  "none",
  "sunny cartoon",
  "arcade",
  "crystal night",
  "alien deep",
  "pocket green",
  "sunset",
  "black and white",
  "sepia",
  "super color",
  "rainbow",
  "night vision",
  "custom",
  "off",
  "gray",
  "grayscale",
  "super colors",
  "rainbows",
];

/** How an enemy goes when it's beaten: "my defeat effect is splat". */
export const SCRIPT_DEFEAT_EFFECT_WORDS: readonly string[] = [
  "normal",
  "poof",
  "fireballs",
  "pop",
  "splat",
  "leaves",
  "zap",
];

/**
 * The weapons a script can name ("my weapon is lobbed shot"): each as a
 * script writes it, as the game knows it, and the games that have it.
 */
export const SCRIPT_WEAPON_NAMES = [
  {
    word: "sword",
    weapon: "sword",
    games: ["adventure"],
  },
  {
    word: "ball-and-chain",
    weapon: "ball_and_chain",
    games: ["adventure"],
  },
  {
    word: "crossbow",
    weapon: "crossbow",
    games: ["adventure", "platformer"],
  },
  {
    word: "lightning",
    weapon: "lightning",
    games: ["adventure", "platformer"],
  },
  {
    word: "fireball",
    weapon: "fireball",
    games: ["adventure", "platformer"],
  },
  {
    word: "slimeball",
    weapon: "slimeball",
    games: ["adventure", "platformer"],
  },
  {
    word: "ray gun",
    weapon: "ray_gun",
    games: ["platformer"],
  },
  {
    word: "bomb",
    weapon: "bomb",
    games: ["adventure", "platformer"],
  },
  {
    word: "charge",
    weapon: "charge",
    games: ["adventure", "platformer"],
  },
  {
    word: "run and leap",
    weapon: "run_and_leap",
    games: ["adventure", "platformer"],
  },
  {
    word: "spooky",
    weapon: "spooky",
    games: ["adventure", "platformer"],
  },
  {
    word: "lobbed shot",
    weapon: "lobbed_shot",
    games: ["platformer"],
  },
  {
    word: "beam",
    weapon: "beam",
    games: ["adventure", "platformer"],
  },
] as const;

/** An Adventure's items, by the name the bag shows: `give a "Sack of apples"`. */
export const SCRIPT_ITEM_NAMES = [
  {
    id: "invincibility_egg",
    label: "Invincibility egg",
  },
  {
    id: "health_egg",
    label: "Health egg",
  },
  {
    id: "speed_egg",
    label: "Speed egg",
  },
  {
    id: "fireball_egg",
    label: "Fireball egg",
  },
  {
    id: "lightning_egg",
    label: "Lightning egg",
  },
  {
    id: "stopwatch_egg",
    label: "Stopwatch egg",
  },
  {
    id: "dash_egg",
    label: "Dash egg",
  },
  {
    id: "smash_egg",
    label: "Smash egg",
  },
  {
    id: "swim_egg",
    label: "Swimming egg",
  },
  {
    id: "pumpkin",
    label: "Pumpkin",
  },
  {
    id: "fish",
    label: "Fish",
  },
  {
    id: "steak",
    label: "Steak",
  },
  {
    id: "sack_carrots",
    label: "Sack of carrots",
  },
  {
    id: "sack_apples",
    label: "Sack of apples",
  },
  {
    id: "sack_potatoes",
    label: "Sack of potatoes",
  },
  {
    id: "crate_grapes",
    label: "Crate of grapes",
  },
  {
    id: "crate_bananas",
    label: "Crate of bananas",
  },
  {
    id: "crate_cabbages",
    label: "Crate of cabbages",
  },
  {
    id: "crate_pumpkins",
    label: "Crate of pumpkins",
  },
  {
    id: "crate_lettuce",
    label: "Crate of lettuce",
  },
  {
    id: "crate_corn",
    label: "Crate of corn",
  },
  {
    id: "crate_tomatoes",
    label: "Crate of tomatoes",
  },
  {
    id: "bucket_fish",
    label: "Bucket of fish",
  },
  {
    id: "bread",
    label: "Bread",
  },
  {
    id: "pork_chop",
    label: "Pork chop",
  },
  {
    id: "mutton_chop",
    label: "Mutton chop",
  },
  {
    id: "roast_goat",
    label: "Roast goat",
  },
  {
    id: "roast_chicken",
    label: "Roast chicken",
  },
  {
    id: "sack_wheat",
    label: "Sack of wheat",
  },
  {
    id: "sack_flour",
    label: "Sack of flour",
  },
  {
    id: "sack_flour_b",
    label: "Sack of flour",
  },
  {
    id: "log",
    label: "Log",
  },
  {
    id: "lumber",
    label: "Lumber",
  },
  {
    id: "raw_beef",
    label: "Raw beef",
  },
  {
    id: "raw_pork",
    label: "Raw pork",
  },
  {
    id: "raw_mutton",
    label: "Raw mutton",
  },
  {
    id: "raw_goat",
    label: "Raw goat meat",
  },
  {
    id: "raw_chicken",
    label: "Raw chicken",
  },
  {
    id: "lamp",
    label: "Lamp",
  },
  {
    id: "wood_axe",
    label: "Wood axe",
  },
  {
    id: "iron_axe",
    label: "Iron axe",
  },
  {
    id: "gold_axe",
    label: "Gold axe",
  },
  {
    id: "diamond_axe",
    label: "Diamond axe",
  },
  {
    id: "wood_hoe",
    label: "Wood hoe",
  },
  {
    id: "iron_hoe",
    label: "Iron hoe",
  },
  {
    id: "gold_hoe",
    label: "Gold hoe",
  },
  {
    id: "diamond_hoe",
    label: "Diamond hoe",
  },
  {
    id: "wood_pickaxe",
    label: "Wood pickaxe",
  },
  {
    id: "iron_pickaxe",
    label: "Iron pickaxe",
  },
  {
    id: "gold_pickaxe",
    label: "Gold pickaxe",
  },
  {
    id: "diamond_pickaxe",
    label: "Diamond pickaxe",
  },
  {
    id: "wheat_seeds",
    label: "Wheat seeds",
  },
  {
    id: "carrot_seeds",
    label: "Carrot seeds",
  },
  {
    id: "potato_seeds",
    label: "Potato seeds",
  },
  {
    id: "cabbage_seeds",
    label: "Cabbage seeds",
  },
  {
    id: "pumpkin_seeds",
    label: "Pumpkin seeds",
  },
  {
    id: "coal",
    label: "Coal",
  },
  {
    id: "copper_ore",
    label: "Copper ore",
  },
  {
    id: "iron_ore",
    label: "Iron ore",
  },
  {
    id: "gold_ore",
    label: "Gold ore",
  },
  {
    id: "cow",
    label: "Cow",
  },
  {
    id: "calf",
    label: "Calf",
  },
  {
    id: "goat",
    label: "Goat",
  },
  {
    id: "kid",
    label: "Kid",
  },
  {
    id: "pig",
    label: "Pig",
  },
  {
    id: "piglet",
    label: "Piglet",
  },
  {
    id: "sheep",
    label: "Sheep",
  },
  {
    id: "lamb",
    label: "Lamb",
  },
  {
    id: "chicken",
    label: "Chicken",
  },
  {
    id: "chick",
    label: "Chick",
  },
  {
    id: "heart",
    label: "Heart",
  },
  {
    id: "wood_sword",
    label: "Wood sword",
  },
  {
    id: "iron_sword",
    label: "Iron sword",
  },
  {
    id: "gold_sword",
    label: "Gold sword",
  },
  {
    id: "diamond_sword",
    label: "Diamond sword",
  },
  {
    id: "leather_helmet",
    label: "Leather helmet",
  },
  {
    id: "iron_helmet",
    label: "Iron helmet",
  },
  {
    id: "gold_helmet",
    label: "Gold helmet",
  },
  {
    id: "diamond_helmet",
    label: "Diamond helmet",
  },
  {
    id: "leather_armor",
    label: "Leather body armor",
  },
  {
    id: "iron_armor",
    label: "Iron body armor",
  },
  {
    id: "gold_armor",
    label: "Gold body armor",
  },
  {
    id: "diamond_armor",
    label: "Diamond body armor",
  },
  {
    id: "wood_shield",
    label: "Wood shield",
  },
  {
    id: "iron_shield",
    label: "Iron shield",
  },
  {
    id: "gold_shield",
    label: "Gold shield",
  },
  {
    id: "diamond_shield",
    label: "Diamond shield",
  },
] as const;

/** An Adventure's weathers, by the name the builder shows. */
export const SCRIPT_WEATHER_NAMES = [
  {
    id: "clear",
    label: "Clear",
  },
  {
    id: "cloudy",
    label: "Cloudy",
  },
  {
    id: "drizzle",
    label: "Drizzle",
  },
  {
    id: "thunderstorm",
    label: "Thunderstorm",
  },
  {
    id: "snow",
    label: "Snow",
  },
  {
    id: "fog",
    label: "Fog",
  },
  {
    id: "wind",
    label: "Wind",
  },
  {
    id: "wind_snow",
    label: "Wind & Snow",
  },
  {
    id: "wind_rain",
    label: "Wind & Rain",
  },
  {
    id: "embers",
    label: "Embers",
  },
] as const;

/** One of an Adventure's weathers, as the game knows it: "wind_snow". */
export type ScriptWeatherName = (typeof SCRIPT_WEATHER_NAMES)[number]["id"];

/**
 * Everyday words for the weathers a kid might write, `my weather is
 * raining`, besides the builder's own names.
 */
const WEATHER_WORDS: Readonly<Record<string, ScriptWeatherName>> = {
  sunny: "clear",
  clouds: "cloudy",
  rain: "drizzle",
  rainy: "drizzle",
  raining: "drizzle",
  storm: "thunderstorm",
  stormy: "thunderstorm",
  snowy: "snow",
  snowing: "snow",
  foggy: "fog",
  misty: "fog",
  mist: "fog",
  windy: "wind",
  "windy and snowy": "wind_snow",
  "windy and rainy": "wind_rain",
};

function plainWeatherName(text: string) {
  return text.toLowerCase().replace(/&/g, "and").replace(/\s+/g, " ").trim();
}

/**
 * A weather by its name as the builder shows it ("Wind & Snow"; capitals,
 * "and" for "&" and extra spaces don't matter) or an everyday word for it
 * ("raining"), for `my weather is raining`.
 */
export function scriptWeatherByName(
  name: string,
): ScriptWeatherName | undefined {
  const wanted = plainWeatherName(name);
  return (
    SCRIPT_WEATHER_NAMES.find(
      (weather) =>
        plainWeatherName(weather.label) === wanted ||
        weather.id === wanted.replace(/ /g, "_"),
    )?.id ??
    (Object.hasOwn(WEATHER_WORDS, wanted) ? WEATHER_WORDS[wanted] : undefined)
  );
}
