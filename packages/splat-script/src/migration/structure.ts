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

/** Adapt declarative current patterns to the pinned migration-only reader. */
export function legacyMigrationLanguage(vocabulary?: Vocabulary) {
  if (!vocabulary) return legacy;
  type LegacyVocabulary = Parameters<typeof createSplatScript>[0];
  const { words, ...rest } = vocabulary;
  return createSplatScript({
    ...(rest as LegacyVocabulary),
    words: words?.map((word) => ({
      ...(word as NonNullable<LegacyVocabulary["words"]>[number]),
      patterns: isScriptCoreWord(word.id)
        ? SCRIPT_CORE_WORDS[word.id].patterns
        : ["variable_starts_at", "starting_variable"].includes(word.id)
          ? ["{variable} starts at {value}"]
          : word.patterns.map((pattern) =>
              pattern.replace(/ = /g, " is ").replaceAll(",", ""),
            ),
    })),
  });
}

export function legacyMigrationTree(
  source: string,
  vocabulary?: Vocabulary,
): ScriptTree {
  return readScriptTree(legacyMigrationLanguage(vocabulary), source);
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
