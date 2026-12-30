/**
 * The specification, for a game that checks its own player against it:
 * `@splatlabsgames/splat-script/spec`. It reads the pages from the disk, so
 * it is for tests in Node, and is no part of the language itself.
 */
import { fileURLToPath } from "node:url";

export { specOwnerOf, specPages, specScripts, type SpecScript } from "./pages";
export { RUNNING_RULES, type RunningRule } from "./running-rules";

/** The folder the specification's pages are in: what `specPages` takes. */
export const SPEC_FOLDER: string = fileURLToPath(
  new URL("../spec", import.meta.url),
);
