/**
 * Writes the grammar, and the parts of package.json that name each token,
 * from src/roles.ts and the vocabulary: `pnpm grammar`. A test fails when
 * what is committed isn't what this writes.
 *
 * The grammar colors a file before the parser has run, and colors scripts
 * in Markdown. It goes by the first word of a line, which says what kind of
 * line it is, so it is close to the parser but can't be the same.
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import { SPLAT_LABS } from "@splatlabsgames/splat-labs-vocabulary";
import {
  createSplatScript,
  SCRIPT_CORE_WORDS,
  type Vocabulary,
} from "@splatlabsgames/splat-script";

import {
  COLORED_ROLES,
  ROLE_LOOKS,
  tokenTypeOf,
  type ColoredRole,
} from "../src/roles";

type Rule = Record<string, unknown>;

/** The {ID} of a thing, with the word before it. */
const ID = "(?:\\b(?:the|my)\\s+)?\\{[^{}\\n]+\\}";

/** Any vocabulary: this script asks nothing only Splat Labs' has. */
const GAME: Vocabulary = SPLAT_LABS;
const splat = createSplatScript(GAME);

const scope = (role: ColoredRole) =>
  `${ROLE_LOOKS[role].scopes[0]}.splatscript`;
const named = (role: ColoredRole) => ({ name: scope(role) });

/** Any of these words, whole. The longest come first, so they win. */
function anyOf(words: Iterable<string>): string {
  const sorted = [...new Set(words)].sort(
    (a, b) => b.length - a.length || (a < b ? -1 : 1),
  );
  const each = sorted.map((word) =>
    word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"),
  );
  return `(?:${each.join("|")})(?![\\w'-])`;
}

const COMMANDS = ["step", "mode", "look", "remember"] as const;

