/**
 * Splat Script's colors for a game with its own words. This entry has the
 * parser with it; the ready-made languages in `/highlightjs` and `/shiki`
 * don't.
 */
import type { Vocabulary } from "@splatlabsgames/splat-script";

import { highlightRules } from "./rules";
import { toHighlightjs, type HighlightjsLanguageFn } from "./to-highlightjs";
import { toShiki, type ShikiLanguage } from "./to-shiki";

export { ROLE_LOOKS } from "./looks";
export type { ColoredRole, RoleLook } from "./looks";
export type {
  HighlightjsLanguage,
  HighlightjsLanguageFn,
  HighlightjsMode,
} from "./to-highlightjs";
export type { ShikiLanguage, TextMateRule } from "./to-shiki";

/** Splat Script for highlight.js, with the words of this vocabulary. */
export function highlightjsLanguage(
  vocabulary: Vocabulary,
): HighlightjsLanguageFn {
  const rules = highlightRules(vocabulary);
  return () => toHighlightjs(rules);
}

/** Splat Script for Shiki, with the words of this vocabulary. */
export function shikiLanguage(vocabulary: Vocabulary): ShikiLanguage {
  return toShiki(highlightRules(vocabulary));
}
