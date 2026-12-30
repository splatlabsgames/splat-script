/**
 * Splat Script for one game: the language with that game's vocabulary.
 * Everything worked out from the vocabulary (its tables, and what has been
 * read before) is kept on the instance, so two games' vocabularies can be
 * used side by side.
 */
import type { ParsedScript } from "./ast";
import { blocksToScript, scriptToBlocks, type ScriptBlocks } from "./blocks";
import { SCRIPT_CORE_WORD_LIST, SCRIPT_WORD_FEATURES } from "./core-words";
import { formatScript } from "./format";
import {
  readScriptImports,
  SCRIPT_FEATURES,
  type ScriptFeature,
  type ScriptSources,
} from "./imports";
import { variableOfScriptId } from "./ids";
import { lexScript, scriptVariableShown, type ScriptLexed } from "./lexer";
import { SCRIPT_MESSAGES } from "./messages";
import { parseScript } from "./parse";
import { readPathVariable } from "./paths";
import {
  fillScriptMessage,
  type ScriptProblem,
  type ScriptProblemData,
} from "./problems";
import type { ScriptReadContext } from "./reading";
import { scriptRoles, type ScriptPartRole } from "./roles";
import {
  defineVocabulary,
  SCRIPT_DEFAULT_LIMITS,
  type ScriptLimits,
  type Vocabulary,
} from "./vocabulary";
import { withScriptWindow } from "./window";
import { scriptWordsFor, type ScriptOwner, type WordDef } from "./words";

/** Grammar generation carried by saved script containers and cache keys. */
export const SCRIPT_SYNTAX_VERSION = 2 as const;

export type SplatScript<V extends Vocabulary = Vocabulary> = {
  /**
   * The vocabulary it was made with. For a game with a window and the
   * "window" feature on, the window's words are in it too.
   */
  readonly vocabulary: V;
  /** The current canonical grammar generation for newly written scripts. */
  readonly syntaxVersion: typeof SCRIPT_SYNTAX_VERSION;
  /** How long a script can be. */
  readonly limits: ScriptLimits;
  /** The parts of the language that are turned on (ScriptLanguageOptions). */
  readonly features: ReadonlySet<ScriptFeature>;
  /**
   * Every word a script can say, in the order a line is tried against
   * them: the language's own that the vocabulary doesn't place, then the
   * vocabulary's.
   */
  readonly words: readonly WordDef[];
  /**
   * A message's words: the vocabulary's own for that code if it has them,
   * or else the language's, with the data filled in.
   */
  message(code: string, data?: ScriptProblemData): string;
  /** A script split into its tokens: the first step of reading it. */
  lex(source: string): ScriptLexed;
  /**
   * A script read for its owner: its rules and steps, and every problem
   * with it. The rest of `reading` is what is known of the owner's game,
   * all of it optional (see ScriptReadContext).
   */
  parse(
    source: string,
    reading: { owner: ScriptOwner } & ScriptReadContext,
  ): ParsedScript;
  /** Explicit alias of parse; both accept only the current grammar. */
  parseStrict(
    source: string,
    reading: { owner: ScriptOwner } & ScriptReadContext,
  ): ParsedScript;
  /**
   * The problems in a script that stop the whole game: an import that can't
   * be loaded, or a feature that is off. Look through every script of a
   * game before it starts, and don't start it when any has one. (A player's
   * stage does so by itself.) They don't depend on whose script it is.
   */
  stops(source: string, sources?: ScriptSources): ScriptProblem[];
  /** A script laid out the standard way: indents, blank lines, long lines wrapped. */
  format(source: string, owner: ScriptOwner): string;
  /**
   * What each part of each line is, for coloring it: one role for every
   * letter of every line. With `callable`, the functions the script can
   * call besides its own, a step that names none of them is "unknown".
   */
  roles(source: string, callable?: readonly string[]): ScriptPartRole[][];
  /** A script as blocks that can be dragged about, and back again. */
  readonly blocks: {
    read(source: string, owner: ScriptOwner): ScriptBlocks;
    write(blocks: ScriptBlocks): string;
  };
  /** The words an owner's script can say, in the order a word list shows them. */
  wordsFor(owner: ScriptOwner): WordDef[];
  /**
   * Something worked out from the vocabulary once and kept: `make` runs
   * the first time `key` is asked for. For the language's own files.
   */
  kept<T>(key: string, make: () => T): T;
};

