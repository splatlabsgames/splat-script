import {
  createSplatScript,
  SCRIPT_FEATURES,
  scriptLearnedFunctions,
  scriptOwnerTraits,
  readScriptTree,
  type ScriptLearned,
  type ScriptOwner,
  type ScriptSources,
  type SplatScript,
  type Vocabulary,
} from "@splatlabsgames/splat-script";

/** Whoever's script it is: every word is theirs. A file doesn't say. */
export const ANYONE: ScriptOwner = { traits: {} };

/** More kinds of owner than this take too long to read a script as. */
const MOST_OWNERS = 64;

/**
 * Splat Script with a game's words. Games turn some of the language off, and
 * a file doesn't say which, so all of it is on.
 */
export function splatFor(vocabulary: Vocabulary): SplatScript {
  return createSplatScript(vocabulary, { features: SCRIPT_FEATURES });
}

/** Splat Script with the words in a file: a vocabulary's data, as JSON. Throws when it isn't one. */
export function splatFromJson(text: string): SplatScript {
  const data: unknown = JSON.parse(text);
  if (data === null || typeof data !== "object" || Array.isArray(data))
    throw new Error("It isn't a vocabulary: that is an object, in { }.");
  const vocabulary: Record<string, unknown> = { ...data };
  // Hooks are code, which a file can't hold.
  delete vocabulary.hooks;
  return splatFor(vocabulary as Vocabulary);
}

/**
 * Every kind of owner a game's scripts can have, by the traits that tell all
 * of them apart: an Adventure's villager, a Platformer's enemy. A trait only
 * some have (a kind of object) is left out, as an owner without it has the
 * words of every kind.
 */
export function ownersOf(splat: SplatScript): readonly ScriptOwner[] {
  return splat.kept("vscode owners", () => {
    let all: Record<string, string>[] = [{}];
    for (const trait of scriptOwnerTraits(splat)) {
      if (trait.scoped) continue;
      const values = Object.keys(trait.values);
      if (!values.length) continue;
      if (all.length * values.length > MOST_OWNERS) return [];
      all = all.flatMap((traits) =>
        values.map((value) => ({ ...traits, [trait.key]: value })),
      );
    }
    return all.length > 1 ? all.map((traits) => ({ traits })) : [];
  });
}

/** Line ends as Splat Script has them. No letter moves on its line. */
export function plainLineEnds(source: string): string {
  return source.replace(/\r\n?/g, "\n");
}

/** A function a script can use, and what is written about it. */
export type KnownFunction = ScriptLearned & {
  /** The comment just above its "learn" line. */
  note?: string;
  /** The library it is from. Absent: the script's own. */
  library?: string;
};

/** The functions a script can use: its own, then those it imports. */
export function functionsOf(
  splat: SplatScript,
  source: string,
  sources?: ScriptSources,
): KnownFunction[] {
  const found = new Map<string, KnownFunction>();
  const add = (text: string, library?: string) => {
    const notes = functionNotes(splat, text);
    for (const each of scriptLearnedFunctions(splat, text)) {
      if (found.has(each.name) || (library !== undefined && each.secret))
        continue;
      const note = notes.get(each.name);
      found.set(each.name, {
        ...each,
        ...(note ? { note } : {}),
        ...(library === undefined ? {} : { library }),
      });
    }
  };
  add(source);
  for (const [, name] of source.matchAll(/^[ \t]*import[ \t]+"([^"\n]+)"/gim)) {
    const text = sources?.(name!.trim());
    if (text !== undefined) add(plainLineEnds(text), name!.trim());
  }
  return [...found.values()];
}

/** The comment right above each "learn" line, by the function's name. */
function functionNotes(splat: SplatScript, source: string) {
  const notes = new Map<string, string>();
  let above: string[] = [];
  for (const node of readScriptTree(splat, source).body) {
    if (node.kind === "note") {
      // A blank line ends a comment about something else.
      if (node.line.before.length) above = [];
      above.push(node.line.raw.trim().replace(/^#+\s?/, ""));
      continue;
    }
    if (node.kind === "learn" && above.length && !node.head.before.length) {
      const [learned] = scriptLearnedFunctions(splat, node.head.raw);
      if (learned) notes.set(learned.name, above.join("\n"));
    }
    above = [];
  }
  return notes;
}
