/** The released v1 tree is used only by the explicit migration entry. */
import {
  createSplatScript,
  SCRIPT_CORE_WORDS,
  isScriptCoreWord,
  readScriptTree,
  scriptTreeHead,
  scriptTreeLines,
  type ScriptTreeBody,
  type ScriptTree,
} from "@splatlabsgames/splat-script-legacy";

import {
  createSplatScript as createPrevious,
  isScriptCoreWord as isPreviousCoreWord,
  SCRIPT_CORE_WORDS as PREVIOUS_CORE_WORDS,
} from "@splatlabsgames/splat-script-2";

import type { MigrationEdit, MigrationNote } from "./convert";

import type { Vocabulary } from "../vocabulary";

const legacy = createSplatScript({ name: "migration-v1" });

type LegacyReading = Parameters<typeof legacy.parse>[1];

/**
 * What is known of a script's game, for the v1 reader. It is the same shape;
 * only the kinds of value have grown since, and a v1 script has none of those.
 */
export function asLegacyReading(reading: object): LegacyReading {
  return reading as LegacyReading;
}

/** The v1 readers made so far, by the vocabulary they are for. */
const legacyLanguages = new WeakMap<
  object,
  ReturnType<typeof createSplatScript>
>();

/**
 * Adapt declarative patterns to the pinned migration-only reader. `was` is
 * the game's vocabulary as generation 2 had it, which is nearer to v1's
 * than today's is.
 */
export function legacyMigrationLanguage(vocabulary?: Vocabulary, was?: object) {
  const given = was ?? vocabulary;
  if (!given) return legacy;
  const kept = legacyLanguages.get(given);
  if (kept) return kept;
  type LegacyVocabulary = Parameters<typeof createSplatScript>[0];
  const {
    words,
    messageValues,
    was: _was,
    ...rest
  } = given as Vocabulary & { triggerValues?: unknown };
  const made = createSplatScript({
    ...(rest as LegacyVocabulary),
    ...(messageValues ? { triggerValues: messageValues } : {}),
    words: words?.map((word) => {
      const id = PREVIOUS_CORE_IDS[word.id] ?? word.id;
      return {
        ...(word as NonNullable<LegacyVocabulary["words"]>[number]),
        id,
        patterns: isScriptCoreWord(id)
          ? SCRIPT_CORE_WORDS[id].patterns
          : ["variable_starts_at", "starting_variable"].includes(id)
            ? ["{variable} starts at {value}"]
            : word.patterns.map((pattern) =>
                pattern.replace(/ = /g, " is ").replaceAll(",", ""),
              ),
      };
    }),
  } as LegacyVocabulary);
  legacyLanguages.set(given, made);
  return made;
}

export function legacyMigrationTree(
  source: string,
  vocabulary?: Vocabulary,
  was?: object,
): ScriptTree {
  return readScriptTree(legacyMigrationLanguage(vocabulary, was), source);
}

/** Close only blocks v1 deliberately allowed to end implicitly. */
export function explicitBlockEndings(
  original: string,
  converted: readonly string[],
  edits: MigrationEdit[],
  notes: MigrationNote[],
  tree: ScriptTree,
): string {
  const after = new Map<number, string[]>();
  for (const problem of tree.lexed.problems)
    notes.push({ ...problem, severity: "error" });
  const visit = (body: ScriptTreeBody) => {
    for (const node of body) {
      if (node.kind === "line" || node.kind === "note") continue;
      const head = scriptTreeHead(node);
      if (node.kind === "if") {
        for (const branch of node.branches) visit(branch.body);
        if (node.otherwise) visit(node.otherwise.body);
      } else visit(node.body);
      if (node.end) continue;
      if (node.kind === "repeat" || node.kind === "learn") {
        notes.push({
          line: head.number,
          start: head.read.text.start,
          end: head.read.text.end,
          severity: "warning",
          message: `This ${node.kind} was missing its required end in the old language. Review its intended body before converting it.`,
        });
        continue;
      }
      const last = [...scriptTreeLines([node])].at(-1)!;
      const number = last.number + last.raw.split("\n").length - 1;
      const indent = /^[ \t]*/.exec(head.raw)![0];
      const endings = after.get(number) ?? [];
      endings.push(`${indent}end`);
      after.set(number, endings);
      edits.push({
        line: number,
        start: original.split("\n")[number - 1]!.length,
        end: original.split("\n")[number - 1]!.length,
        old: "",
        replacement: `\n${indent}end`,
        reason: "explicit-end",
      });
    }
  };
  visit(tree.body);
  return converted
    .flatMap((line, index) => [line, ...(after.get(index + 1) ?? [])])
    .join("\n");
}

type PreviousVocabulary = Parameters<typeof createPrevious>[0];
/** The reader of generation 2, for any game. */
export type PreviousSplat = ReturnType<typeof createPrevious>;
type PreviousReading = Parameters<PreviousSplat["parseStrict"]>[1];

const previous: PreviousSplat = createPrevious({ name: "migration-v2" });

/** What the language itself called its words in generation 2, by today's id. */
const PREVIOUS_CORE_IDS: Readonly<Record<string, string>> = {
  broadcast: "trigger",
  stop_message: "stop_triggering",
};

/** The readers of generation 2 made so far, by the vocabulary they are for. */
const previousLanguages = new WeakMap<object, PreviousSplat>();

/**
 * The reader of generation 2 for a game, kept only for the converter.
 * `was` is the game's vocabulary as that generation had it. Without it,
 * today's is used with what the language itself renamed put back, which
 * does for a game whose own words didn't change.
 */
export function previousMigrationLanguage(
  vocabulary?: Vocabulary,
  was?: object,
): PreviousSplat {
  const given = was ?? vocabulary;
  if (!given) return previous;
  const kept = previousLanguages.get(given);
  if (kept) return kept;
  let made: PreviousSplat;
  if (was) made = createPrevious(was as PreviousVocabulary);
  else {
    const { words, messageValues, was: _was, ...rest } = vocabulary!;
    made = createPrevious({
      ...(rest as PreviousVocabulary),
      triggerValues: messageValues,
      words: words?.map((word) => {
        const id = PREVIOUS_CORE_IDS[word.id] ?? word.id;
        return {
          ...(word as NonNullable<PreviousVocabulary["words"]>[number]),
          id,
          ...(isPreviousCoreWord(id)
            ? { patterns: PREVIOUS_CORE_WORDS[id].patterns }
            : {}),
        };
      }),
    } as PreviousVocabulary);
  }
  previousLanguages.set(given, made);
  return made;
}

/**
 * What is known of a script's game, for the reader of generation 2: the
 * same, but the game's messages were its triggers.
 */
export function asPreviousReading(reading: object): PreviousReading {
  const { messages, ...rest } = reading as { messages?: unknown };
  return {
    ...rest,
    ...(messages ? { triggers: messages } : {}),
  } as PreviousReading;
}
