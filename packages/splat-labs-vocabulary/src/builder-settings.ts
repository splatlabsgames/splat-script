/**
 * `settings <name>`: an object's settings as the builder's panel set them.
 * Read-only, and never changed by a script:
 * `my speed is settings speed` puts a changed speed back. The names are the
 * panel's card titles, lower case, so kids type what they read.
 */
export const SCRIPT_BUILDER_SETTINGS = [
  // Hydraulic press
  "press direction",
  "head width",
  "press distance",
  "speed",
  "rest between presses",
  "initial delay",
  // Conveyor belt
  "feed direction",
  "belt length",
  "belt speed",
  // Circular saw
  "stand height",
  "up speed",
  "down speed",
  "rest at top",
  "rest at bottom",
  // Seesaw platform
  "max tilt",
  // Floating platform
  "sinks when stood on",
  // Spring
  "launch speed",
  // Moving platform ("speed" too)
  "starting direction",
  "travel",
  "goes left",
  "goes right",
  "goes up",
  "goes down",
  // A Platformer enemy ("speed" too)
  "walk left",
  "walk right",
  "notice left",
  "notice right",
  // An Adventure animal ("speed" too), sign, hint and door
  "facing",
  "message",
  "leads to",
] as const;

export type ScriptBuilderSetting = (typeof SCRIPT_BUILDER_SETTINGS)[number];

/** The names as word lists, longest first, so "belt speed" beats "speed". */
export const SCRIPT_BUILDER_SETTING_WORDS: readonly (readonly string[])[] = [
  ...SCRIPT_BUILDER_SETTINGS,
]
  .map((name) => name.split(" "))
  .sort((a, b) => b.length - a.length);

export function isScriptBuilderSetting(
  name: string,
): name is ScriptBuilderSetting {
  return (SCRIPT_BUILDER_SETTINGS as readonly string[]).includes(name);
}
