import type { ScriptSources, SplatScript } from "@splatlabsgames/splat-script";

import { plainLineEnds } from "./language";

/** No script needs more libraries than this. */
const MOST_LIBRARIES = 200;

/**
 * The libraries a script imports, and theirs, read with `read`. Splat Script
 * asks for a library and wants it at once, but files take time to read: so it
 * looks through the script again until it asks for nothing new.
 */
export async function loadLibraries(
  splat: SplatScript,
  text: string,
  read: (name: string) => Promise<string | undefined>,
): Promise<ScriptSources> {
  const source = plainLineEnds(text);
  const known = new Map<string, string | undefined>();
  for (;;) {
    const wanted = new Set<string>();
    splat.stops(source, (name) => {
      if (!known.has(name)) wanted.add(name);
      return known.get(name);
    });
    if (!wanted.size || known.size >= MOST_LIBRARIES) break;
    await Promise.all(
      [...wanted].map(async (name) => {
        const found = isLibraryName(name) ? await read(name) : undefined;
        known.set(name, found === undefined ? undefined : plainLineEnds(found));
      }),
    );
  }
  return (name) => known.get(name);
}

/** Whether a name can be a file's under a folder, and never one outside it. */
export function isLibraryName(name: string): boolean {
  return (
    !/[\\:]/.test(name) &&
    name
      .split("/")
      .every((part) => part !== "" && part !== "." && part !== "..")
  );
}

/**
 * The folders to look for a script's libraries in: its own, then each one
 * above it, up to `root`. Paths have "/" between their parts, and no end.
 */
export function libraryFolders(folder: string, root: string): string[] {
  const top = root.replace(/\/+$/, "");
  let at = folder.replace(/\/+$/, "");
  if (at !== top && !at.startsWith(`${top}/`)) return [at];
  const folders = [at];
  while (at !== top) {
    at = at.slice(0, at.lastIndexOf("/"));
    folders.push(at);
  }
  return folders;
}
