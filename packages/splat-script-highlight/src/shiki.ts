import { SPLAT_LABS_RULES } from "./splat-labs";
import { toShiki, type ShikiLanguage } from "./to-shiki";

/** Splat Script for Shiki, with the words of the Splat Labs games. */
const splatscript: ShikiLanguage = toShiki(SPLAT_LABS_RULES);

export default splatscript;
