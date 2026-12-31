import {
  commentStart,
  readScriptTree,
  SCRIPT_BUILTINS,
  SCRIPT_FILE_BUILTINS,
  SCRIPT_FILTERS,
  scriptChecksFor,
  scriptLongQuotes,
  scriptVariables,
  type ScriptSources,
  type ScriptTreeBody,
  type ScriptTreeNode,
  type SplatScript,
  type WordDef,
} from "@splatlabsgames/splat-script";

import {
  ANYONE,
  functionsOf,
  plainLineEnds,
  type KnownFunction,
} from "./language";
import { SHAPES, type Shape } from "./shapes";
import { exampleSnippet, snippetText } from "./snippets";
import {
  builtinHelp,
  functionHelp,
  shapeHelp,
  wordHelp,
  type Help,
} from "./words";

/** Something that can be written where the cursor is. */
export type Completion = {
  label: string;
  kind:
    | "event"
    | "step"
    | "setting"
    | "check"
    | "function"
    | "shape"
    | "variable"
    | "id";
  /** What it writes, as a snippet, over the line's letters from `start` to `end`. */
  insert: string;
  start: number;
  end: number;
  help?: Help;
};

type Written = Omit<Completion, "start" | "end">;

/** What can be written at a place in a script: its line and letter, from 0. */
export function completionsAt(
  splat: SplatScript,
  text: string,
  line: number,
  character: number,
  sources?: ScriptSources,
): Completion[] {
  const source = plainLineEnds(text);
  const lines = source.split("\n");
  const written = lines[line] ?? "";
  const before = written.slice(0, character);
  if (inWords(lines, line, character) || commentStart(before) >= 0) return [];
  const from = (start: number, items: readonly Written[], end = character) =>
    items.map((item) => ({ ...item, start, end }));

  const id = /(?<!\{)\{([^{}"]*)$/.exec(before);
  if (id) {
    const closed = /^[^{}"]*\}/.exec(written.slice(character));
    return from(
      character - id[1]!.length,
      idsIn(splat, source, line).map((name) => ({
        label: name,
        kind: "id",
        insert: snippetText(closed ? name : `${name}}`),
      })),
      closed ? character + closed[0].length - 1 : character,
    );
  }

  const variable = /@(\w*)$/.exec(before);
  if (variable) {
    // Without the one being written, which would only be itself.
    const others = [...lines];
    others[line] = written.slice(0, character - variable[0].length);
    return from(
      character - variable[1]!.length,
      scriptVariables(splat, others.join("\n"))
        .filter((name) => /^\w+$/.test(name))
        .map((name) => ({
          label: name,
          kind: "variable",
          insert: snippetText(name),
        })),
    );
  }

  // Letters in quotes are no words of the script's.
  const code = before.replace(/"(?:[^"\\]|\\.)*"/g, (words) =>
    '"'.padEnd(words.length - 1, "_").concat('"'),
  );
  const filter = /\bthen\s+([a-z ]*)$/i.exec(code);
  if (filter)
    return from(
      character - filter[1]!.length,
      SCRIPT_FILTERS.map((each) => ({
        label: each.words.join(" "),
        kind: "function",
        insert: each.words.join(" "),
        help: builtinHelp(each),
      })),
    );

  const functions = functionsOf(splat, source, sources);
  const check =
    /^\s*(?:(?:log|debug)\s+)?(?:(?:else\s+)?if|repeat\s+until|test\s+if)\s+(?:.*(?:\band|\bor|\bnot|\()\s*)?/i.exec(
      code,
    );
  if (check) return from(check[0].length, checks(splat));

  const items: Completion[] = [];
  const value = /^.*(?:(?<![=!<>])=\s+|\bwith\s+|\bgive back\s+|\(\s*)/i.exec(
    code,
  );
  if (value) items.push(...from(value[0].length, values(splat, functions)));

  const start = /^\s*(?:(?:log|debug)\s+)?/i.exec(before)![0].length;
  const around = blocksAround(readScriptTree(splat, source).body, line + 1);
  const words = splat.wordsFor(ANYONE);
  if (around.length)
    items.push(
      ...from(start, [
        ...shapes(
          (shape) =>
            shape.where === "steps" ||
            (shape.where !== "top" && around.includes(shape.where)),
        ),
        ...functions.map(call),
        ...words
          .filter((word) => word.kind !== "event")
          .map((word) => wordItem(splat, word)),
      ]),
    );
  else
    items.push(
      ...from(start, [
        ...shapes((shape) => shape.where === "top"),
        ...words
          .filter((word) => word.kind === "event" || word.kind === "look")
          .map((word) => wordItem(splat, word)),
      ]),
    );
  return items;
}

/** Whether a place is inside words in quotes, over one line or more. */
function inWords(
  lines: readonly string[],
  line: number,
  character: number,
): boolean {
  const before = [
    ...lines.slice(0, line),
    (lines[line] ?? "").slice(0, character),
  ];
  const long = scriptLongQuotes(before)[line]?.at(-1);
  // Words over several lines that haven't ended yet. (A list or a record
  // written out has a value, and holds code.)
  if (long && !long.value && !long.closed && long.end >= character) return true;
  return /^(?:[^"#]|"(?:[^"\\]|\\.)*")*"(?:[^"\\]|\\.)*$/.test(before[line]!);
}

/** What a line is inside, from the outside in. Empty: outside every rule and function. */
function blocksAround(
  body: ScriptTreeBody,
  line: number,
): ScriptTreeNode["kind"][] {
  const node = body.filter((each) => headLine(each) < line).at(-1);
  if (!node || node.kind === "line" || node.kind === "note") return [];
  if (node.end && node.end.number < line) return [];
  const inside =
    node.kind === "if"
      ? [
          ...node.branches.flatMap((branch) => branch.body),
          ...(node.otherwise?.body ?? []),
        ]
      : node.body;
  return [node.kind, ...blocksAround(inside, line)];
}

function headLine(node: ScriptTreeNode): number {
  if (node.kind === "line" || node.kind === "note") return node.line.number;
  return (node.kind === "if" ? node.branches[0]! : node).head.number;
}

/** The names in braces a script can say: the game's own, and those it says elsewhere. */
function idsIn(splat: SplatScript, source: string, line: number): string[] {
  const names = new Map<string, string>();
  for (const { id } of splat.vocabulary.entities ?? [])
    names.set(id.toLowerCase(), id);
  source.split("\n").forEach((each, at) => {
    if (at === line) return;
    for (const [, written] of each.matchAll(/(?<!\{)\{([^{}":,]+)\}(?!\})/g)) {
      const name = written!.trim();
      if (name && !names.has(name.toLowerCase()))
        names.set(name.toLowerCase(), name);
    }
  });
  return [...names.values()];
}

function shapes(fits: (shape: Shape) => boolean): Written[] {
  return SHAPES.filter(fits).map((shape) => ({
    label: shape.words,
    kind: "shape",
    insert: shape.insert,
    help: shapeHelp(shape),
  }));
}

function call(known: KnownFunction): Written {
  const values = known.params.map(
    (name, at) => `\${${at + 1}:${snippetText(name)}}`,
  );
  return {
    label: known.name,
    kind: "function",
    insert:
      snippetText(known.name) +
      (values.length ? ` with ${values.join(", ")}` : ""),
    help: functionHelp(known),
  };
}

function wordItem(splat: SplatScript, word: WordDef): Written {
  const insert = exampleSnippet(splat, word.example, word);
  return {
    label: word.example,
    kind:
      word.kind === "event"
        ? "event"
        : word.kind === "look"
          ? "setting"
          : "step",
    insert: word.kind === "event" ? `${insert}\n  $0\nend` : insert,
    help: wordHelp(splat, word),
  };
}

function checks(splat: SplatScript): Written[] {
  return scriptChecksFor(splat, ANYONE).map((check) => {
    const label = check.example.replace(/^if\s+/i, "");
    return {
      label,
      kind: "check",
      insert: exampleSnippet(splat, label),
      help: wordHelp(splat, check),
    };
  });
}

/** What a line sets a @variable to, in an example: after "@x = ". */
const SETS = /^@\w+ = (?=[a-z])/i;

/** What works a value out: the language's functions, the game's, and the script's. */
function values(
  splat: SplatScript,
  functions: readonly KnownFunction[],
): Written[] {
  const items: Written[] = functions.map(call);
  for (const word of [...SCRIPT_BUILTINS, ...SCRIPT_FILE_BUILTINS]) {
    const label = word.example.replace(SETS, "");
    items.push({
      label,
      kind: "function",
      insert: exampleSnippet(splat, label),
      help: builtinHelp(word),
    });
  }
  for (const word of splat.wordsFor(ANYONE)) {
    if (word.kind !== "remember" || !SETS.test(word.example)) continue;
    const label = word.example.replace(SETS, "");
    items.push({
      label,
      kind: "function",
      insert: exampleSnippet(splat, label),
      help: wordHelp(splat, word),
    });
  }
  return items;
}
