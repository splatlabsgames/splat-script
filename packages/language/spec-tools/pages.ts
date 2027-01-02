/**
 * The scripts in the language specification (spec/*.md), with what the
 * page says about each one, so the pages can be checked.
 *
 * Every `splatscript` block has a comment right above it that a reader of
 * the page doesn't see. On its own it says the script reads cleanly:
 *
 *   <!-- script -->
 *
 * and it can say more, one thing to a line:
 *
 *   <!-- script
 *   owner: village
 *   problems: error lex.open-quote on 2, tip repeat.zero-times on 4
 *   seconds: 5
 *   logs:
 *     Hello
 *     1.0s Hello again
 *   -->
 *
 * - `owner`: whose script it is, "person" when it doesn't say.
 * - `problems`: every note reading it gives, in order.
 * - `logs`: what it writes with `log`, when it is played for `seconds`
 *   (3 when it doesn't say). A line can start with the time it is written.
 * - `skips: grammar`: the grammar is not asked about it (see
 *   spec-grammar.test.ts).
 *
 * A line of the block that says `# {Baker}'s script` starts another
 * script: the block is then several, by whose they are. One that says
 * `# The {Guards} family's script` starts the script a family shares, and
 * `# {Captain}'s script, in the {Guards} family` that of one of its members. The `{Window}`'s
 * script is always the window's own, whatever `owner` says of the others. One that says
 * `# The library "treasure"` starts a script the others can import.
 *
 * Any other block with `<!-- file dialog.json -->` right above it is a file
 * that each script on its page can read.
 */
import fs from "node:fs";
import path from "node:path";

export type SpecScript = {
  /** Where it is, for a test's name: "09-running.md:42". */
  at: string;
  owner: string;
  /**
   * Its scripts, by whose they are. One that doesn't say is "Me". `family`
   * is the name of the family it is in, when it is in one.
   */
  scripts: readonly { who: string; source: string; family?: string }[];
  /** The scripts that families share, by the family's name. */
  families: ReadonlyMap<string, string>;
  /** The scripts they can import, by name. */
  libraries: ReadonlyMap<string, string>;
  /** The files they can read, by name. */
  files: ReadonlyMap<string, string>;
  /** Each note, as "error lex.open-quote on 2". */
  problems: readonly string[];
  logs?: readonly { seconds?: number; text: string }[];
  seconds: number;
  skipsGrammar: boolean;
};

const BLOCK =
  /(?:<!-- script([\s\S]*?)-->\s*)?```splatscript\n([\s\S]*?)^```$/gm;
const FILE = /<!-- file (\S+) -->\s*```\w*\n([\s\S]*?)^```$/gm;
const WHOSE = /^# \{([^}]+)\}'s script(?:, in the \{([^}]+)\} family)?$/;
const FAMILY = /^# The \{([^}]+)\} family's script$/;
const LIBRARY = /^# The library "([^"]+)"$/;
const KEYS = new Set(["owner", "problems", "logs", "seconds", "skips"]);

/** Whose a script of a block is: the block's owner, or the window. */
export const specOwnerOf = (who: string, owner: string): string =>
  who === "Window" ? "window" : owner;

/** The specification's pages, by file name, in order. */
export function specPages(folder: string): Map<string, string> {
  return new Map(
    fs
      .readdirSync(folder)
      .filter((file) => file.endsWith(".md"))
      .sort()
      .map((file) => [file, fs.readFileSync(path.join(folder, file), "utf8")]),
  );
}

/** Every script on a page. One whose comment can't be read is an error. */
export function specScripts(file: string, page: string): SpecScript[] {
  const files = new Map(
    [...page.matchAll(FILE)].map((match) => [match[1]!, match[2]!]),
  );
  return [...page.matchAll(BLOCK)].map((match) => {
    const line = page.slice(0, match.index).split("\n").length;
    const at = `${file}:${line}`;
    if (match[1] === undefined)
      throw new Error(`${at} has a script with no "<!-- script -->" above it.`);
    const said = saidOf(at, match[1]);
    const problems = said.get("problems")?.join(" ") ?? "";
    const seconds = Number(said.get("seconds")?.[0] ?? 3);
    if (!(seconds > 0)) throw new Error(`${at} has no number of seconds.`);
    return {
      at,
      owner: said.get("owner")?.[0] ?? "person",
      ...scriptsOf(match[2]!),
      files,
      problems: problems
        .split(",")
        .map((each) => each.trim())
        .filter(Boolean),
      ...(said.has("logs") ? { logs: said.get("logs")!.map(logOf) } : {}),
      seconds,
      skipsGrammar: said.get("skips")?.includes("grammar") ?? false,
    };
  });
}

/** What the comment says, each thing's lines by its name. */
function saidOf(at: string, comment: string): Map<string, string[]> {
  const said = new Map<string, string[]>();
  let now: string[] | undefined;
  for (const raw of comment.split("\n")) {
    if (!raw.trim()) continue;
    const key = /^([a-z]+):(.*)$/.exec(raw);
    if (key) {
      if (!KEYS.has(key[1]!))
        throw new Error(`${at} says "${key[1]}", which means nothing here.`);
      said.set(key[1]!, (now = []));
      if (key[2]!.trim()) now.push(key[2]!.trim());
    } else if (now) now.push(raw.trim());
    else
      throw new Error(`${at} has "${raw.trim()}" before anything it is for.`);
  }
  return said;
}

function logOf(line: string): { seconds?: number; text: string } {
  const timed = /^(\d+(?:\.\d+)?)s (.*)$/.exec(line);
  return timed
    ? { seconds: Number(timed[1]), text: timed[2]! }
    : { text: line };
}

function scriptsOf(
  block: string,
): Pick<SpecScript, "scripts" | "libraries" | "families"> {
  const scripts: {
    who: string;
    library?: true;
    shared?: true;
    family?: string;
    lines: string[];
  }[] = [];
  for (const line of block.replace(/\n$/, "").split("\n")) {
    const whose = WHOSE.exec(line);
    const library = LIBRARY.exec(line);
    const family = FAMILY.exec(line);
    if (whose)
      scripts.push({
        who: whose[1]!,
        ...(whose[2] ? { family: whose[2] } : {}),
        lines: [],
      });
    else if (family) scripts.push({ who: family[1]!, shared: true, lines: [] });
    else if (library)
      scripts.push({ who: library[1]!, library: true, lines: [] });
    else {
      if (!scripts.length) scripts.push({ who: "Me", lines: [] });
      scripts.at(-1)!.lines.push(line);
    }
  }
  const read = scripts.map(({ lines, ...rest }) => ({
    ...rest,
    source: lines.join("\n"),
  }));
  const named = (which: "library" | "shared") =>
    new Map(
      read.filter((one) => one[which]).map((one) => [one.who, one.source]),
    );
  return {
    scripts: read
      .filter(({ library, shared }) => !library && !shared)
      .map(({ who, source, family }) => ({
        who,
        source,
        ...(family ? { family } : {}),
      })),
    libraries: named("library"),
    families: named("shared"),
  };
}
