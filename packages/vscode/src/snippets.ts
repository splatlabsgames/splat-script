import {
  scriptChoicesFor,
  scriptPhraseTrace,
  type PhraseToken,
  type SplatScript,
  type WordDef,
} from "@splatlabsgames/splat-script";

import { ANYONE } from "./language";
import { lineTokens } from "./words";

/** A part of an example to fill in, and what it can be when that's a few things. */
type Slot = { start: number; end: number; choices?: readonly string[] };

/** Words as they are, in a snippet. */
export function snippetText(text: string): string {
  return text.replace(/[\\$}]/g, "\\$&");
}

/** Words as they are, in a snippet's list to pick from. */
function choiceText(text: string): string {
  return text.replace(/[\\,|]/g, "\\$&");
}

/**
 * An example as a snippet: what it was filled in with is selected, a part at
 * a time, to be written over. `word` is the game's word it is an example of.
 */
export function exampleSnippet(
  splat: SplatScript,
  example: string,
  word?: WordDef,
): string {
  const slots = (word && wordSlots(splat, example, word)) ?? [
    ...valueSlots(splat, example, lineTokens(splat, example)),
  ];
  let snippet = "";
  let at = 0;
  for (const [index, slot] of slots.entries()) {
    const text = example.slice(slot.start, slot.end);
    const others = slot.choices?.filter(
      (choice) => choice.toLowerCase() !== text.toLowerCase(),
    );
    snippet += snippetText(example.slice(at, slot.start));
    snippet += others?.length
      ? `\${${index + 1}|${[text, ...others].map(choiceText).join(",")}|}`
      : `\${${index + 1}:${snippetText(text)}}`;
    at = slot.end;
  }
  return snippet + snippetText(example.slice(at));
}

/** The slots of a word's pattern, or undefined when its example reads as no pattern. */
function wordSlots(
  splat: SplatScript,
  example: string,
  word: WordDef,
): Slot[] | undefined {
  const tokens = lineTokens(splat, example);
  const trace = scriptPhraseTrace(splat, tokens, [word.kind]);
  if (trace?.word.id !== word.id) return undefined;
  const slots: Slot[] = [];
  for (const { want, from, to } of trace.parts) {
    if (want.type !== "slot") continue;
    const taken = tokens.slice(from, to);
    const first = taken[0];
    const last = taken.at(-1);
    if (!first || !last) continue;
    if (want.kind === "choice") {
      slots.push({
        start: first.start,
        end: last.end,
        choices: scriptChoicesFor(splat, word, ANYONE),
      });
      continue;
    }
    const own = splat.vocabulary.argKinds?.[want.kind];
    const labels =
      own?.type === "catalog" ? own.entries.map((each) => each.label) : [];
    for (const slot of valueSlots(splat, example, taken))
      slots.push(labels.length ? { ...slot, choices: labels } : slot);
  }
  // An ending the pattern doesn't have: "for 2 seconds".
  slots.push(...valueSlots(splat, example, tokens.slice(trace.matched)));
  return slots;
}

/** The numbers, words in quotes, names and @variables among some tokens. */
function* valueSlots(
  splat: SplatScript,
  example: string,
  tokens: readonly PhraseToken[],
): Generator<Slot> {
  const entities = new Set(
    (splat.vocabulary.entities ?? []).map((each) => each.id.toLowerCase()),
  );
  for (const token of tokens) {
    const { type, start, end } = token;
    const text = example.slice(start, end);
    if (type === "number") yield { start, end };
    else if (type === "text" && /^"[^"]+"$/.test(text))
      yield { start: start + 1, end: end - 1 };
    else if (type === "variable" && /^@\w+$/.test(text))
      yield { start: start + 1, end };
    else if (
      type === "id" &&
      /^\{[^{}]+\}$/.test(text) &&
      !entities.has(token.value.toLowerCase())
    )
      yield { start: start + 1, end: end - 1 };
  }
}
