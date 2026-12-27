/**
 * What a Splat Labs trigger knows without being given it, besides its name
 * and sender (which every game's triggers know): where it happened, and
 * what a rule the game starts by itself brings, like an event's kind in
 * JavaScript (`KeyboardEvent` adds `key`).
 */
import type { TriggerValueDef } from "@splatlabsgames/splat-script";

/**
 * What a rule the game starts by itself can bring its trigger: the words
 * after "trigger", and what it can be. The rules that bring each say so
 * (a word's `brings`).
 */
export const TRIGGER_BROUGHT: ReadonlyMap<
  string,
  { words: readonly string[]; choices: readonly string[] }
> = new Map([
  [
    "power-up",
    {
      words: ["power", "up"],
      choices: [
        "speed boost",
        "super jump",
        "super flight",
        "fireball",
        "invincible",
        "shield",
        "extra life",
      ],
    },
  ],
  ["skill", { words: ["skill"], choices: ["dash", "smash", "swim"] }],
  [
    "crop",
    {
      words: ["crop"],
      choices: ["wheat", "carrots", "potatoes", "cabbages", "pumpkins"],
    },
  ],
  ["pest", { words: ["pest"], choices: ["raven", "locusts", "boar"] }],
]);

/** `trigger row`, `trigger column`, then what a rule brings. */
export const SPLAT_LABS_TRIGGER_VALUES: readonly TriggerValueDef[] = [
  { key: "row", words: ["row"] },
  { key: "column", words: ["column"] },
  ...[...TRIGGER_BROUGHT].map(([key, { words, choices }]): TriggerValueDef => ({
    key,
    words,
    choices,
  })),
];
