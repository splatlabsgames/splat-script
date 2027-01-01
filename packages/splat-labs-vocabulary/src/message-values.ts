/**
 * What a Splat Labs message knows without being given it, besides its name
 * and sender (which every game's messages know): where it happened, and
 * what a rule the game starts by itself brings, like an event's kind in
 * JavaScript (`KeyboardEvent` adds `key`).
 */
import type { MessageValueDef } from "@splatlabsgames/splat-script";

/**
 * What a rule the game starts by itself can bring its message: the words
 * after "message", and what it can be. The rules that bring each say so
 * (a word's `brings`).
 */
export const MESSAGE_BROUGHT: ReadonlyMap<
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

/** `message row`, `message column`, then what a rule brings. */
export const SPLAT_LABS_MESSAGE_VALUES: readonly MessageValueDef[] = [
  { key: "row", words: ["row"] },
  { key: "column", words: ["column"] },
  ...[...MESSAGE_BROUGHT].map(([key, { words, choices }]): MessageValueDef => ({
    key,
    words,
    choices,
  })),
];
