/**
 * `import "treasure"`: the functions of another script, a library, by the
 * name its game knows it by. This file finds the lines and works out which
 * can't be loaded, which stops the whole game: a game must never start
 * without something it needs. What a library's functions are is parse.ts's
 * to read, and it needs none of that here, so a game can look through all
 * its scripts before it starts.
 */
import { exitsOff } from "./exits";
import { scriptFileUses } from "./files";
import type { SplatScript } from "./language";
import { firstWord, type ScriptLine } from "./lines";
import { type ScriptProblem, type ScriptSaid, scriptSaid } from "./problems";
import { readScriptTree, type ScriptTreeNode, scriptTreeLines } from "./tree";
import { windowsOff } from "./check/window";

/**
 * The parts of the language that reach outside a script. Each is off until
 * the host turns it on (createSplatScript's `features`).
 */
export type ScriptFeature = "import" | "files" | "exit" | "window";

/** Every feature there is. */
export const SCRIPT_FEATURES: readonly ScriptFeature[] = [
  "import",
  "files",
  "exit",
  "window",
];

/**
 * The scripts others can import, by name: a library's text, or undefined
 * when there is none with that name. The name is as the line writes it, and
 * what it stands for (a file, a saved script) is the host's to say. The same
 * name must give the same text for as long as a game is played.
 */
export type ScriptSources = (name: string) => string | undefined;

/** An `import` line whose library can be loaded. */
export type ScriptImportLine = { name: string; source: string; line: number };

/** A script's `import` lines, and what is wrong with them. */
export type ScriptImportLines = {
  imports: ScriptImportLine[];
  problems: ScriptProblem[];
};

/** The ending a library's name is written without. */
const ENDING = /\.splatscript$/i;

/**
 * Whether a line is an `import`. In a rule or a function, or in a game
 * without imports, only one that names something in quotes is: "import"
 * may also start a function's name.
 */
export function isImportLine(
  splat: SplatScript,
  line: ScriptLine,
  /** The line is outside any rule and function. */
  top: boolean,
): boolean {
  if (line.broken || firstWord(line) !== "import") return false;
  return (
    line.tokens[1]?.type === "text" || (top && splat.features.has("import"))
  );
}

/** Reads the `import` lines of a script, and of the libraries they name. */
class ImportReader {
  /** The first problem of each library looked into, or null when it's fine. */
  private readonly looked = new Map<
    string,
    { library: string; line: number; why: string } | null
  >();

  constructor(
    private readonly splat: SplatScript,
    private readonly sources: ScriptSources | undefined,
  ) {}

  read(source: string, chain: readonly string[] = []): ScriptImportLines {
    const imports: ScriptImportLine[] = [];
    const problems: ScriptProblem[] = [];
    const add = (
      line: ScriptLine,
      said: ScriptSaid,
      more: Partial<ScriptProblem> = { stops: "game" },
    ) =>
      problems.push({
        line: line.number,
        start: line.text.start,
        end: line.text.end,
        severity: "error",
        ...said,
        ...more,
      });
    for (const line of exitsOff(this.splat, source))
      add(line, this.say("feature.off", { feature: "exit" }));
    for (const line of windowsOff(this.splat, source))
      add(line, this.say("feature.off", { feature: "window" }));
    if (!this.splat.features.has("files"))
      for (const { line, start, end } of scriptFileUses(this.splat, source))
        problems.push({
          line,
          start,
          end,
          severity: "error",
          ...this.say("feature.off", { feature: "files" }),
          stops: "game",
        });
    for (const { line, first } of this.lines(source)) {
      if (!this.splat.features.has("import")) {
        add(line, this.say("feature.off", { feature: "import" }));
        continue;
      }
      const [, named, ...rest] = line.tokens;
      const name = named?.type === "text" ? named.value.trim() : "";
      if (!name || rest.length) {
        add(line, this.say("import.needs-name"));
        continue;
      }
      if (ENDING.test(name)) {
        const plain = name.replace(ENDING, "");
        add(line, this.say("import.has-ending", { name: plain }), {
          stops: "game",
          ...(plain ? { suggestion: `import "${plain}"` } : {}),
        });
        continue;
      }
      if (!first) {
        add(line, this.say("import.not-first"));
        continue;
      }
      if (imports.some((each) => each.name === name)) {
        add(line, this.say("import.twice", { name }), { severity: "warning" });
        continue;
      }
      if (chain.includes(name)) {
        const circle = [...chain.slice(chain.indexOf(name)), name]
          .map((each) => `"${each}"`)
          .join(" imports ");
        add(line, this.say("import.circle", { name, circle }));
        continue;
      }
      const text = this.sources?.(name);
      if (text === undefined) {
        add(line, this.say("import.not-found", { name }));
        continue;
      }
      const inside = this.look(name, text, chain);
      if (inside) {
        add(line, this.say("import.library-stops", { name, ...inside }));
        continue;
      }
      imports.push({ name, source: text, line: line.number });
    }
    return { imports, problems: problems.sort((a, b) => a.line - b.line) };
  }

  /** The first problem a library has with its own imports, or theirs. */
  private look(name: string, source: string, chain: readonly string[]) {
    const known = this.looked.get(name);
    if (known !== undefined) return known;
    const found = this.read(source, [...chain, name]).problems.find(
      (problem) => problem.stops,
    );
    const inside =
      found === undefined
        ? null
        : found.code === "import.library-stops"
          ? {
              library: String(found.data!.library),
              line: Number(found.data!.line),
              why: String(found.data!.why),
            }
          : { library: name, line: found.line, why: found.message };
    this.looked.set(name, inside);
    return inside;
  }

  /** The `import` lines, and whether each comes before everything else. */
  private *lines(
    source: string,
  ): Generator<{ line: ScriptLine; first: boolean }> {
    // Most scripts have none, and one that is too long is never read.
    if (!/\bimport\b/i.test(source)) return;
    if (source.length > this.splat.limits.characters) return;
    let first = true;
    for (const node of readScriptTree(this.splat, source).body) {
      const top = node.kind === "line";
      let others = !top && node.kind !== "note";
      for (const { read, cut } of linesOf(node))
        if (!cut && isImportLine(this.splat, read, top))
          yield { line: read, first: first && top };
        else if (top) others = true;
      if (others) first = false;
    }
  }

  private say(code: string, data?: Record<string, string | number>) {
    return scriptSaid(this.splat, code, data);
  }
}

function linesOf(node: ScriptTreeNode) {
  return node.kind === "note" ? [] : scriptTreeLines([node]);
}

/**
 * A script's `import` lines, and every problem that stops one. Those of any
 * other feature that is off are here too, as they stop the game alike.
 */
export function readScriptImports(
  splat: SplatScript,
  source: string,
  sources: ScriptSources | undefined,
): ScriptImportLines {
  return new ImportReader(splat, sources).read(source);
}

/** Every library a script needs, its libraries' own too, each once. */
export function scriptLibrarySources(
  splat: SplatScript,
  source: string,
  sources: ScriptSources | undefined,
): [name: string, source: string][] {
  const found = new Map<string, string>();
  const reader = new ImportReader(splat, sources);
  const follow = (text: string, chain: readonly string[]) => {
    for (const each of reader.read(text, chain).imports) {
      if (found.has(each.name)) continue;
      found.set(each.name, each.source);
      follow(each.source, [...chain, each.name]);
    }
  };
  follow(source, []);
  return [...found];
}