/** The first word of each command, by what the parser reads it as. */
function commandWords(): Map<ColoredRole, Set<string>> {
  const found = new Map<ColoredRole, Set<string>>();
  const words = [...Object.values(SCRIPT_CORE_WORDS), ...(GAME.words ?? [])];
  for (const { patterns } of words)
    for (const pattern of patterns) {
      const first = /^[a-z][a-z'-]*/i.exec(pattern)?.[0].toLowerCase();
      const role = first && splat.roles(pattern)[0]![0];
      const command = COMMANDS.find((each) => each === role);
      if (!first || !command) continue;
      found.set(command, (found.get(command) ?? new Set()).add(first));
    }
  return found;
}

/** What a setting can be set to: "dark", "slippery". */
function choiceWords(): string[] {
  return (GAME.words ?? []).flatMap((word) =>
    word.kind === "look" ? (word.choices ?? []) : [],
  );
}

/** Every unit a number can have. */
function unitWords(): string[] {
  const time = ["second", "seconds", "sec", "secs", "s", "minute", "minutes"];
  const games = Object.values(GAME.argKinds ?? {}).flatMap((kind) =>
    kind.type === "number" ? [...(kind.units ?? []), ...(kind.unit ?? [])] : [],
  );
  return [...time, "percent", "time", "times", ...games];
}

export function grammar(): Rule {
  const include = (...names: string[]) =>
    names.map((name) => ({ include: `#${name}` }));
  /**
   * A line that starts with one of `words`. The rest of it is `patterns`,
   * and what those leave is `rest`.
   */
  const line = (
    words: Iterable<string>,
    role: ColoredRole,
    patterns: string[],
    rest?: ColoredRole,
  ) => ({
    begin: `(?i)^\\s*(${anyOf(words)})`,
    beginCaptures: { 1: named(role) },
    end: "$",
    ...(rest ? { contentName: scope(rest) } : {}),
    patterns: include("values", ...patterns),
  });
  /** A command, or a thing told to do it: "{Guard} attack". */
  const command = (role: ColoredRole, words: Iterable<string>) => ({
    begin: `(?i)^\\s*(?:(${ID})\\s+)?(${anyOf(words)})`,
    beginCaptures: { 1: named("id"), 2: named(role) },
    end: "$",
    contentName: scope(role),
    patterns: include("values", "options"),
  });
  const word = (words: Iterable<string>, role: ColoredRole) => ({
    match: `(?i)(?<![\\w'-])${anyOf(words)}`,
    ...named(role),
  });

  const units = anyOf(unitWords());
  const amount = "\\d+(?:\\.\\d+)?";
  const properties = [...(GAME.colors?.properties ?? []), "level"];

  return {
    name: "Splat Script",
    scopeName: "source.splatscript",
    patterns: [
      ...include("comment"),
      line(["when", "whenever", "every", "after"], "event", [], "event"),
      line(["repeat until", "repeat while", "repeat"], "loop", ["checks"]),
      {
        match: "(?i)^\\s*(stop\\s+[a-z]+ing)\\b",
        captures: { 1: named("loop") },
      },
      line(["give back"], "learn", ["checks"]),
      line(
        ["secret learn to", "learn to", "secret learn", "learn"],
        "learn",
        [],
        "function",
      ),
      line(["else if", "if"], "block", ["checks"], "block"),
      line(["else", "end"], "block", []),
      line(["log"], "log", ["checks"]),
      ...[...commandWords()].map(([role, words]) => command(role, words)),
      {
        begin: "(?i)^\\s*(i)\\s+(am)\\b",
        beginCaptures: { 1: named("who"), 2: named("look") },
        end: "$",
        contentName: scope("look"),
        patterns: include("values", "options"),
      },
      {
        // Not a word of the language: a function of the script's own.
        begin:
          "(?i)^\\s*(?!(?:my|i|the|level|shared|secret)\\b)([a-z][\\w'-]*)",
        beginCaptures: { 1: named("function") },
        end: "$",
        contentName: scope("function"),
        patterns: include("values", "options"),
      },
      ...include("values", "setting"),
    ],
    repository: {
      comment: { match: "#.*$", ...named("comment") },
      values: {
        patterns: [
          ...include("comment"),
          { match: '"(?:\\\\.|[^"\\\\])*(?:"|$)', ...named("text") },
          { match: `(?i)${ID}(?:'s)?`, ...named("id") },
          {
            match: "(?i)(?:\\b(shared)\\s+)?(@[a-z0-9_]+)",
            captures: { 1: named("remember"), 2: named("variable") },
          },
          {
            match: `(?i)(?<![\\w@])${amount}(?:\\s+to\\s+${amount})?(?:%|(?:st|nd|rd|th)\\b|\\s+${units}(?:\\s+a\\s+second\\b)?)?`,
            ...named("number"),
          },
          {
            match:
              "(?i)\\b(?:half|a\\s+quarter\\s+of|three\\s+quarters\\s+of)\\s+a\\s+(?:second|minute)\\b",
            ...named("number"),
          },
          word(
            [
              "a random number from",
              "the number of",
              "the remaining",
              "whether",
            ],
            "function",
          ),
          word(["yes", "no", "nothing"], "number"),
          word(["my", "me", "i"], "who"),
        ],
      },
      options: {
        patterns: [
          word(["and go", "slowly", "quickly", "very"], "adverb"),
          word(["for", "over", "with", "to", "from"], "option"),
          { match: "(?i)(?<=,\\s)(?:up|down)\\b", ...named("option") },
        ],
      },
      checks: {
        patterns: [
          word(["is", "are", "not", "equals"], "compare"),
          word(
            [
              "at least",
              "at most",
              "under",
              "over",
              "below",
              "above",
              "less than",
              "more than",
              "fewer than",
              "greater than",
            ],
            "comparison",
          ),
          { match: "[<>]=?|[≤≥]", ...named("comparison") },
          word(["and", "or"], "join"),
          word(properties, "property"),
        ],
      },
      setting: {
        patterns: [
          {
            match: `(?i)(?<![\\w'-])(is|are)\\s+(${anyOf(choiceWords())})`,
            captures: { 1: named("set"), 2: named("number") },
          },
          word(["is", "are", "goes up by", "goes down by", "starts at"], "set"),
          word(["goes up", "goes down"], "number"),
          ...include("options"),
          word(properties, "property"),
        ],
      },
    },
  };
}

/** Scripts in a Markdown file: ```splatscript. */
export function markdownGrammar(): Rule {
  return {
    scopeName: "markdown.splatscript.codeblock",
    injectionSelector: "L:text.html.markdown",
    patterns: [{ include: "#splatscript" }],
    repository: {
      splatscript: {
        name: "markup.fenced_code.block.markdown",
        begin:
          "(^|\\G)(\\s*)(`{3,}|~{3,})\\s*(?i:(splatscript)((?:\\s|[,{:?])[^`]*)?$)",
        beginCaptures: {
          3: { name: "punctuation.definition.markdown" },
          4: { name: "fenced_code.block.language.markdown" },
          5: { name: "fenced_code.block.language.attributes.markdown" },
        },
        end: "(^|\\G)(\\2|\\s{0,3})(\\3)\\s*$",
        endCaptures: { 3: { name: "punctuation.definition.markdown" } },
        patterns: [
          {
            begin: "(^|\\G)(\\s*)(.*)",
            while: "(^|\\G)(?!\\s*([`~]{3,})\\s*$)",
            contentName: "meta.embedded.block.splatscript",
            patterns: [{ include: "source.splatscript" }],
          },
        ],
      },
    },
  };
}

/** What package.json's `contributes` says about the parser's tokens. */
export function tokenContributions() {
  return {
    semanticTokenTypes: COLORED_ROLES.map((role) => ({
      id: tokenTypeOf(role),
      description: `Splat Script: ${ROLE_LOOKS[role].description}`,
    })),
    semanticTokenScopes: [
      {
        language: "splatscript",
        scopes: Object.fromEntries(
          COLORED_ROLES.map((role) => [
            tokenTypeOf(role),
            ROLE_LOOKS[role].scopes.map((each) => `${each}.splatscript`),
          ]),
        ),
      },
    ],
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = (file: string) => new URL(`../${file}`, import.meta.url);
  const write = (file: string, value: unknown) =>
    fs.writeFileSync(at(file), `${JSON.stringify(value, null, 2)}\n`);
  write("syntaxes/splatscript.tmLanguage.json", grammar());
  write("syntaxes/markdown.tmLanguage.json", markdownGrammar());
  const manifest = JSON.parse(fs.readFileSync(at("package.json"), "utf8"));
  Object.assign(manifest.contributes, tokenContributions());
  write("package.json", manifest);
}
