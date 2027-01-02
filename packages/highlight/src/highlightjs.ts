import { SPLAT_LABS_RULES } from "./splat-labs";
import { toHighlightjs, type HighlightjsLanguageFn } from "./to-highlightjs";

/** Splat Script for highlight.js, with the words of the Splat Labs games. */
const splatscript: HighlightjsLanguageFn = () =>
  toHighlightjs(SPLAT_LABS_RULES);

export default splatscript;
