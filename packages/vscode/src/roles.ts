import type { ScriptPartRole } from "@splatlabsgames/splat-script";

/** A part that gets a color: every role but plain text. */
export type ColoredRole = Exclude<ScriptPartRole, "plain">;

type RoleLook = {
  /** What it is, for the editor's "Inspect Tokens" and for theme authors. */
  description: string;
  /**
   * The names themes know it by, the closest first. The grammar and the
   * parser's tokens both use these, so a file doesn't change color when
   * the parser takes over from the grammar.
   */
  scopes: readonly [string, ...string[]];
};

/** How each part of a script asks a theme for its color. */
export const ROLE_LOOKS: Record<ColoredRole, RoleLook> = {
  event: {
    description: "What starts a rule: when, every, after.",
    scopes: ["keyword.control.event"],
  },
  block: {
    description: "The script's shape: if, else, end.",
    scopes: ["keyword.control.conditional"],
  },
  loop: {
    description: "Doing steps again: repeat, and its end.",
    scopes: ["keyword.control.loop"],
  },
  learn: {
    description: "What makes a function: learn to.",
    scopes: ["storage.type.function"],
  },
  step: {
    description: "A step: jump, say, wait.",
    scopes: ["entity.name.function.step"],
  },
  mode: {
    description: "A step that keeps going: patrol, chase.",
    scopes: ["entity.name.function.mode"],
  },
  look: {
    description: "A step that changes a setting: my size is.",
    scopes: ["entity.name.function.look"],
  },
  remember: {
    description: "A step that remembers something.",
    scopes: ["entity.name.function.remember"],
  },
  unknown: {
    description: "A step nothing knows.",
    scopes: ["entity.name.function.unknown"],
  },
  function: {
    description: "What works a value out, or a function of the script's own.",
    scopes: ["support.function"],
  },
  set: {
    description: "What sets a variable: is, goes up by.",
    scopes: ["keyword.operator.assignment"],
  },
  compare: {
    description: "The is of a check.",
    scopes: ["keyword.operator.comparison"],
  },
  comparison: {
    description: "What a check compares by: under, at least.",
    scopes: ["keyword.operator.wordlike.comparison", "keyword.operator"],
  },
  join: {
    description: "What joins checks: and, or.",
    scopes: ["keyword.operator.wordlike.logical", "keyword.operator.logical"],
  },
  option: {
    description: "What follows a command: for, to, with.",
    scopes: ["storage.modifier.option"],
  },
  adverb: {
    description: "How a change goes: slowly.",
    scopes: ["storage.modifier.adverb"],
  },
  who: {
    description: "The script's owner: my, I, me.",
    scopes: ["variable.language.who"],
  },
  variable: {
    description: "A @variable.",
    scopes: ["variable.other.readwrite"],
  },
  property: {
    description: "A value something has: my size.",
    scopes: ["variable.other.property"],
  },
  number: {
    description: "A number with its unit, and yes, no and nothing.",
    scopes: ["constant.numeric"],
  },
  text: {
    description: "Words in quotes.",
    scopes: ["string.quoted.double"],
  },
  id: {
    description: "The {ID} of a thing in the game.",
    scopes: ["entity.name.type.id"],
  },
  comment: {
    description: "A note.",
    scopes: ["comment.line.number-sign"],
  },
  log: {
    description: "The log word, for the script's writer and not the game.",
    scopes: ["comment.line.log"],
  },
};

export const COLORED_ROLES = Object.keys(ROLE_LOOKS) as ColoredRole[];

/** The editor's name for a role: its own, so no theme mistakes it. */
export function tokenTypeOf(role: ColoredRole): string {
  return `splat${role[0]!.toUpperCase()}${role.slice(1)}`;
}
