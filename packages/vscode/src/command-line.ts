/** What a script's name ends with. */
const ENDING = ".splatscript";

export type Verb = "run" | "test";

/** The folder to be in, and what to write after the command there. */
export type Job = { folder: string; args: string[] };

/** One of a command's words. With `quote`, the shell must take it as it is. */
export type Word = { text: string; quote: boolean };

/**
 * What runs or tests the script at a path. A game's scripts can't run by
 * themselves, so "run" plays the game they are in. "test" finds that game
 * without help, and tests only the one script. Paths have "/" between parts.
 */
export async function jobFor(
  verb: Verb,
  path: string,
  namesIn: (folder: string) => Promise<readonly string[]>,
): Promise<Job> {
  const game = verb === "run" ? await gameAround(path, namesIn) : undefined;
  if (game !== undefined) return { folder: game, args: [verb] };
  const name = path.slice(path.lastIndexOf("/") + 1);
  return {
    folder: folderOf(path),
    // Without the "--", splat takes a name like "-x.splatscript" for an option.
    args: name.startsWith("-") ? [verb, "--", name] : [verb, name],
  };
}

/**
 * The nearest folder above a script with a game in it, found the way splat
 * does: a game reads nothing whose name starts with a dot.
 */
export async function gameAround(
  path: string,
  namesIn: (folder: string) => Promise<readonly string[]>,
): Promise<string | undefined> {
  let at = path;
  for (;;) {
    if (at.slice(at.lastIndexOf("/") + 1).startsWith(".")) return undefined;
    const folder = folderOf(at);
    if (folder === at) return undefined;
    if (isGame(await namesIn(folder))) return folder;
    at = folder;
  }
}

function isGame(names: readonly string[]): boolean {
  return names.some((name) =>
    [`game${ENDING}`, "levels"].includes(name.toLowerCase()),
  );
}

/** The folder something is in. The top one is in itself. */
function folderOf(path: string): string {
  return path.slice(0, path.lastIndexOf("/")) || "/";
}

/**
 * The command to write, from the setting. A path that starts at no folder of
 * the computer's starts at the project's, which `inProject` finds.
 */
export function commandFrom(
  setting: string,
  inProject: (path: string) => string,
): string {
  const path = setting.trim().replace(/^\$\{workspaceFolder\}[\\/]/, "./");
  if (!path) return "splat";
  const isName = !/[\\/]/.test(path);
  const isWhole = /^([\\/~]|[a-z]:)/i.test(path);
  return isName || isWhole ? path : inProject(path);
}

/** A word for the shell, in quotes only when it needs them. */
export function wordOf(text: string): Word {
  return { text, quote: !/^[\w.:/\\~-]+$/.test(text) };
}

/**
 * Whether a script's name can be put in quotes in every shell. VS Code puts
 * them around it, but does nothing about one inside, and fills in a "${".
 * Windows fills in a "%" itself.
 */
export function isSafeName(name: string): boolean {
  return !/['"%\u2018-\u201F\r\n]|\$\{/.test(name);
}

/** The codes shells end with when there is no such command. */
export function isMissingCommand(code: number | undefined): boolean {
  return code === 127 || code === 9009;
}