export type ScriptLanguageOptions = {
  /**
   * The parts of the language that reach outside a script, to turn on
   * (SCRIPT_FEATURES). A script that uses one that is off has an error that
   * stops the game. Absent: all are off.
   */
  features?: readonly ScriptFeature[];
};

/**
 * A message's words and facts, with each @variable among the facts as a
 * script writes it: one that stands for an ID, "open @door", is no `{door}`,
 * and a path is "@people.@who", whatever its name is inside.
 */
function withNamesShown(
  splat: SplatScript,
  words: string,
  data: ScriptProblemData = {},
): [string, ScriptProblemData] {
  const facts: Record<string, string | number> = { ...data };
  let template = words;
  for (const [key, fact] of Object.entries(data)) {
    if (typeof fact !== "string") continue;
    const held = variableOfScriptId(fact.replace(/^\{([^]*)\}$/, "$1"));
    const name = held ?? (readPathVariable(fact) ? fact : undefined);
    if (name === undefined) continue;
    facts[key] = scriptVariableShown(splat, name);
    const slot = `\${${key}}`;
    template = template
      .replaceAll(`{${slot}}`, slot)
      .replaceAll(`@${slot}`, slot);
  }
  return [template, facts];
}

/**
 * Splat Script with a game's vocabulary. Throws when the vocabulary has a
 * problem, saying each one (see defineVocabulary).
 */
export function createSplatScript<const V extends Vocabulary>(
  given: V,
  { features = [] }: ScriptLanguageOptions = {},
): SplatScript<V> {
  defineVocabulary(given);
  for (const feature of features)
    if (!SCRIPT_FEATURES.includes(feature))
      throw new Error(
        `Splat Script has no feature called "${feature}". It has: ${SCRIPT_FEATURES.join(", ")}.`,
      );
  // A game with a window gets the window's words, which are the language's.
  const vocabulary = features.includes("window")
    ? defineVocabulary(withScriptWindow(given))
    : given;
  const messages: Readonly<Record<string, string>> = {
    ...SCRIPT_MESSAGES,
    ...vocabulary.messages,
  };
  const kept = new Map<string, unknown>();
  const placed = new Set((vocabulary.words ?? []).map((word) => word.id));
  const splat: SplatScript<V> = {
    vocabulary,
    syntaxVersion: SCRIPT_SYNTAX_VERSION,
    limits: { ...SCRIPT_DEFAULT_LIMITS, ...vocabulary.limits },
    features: new Set(features),
    words: [
      ...SCRIPT_CORE_WORD_LIST.filter((word) => !placed.has(word.id)),
      ...(vocabulary.words ?? []),
    ].filter((word) => {
      const needs = SCRIPT_WORD_FEATURES[word.id];
      return needs === undefined || features.includes(needs);
    }),
    message(code, data) {
      const words = messages[code];
      if (words === undefined)
        throw new Error(`Splat Script has no message with the code "${code}".`);
      return fillScriptMessage(...withNamesShown(splat, words, data));
    },
    lex: (source) => lexScript(splat, source),
    parse: (source, { owner, ...context }) =>
      parseScript(splat, source, owner, context),
    parseStrict: (source, { owner, ...context }) =>
      parseScript(splat, source, owner, context),
    stops: (source, sources) =>
      readScriptImports(splat, source, sources).problems.filter(
        (problem) => problem.stops,
      ),
    format: (source, owner) => formatScript(splat, source, owner),
    roles: (source, callable) => scriptRoles(splat, source, callable),
    blocks: {
      read: (source, owner) => scriptToBlocks(splat, source, owner),
      write: (blocks) => blocksToScript(blocks),
    },
    wordsFor: (owner) => scriptWordsFor(splat, owner),
    kept<T>(key: string, make: () => T): T {
      if (!kept.has(key)) kept.set(key, make());
      return kept.get(key) as T;
    },
  };
  return splat;
}
