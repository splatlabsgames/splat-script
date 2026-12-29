import type { ScriptPartRole } from "@splatlabsgames/splat-script";

/** A part that gets a color: every role but plain text. */
export type ColoredRole = Exclude<ScriptPartRole, "plain">;

export type RoleLook = {
  /** What it is, in a few words. */
  description: string;
  /**
   * The names TextMate themes know it by (VS Code, Shiki). A theme that has
   * no color for the first is asked for the next.
   */
  scopes: readonly [string, ...string[]];
  /**
   * The name highlight.js themes know it by. The last part is Splat
   * Script's own, for a theme that wants to tell a mode from a step.
   */
  highlightjs: string;
};

/** How each part of a script asks a theme for its color. */
export const ROLE_LOOKS: Readonly<Record<ColoredRole, RoleLook>> = {
  event: {
    description: "What starts a rule: when, every, after.",
    scopes: ["keyword.control.event"],
    highlightjs: "keyword.event",
  },
  block: {
    description: "The script's shape: if, else, end.",
    scopes: ["keyword.control.conditional"],
    highlightjs: "keyword.block",
  },
  loop: {
    description: "Doing steps again: repeat, and its end.",
    scopes: ["keyword.control.loop"],
    highlightjs: "keyword.loop",
  },
  learn: {
    description: "What makes a function: learn to.",
    scopes: ["storage.type.function"],
    highlightjs: "keyword.learn",
  },
  step: {
    description: "A step: jump, say, wait.",
    scopes: ["entity.name.function.step"],
    highlightjs: "title.function.step",
  },
  mode: {
    description: "A step that keeps going: patrol, chase.",
    scopes: ["entity.name.function.mode"],
    highlightjs: "title.function.mode",
  },
  look: {
    description: "A step that changes a setting: my size =.",
    scopes: ["entity.name.function.look"],
    highlightjs: "title.function.look",
  },
  remember: {
    description: "A step that remembers something.",
    scopes: ["entity.name.function.remember"],
    highlightjs: "title.function.remember",
  },
  unknown: {
    description: "A step nothing knows.",
    scopes: ["entity.name.function.unknown"],
    highlightjs: "title.function.unknown",
  },
  function: {
    description: "What works a value out, or a function of the script's own.",
    scopes: ["support.function"],
    highlightjs: "built_in",
  },
  set: {
    description: "What assigns or binds a value: =.",
    scopes: ["keyword.operator.assignment"],
    highlightjs: "operator.set",
  },
  compare: {
    description: "The words of a predicate or its negation: is, not.",
    scopes: ["keyword.operator.comparison"],
    highlightjs: "operator.compare",
  },
  comparison: {
    description: "What compares values: ==, !=, <, <=, >, >=.",
    scopes: ["keyword.operator.wordlike.comparison", "keyword.operator"],
    highlightjs: "operator.comparison",
  },
  join: {
    description: "What joins checks: and, or.",
    scopes: ["keyword.operator.wordlike.logical", "keyword.operator.logical"],
    highlightjs: "operator.join",
  },
  option: {
    description: "What follows a command: for, to, with.",
    scopes: ["storage.modifier.option"],
    highlightjs: "keyword.option",
  },
  adverb: {
    description: "How a change goes: slowly.",
    scopes: ["storage.modifier.adverb"],
    highlightjs: "keyword.adverb",
  },
  who: {
    description: "The script's owner: my, I, me.",
    scopes: ["variable.language.who"],
    highlightjs: "variable.language",
  },
  variable: {
    description: "A @variable, in quotes too.",
    // GitHub's themes, among others, leave "variable.other" the color of
    // plain text. Nearly every theme colors a parameter.
    scopes: ["variable.parameter", "variable.other.readwrite"],
    highlightjs: "variable",
  },
  property: {
    description: "A value something has: my size.",
    scopes: ["variable.other.property"],
    highlightjs: "property",
  },
  number: {
    description: "A number with its unit, and yes, no and nothing.",
    scopes: ["constant.numeric"],
    highlightjs: "number",
  },
  text: {
    description: "Words in quotes.",
    scopes: ["string.quoted.double"],
    highlightjs: "string",
  },
  id: {
    description: "The {ID} of a thing in the game.",
    scopes: ["entity.name.type.id"],
    highlightjs: "symbol",
  },
  comment: {
    description: "A note.",
    scopes: ["comment.line.number-sign"],
    highlightjs: "comment",
  },
  log: {
    description: "The log word, for the script's writer and not the game.",
    scopes: ["comment.line.log"],
    highlightjs: "comment.log",
  },
};
