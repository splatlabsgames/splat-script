/**
 * Reads a script into a tree of rules and steps, and lists its problems
 * in words a kid can follow. It never throws. Invalid strict syntax
 * rejects the program; semantic diagnostics identify steps that cannot run.
 *
 *   script     = { setup-line | rule | function | blank }
 *   rule       = event-line { statement } "end"
 *   function   = "learn" ["to"] name ["with" @values] { statement } "end"
 *   statement  = repeat | if | "stop repeating" | phrase-line
 *   repeat     = "repeat" (N | @variable) ["times"] { statement } "end"
 *              | "repeat until" condition { statement } "end"
 *              | "repeat for" @variable "from" N "to" N ["by" N]
 *                { statement } "end"
 *   if         = "if" condition { statement }
 *                { "else if" condition { statement } }
 *                [ "else" { statement } ] "end"
 *
 * A rule starts at a line beginning "when", "every", "after" or "before", and runs
 * through its matching bare "end". An incomplete block is an error. A line
 * outside any rule sets the script's owner up: it runs when the owner
 * starts, before its rules. Each line's phrase ("run away 3 blocks") is
 * read against the game's words (phrases.ts).
 *
 * Reading goes in steps, each in its own file: the lexer (lexer.ts) and
 * the tree (lines.ts, tree.ts) give the script's shape; read/statements.ts
 * reads the tree into statements; read/names.ts reads functions' names;
 * type-check.ts works out @variables' types; check/*.ts check what's
 * read, with the game's own checks among them (see ReviewHook); and
 * red-lines.ts takes out the lines with red notes, so they never run.
 */
import type { ParsedScript, ScriptLibrary, ScriptOwnWord } from "./ast";
import {
  idProblems,
  propertyProblems,
  theirVariableProblems,
  messageTips,
} from "./check/names";
import {
  callerProblems,
  givesNothingNotes,
  mixedListProblems,
  quotedCallTips,
  wordAsRule,
  wordLoops,
} from "./check/steps";
import { mathNotes, mathPlaced, misspeltVariables } from "./check/values";
import { SCRIPT_TEST_RULES } from "./core-words";
import { readScriptImports } from "./imports";
import type { SplatScript } from "./language";
import { commentStart, scriptMaskedLines, scriptMaskedSource } from "./lexer";
import { isLearnLine } from "./lines";
import { type ScriptProblem, scriptSaid } from "./problems";
import { readLearnHeader } from "./read/names";
import { scriptMessageKey } from "./read/statement-helpers";
import { Parser } from "./read/statements";
import type {
  ReviewHook,
  ScriptCheckName,
  ScriptOwnVariable,
  ScriptReadContext,
  ScriptReview,
  ScriptMessageIndex,
} from "./reading";
import { pathProblems } from "./check/paths";
import { windowReview } from "./check/window";
import { quotedPathTips } from "./check/quoted-paths";
import { redLines, runsDespiteRed, withoutRedLines } from "./red-lines";
import { retiredWordProblems } from "./retired";
import { strictSyntaxProblems } from "./strict-validation";
import { readScriptTree } from "./tree";
import {
  scriptOwnVariableTypes,
  scriptTypeProblems,
  scriptVariableSets,
  settleScriptTypes,
} from "./type-check";
import type { ScriptType } from "./types";
import type { ScriptOwner } from "./words";

/**
 * A script's own @variables (`my @x = …`, `secret my @x = …`), as other
 * scripts know them (ScriptIdEntry.variables): they reach them as "the
 * {Guard} @x". Read quickly from its lines (no full reading).
 */
export function scriptOwnVariables(
  splat: SplatScript,
  source: string,
): ScriptOwnVariable[] {
  const found = new Map<string, ScriptOwnVariable>();
  for (const match of source.matchAll(
    /^[ \t]*(?:log[ \t]+)?(secret[ \t]+)?my[ \t]+@([a-z0-9_]+)[ \t]*=(?!=)/gim,
  )) {
    const name = match[2]!.toLowerCase();
    if (!found.has(name))
      found.set(name, { name, ...(match[1] ? { secret: true as const } : {}) });
  }
  // "{Guard} @blocks" takes the type the Guard's line gives it.
  for (const { name, type } of scriptOwnVariableTypes(splat, source)) {
    const own = found.get(name);
    if (own && type) found.set(name, { ...own, type });
  }
  return [...found.values()];
}

/**
 * A script's lines as written, with each one that ends in a comma joined
 * to the deeper lines under it that carry it on (see groupLines): a long
 * message's values, one to a line, read as one line.
 */
function carriedOnLines(source: string): string[] {
  const joined: { text: string; indent: number }[] = [];
  // (A "when" inside words over several lines is no rule.)
  for (const raw of scriptMaskedSource(source).split("\n")) {
    const comment = commentStart(raw);
    const code = (comment < 0 ? raw : raw.slice(0, comment)).trimEnd();
    const indent = code.length - code.trimStart().length;
    const before = joined.at(-1);
    if (
      before &&
      code.trim() !== "" &&
      indent > before.indent &&
      before.text.endsWith(",")
    ) {
      before.text = `${before.text} ${code.trim()}`;
      continue;
    }
    joined.push({ text: code, indent });
  }
  return joined.map((line) => line.text);
}

/**
 * The messages in some scripts, read quickly from their lines (no full
 * reading), for the tips in each script (ScriptReadContext.messages).
 */
export function scriptMessageIndex(
  sources: readonly (string | undefined)[],
): ScriptMessageIndex {
  const heard = new Set<string>();
  const sent = new Map<string, Set<string> | null>();
  for (const source of sources)
    for (const raw of carriedOnLines(source ?? "")) {
      const line = raw.replace(/^\s*(?:log|debug)\s+/i, "").trim();
      const when = /^when\s+"([^"]+)"\s*(?:#.*)?$/i.exec(line);
      if (when) heard.add(scriptMessageKey(when[1]!));
      const send = /^broadcast\s+"([^"]+)"(.*)$/i.exec(line);
      if (!send) continue;
      const key = scriptMessageKey(send[1]!);
      const rest = send[2]!.replace(/#.*$/, "");
      const names = [...rest.matchAll(/@([a-z0-9_]+)\s*=(?!=)/gi)].map(
        (match) => match[1]!.toLowerCase(),
      );
      const before = sent.get(key);
      if (/\bwith\b/i.test(rest) && names.length === 0) sent.set(key, null);
      else if (before !== null)
        sent.set(key, new Set([...(before ?? []), ...names]));
    }
  return { heard, sent };
}

/**
 * Reads a script for its owner, against what is known of its game (see
 * ScriptReadContext). Whatever goes wrong in the reading, a script only
 * ever has problems.
 */
export function parseScript(
  splat: SplatScript,
  source: string,
  owner: ScriptOwner,
  context: ScriptReadContext = {},
): ParsedScript {
  try {
    // Check the bounded input before tokenizing it or walking its blocks.
    const tooManyCharacters = source.length > splat.limits.characters;
    const tooManyLines =
      !tooManyCharacters &&
      source.split(/\r\n?|\n/).length > splat.limits.lines;
    if (tooManyCharacters || tooManyLines) {
      const code = tooManyCharacters
        ? "lex.too-many-letters"
        : "lex.too-many-lines";
      const max = tooManyCharacters
        ? splat.limits.characters
        : splat.limits.lines;
      return {
        setup: [],
        rules: [],
        words: [],
        sharedWords: [],
        problems: [
          {
            line: 1,
            start: 0,
            end: 1,
            severity: "error",
            code,
            message: splat.message(code, { max }),
          },
        ],
      };
    }
    const strictProblems = strictSyntaxProblems(source);
    if (strictProblems.length) {
      const suggestions = new Map(
        retiredWordProblems(
          splat,
          scriptMaskedLines(source.split(/\r\n?|\n/)),
          owner,
        )
          .filter((problem) => problem.suggestion)
          .map((problem) => [problem.line, problem.suggestion!]),
      );
      return {
        setup: [],
        rules: [],
        problems: [
          ...strictProblems.map((problem) => ({
            ...problem,
            ...(suggestions.has(problem.line)
              ? { suggestion: suggestions.get(problem.line) }
              : {}),
          })),
          // It won't run, and the game can't start either.
          ...splat.stops(source, context.sources),
        ],
        words: [],
        sharedWords: [],
      };
    }
    return readScript(splat, source, owner, context);
  } catch {
    return {
      setup: [],
      rules: [],
      problems: [
        {
          line: 1,
          start: 0,
          end: 0,
          severity: "error",
          ...scriptSaid(splat, "script.unreadable"),
        },
      ],
      words: [],
      sharedWords: [],
    };
  }
}

/** What a script's `import` lines bring in, and every problem with them. */
type Imported = {
  libraries: ScriptLibrary[];
  problems: ScriptProblem[];
};

/**
 * Reads the libraries a script imports, each as this owner's: once for all
 * the scripts that import it, however they come to.
 */
function readLibraries(
  splat: SplatScript,
  source: string,
  owner: ScriptOwner,
  context: ScriptReadContext,
): Imported {
  const { imports, problems } = readScriptImports(
    splat,
    source,
    context.sources,
  );
  const read = context.libraries ?? new Map<string, ParsedScript>();
  const libraries: ScriptLibrary[] = [];
  const lines = source.split("\n");
  for (const { name, source: text, line } of imports) {
    let parsed = read.get(name);
    if (!parsed) {
      parsed = parseScript(splat, text, owner, {
        sources: context.sources,
        libraries: read,
        // A step in one can be any owner's who imports it.
        scopes: { lends: true },
      });
      read.set(name, parsed);
    }
    libraries.push({
      name,
      words: parsed.words,
      imports: parsed.imports ?? [],
    });
    const written = lines[line - 1] ?? "";
    const warn = (code: string, data: Record<string, string | number>) =>
      problems.push({
        line,
        start: written.length - written.trimStart().length,
        end: written.trimEnd().length,
        severity: "warning",
        ...scriptSaid(splat, code, data),
      });
    const wrong = parsed.problems.find(({ severity }) => severity === "error");
    if (wrong)
      warn("import.has-errors", {
        name,
        line: wrong.line,
        why: wrong.message,
      });
    // A library may test itself: no game starts those rules.
    if (
      parsed.rules.some(({ event }) => !SCRIPT_TEST_RULES.has(event.word)) ||
      parsed.setup.length
    )
      warn("import.only-functions", { name });
  }
  return { libraries, problems };
}

/** What each library's functions call by name: its own, or an import's. */
function libraryScopes(libraries: readonly ScriptLibrary[]) {
  const scopes = new Map<
    ScriptOwnWord,
    (name: string) => ScriptOwnWord | undefined
  >();
  // One can come by several ways: it is the same functions each time.
  const done = new Set<ScriptLibrary["words"]>();
  const add = ({ words, imports }: ScriptLibrary) => {
    if (done.has(words)) return;
    done.add(words);
    const within = new Map(
      [...importedWords(imports), ...words].map((word) => [word.name, word]),
    );
    for (const word of words) scopes.set(word, (name) => within.get(name));
    imports.forEach(add);
  };
  libraries.forEach(add);
  return scopes;
}

/** The functions a script can call from the libraries it imports. */
function importedWords(libraries: readonly ScriptLibrary[]): ScriptOwnWord[] {
  const found = new Map<string, ScriptOwnWord>();
  for (const { words } of libraries)
    for (const word of words)
      if (!word.secret && !found.has(word.name)) found.set(word.name, word);
  return [...found.values()];
}

/** The language's own checks, in the order they run. */
const CHECK_ORDER: readonly ScriptCheckName[] = [
  "math",
  "functions",
  "variables",
  "callers",
  "ids",
  "properties",
  "their-variables",
  "messages",
  "lists",
  "types",
];

function readScript(
  splat: SplatScript,
  source: string,
  owner: ScriptOwner,
  context: ScriptReadContext,
): ParsedScript {
  const tree = readScriptTree(splat, source);
  const { lexed, lines } = tree;
  // The lines with words over several lines hidden, for what looks for code
  // a line at a time.
  const masked = scriptMaskedLines(lexed.lines);
  const scopes = context.scopes ?? {};
  // The functions of the script it runs after are its own, none of them
  // secret to it; the rest are a shared script's.
  const ownBefore: ScriptOwnWord[] = (scopes.own ?? []).map(
    ({ secret: _secret, ...word }) => word,
  );
  const sharedAll: ScriptOwnWord[] = [
    ...ownBefore,
    ...(scopes.shared ?? []).filter(
      (word) => !ownBefore.some((own) => own.name === word.name),
    ),
  ];
  // Its family's functions come between its own and the shared ones: its
  // own win over the family's, and the family's over the shared.
  const familyWords = scopes.family?.words ?? [];
  // Those it imports win over the shared ones, and nothing else.
  const { libraries, problems: importProblems } = readLibraries(
    splat,
    source,
    owner,
    context,
  );
  const nearer = [...familyWords, ...ownBefore];
  const imported = importedWords(libraries).filter(
    (word) => !nearer.some((near) => near.name === word.name),
  );
  const sharedLeft = sharedAll.filter(
    (word) => !imported.some((other) => other.name === word.name),
  );
  const outerWords = [
    ...familyWords,
    ...imported,
    ...sharedLeft.filter(
      (word) => !familyWords.some((family) => family.name === word.name),
    ),
  ];
  // Their secret ones are their own: no other script can call them.
  const callable = outerWords.filter((word) => !word.secret);
  const ownNames = lines.flatMap((line) => {
    if (!isLearnLine(line)) return [];
    const head = readLearnHeader(splat, line);
    return "error" in head ? [] : [head];
  });
  const known = [
    ...ownNames,
    ...callable.filter(
      (word) => !ownNames.some((own) => own.name === word.name),
    ),
  ];
  const parser = new Parser(splat, tree, owner, known, {
    ids: context.ids,
    self: context.self,
    sharedWords: sharedAll.filter((word) => !word.secret),
    sharedSecrets: [
      ...sharedAll,
      ...libraries.flatMap((library) => library.words),
    ].filter(
      (word) =>
        word.secret && !familyWords.some((family) => family.name === word.name),
    ),
    ...(imported.length
      ? {
          imported: new Map(
            imported
              .filter(({ name }) => !ownNames.some((own) => own.name === name))
              .map(({ name }) => [
                name,
                libraries
                  .filter(({ words }) =>
                    words.some((word) => word.name === name && !word.secret),
                  )
                  .map((library) => library.name),
              ]),
          ),
        }
      : {}),
    familySecrets: familyWords.filter((word) => word.secret),
    // The two run as one script, so this one can't make a function the
    // one before it has.
    ...(scopes.own ? { taken: ownBefore } : {}),
    ...(scopes.lends ? { lends: true } : {}),
    ...(scopes.family
      ? {
          family: {
            rules: scopes.family.rules,
            ...(scopes.family.name ? { name: scopes.family.name } : {}),
            words: familyWords.filter((word) => !word.secret),
          },
        }
      : {}),
    ...(scopes.isFamily ? { isFamily: true } : {}),
  });
  const rules = parser.parseScript();
  const { setup, words } = parser;
  const everyBody = [...rules, ...words.map(wordAsRule)];
  // The family's @variables are the owner's too.
  const familyNames = (scopes.family?.variables ?? []).map(
    (variable) => variable.name,
  );
  // (A library's functions never call this script's.)
  const loops = wordLoops(
    splat,
    words,
    outerWords.filter((word) => !imported.includes(word)),
  );
  const review: ScriptReview = {
    splat,
    owner,
    context,
    lexed,
    lines,
    setup,
    rules,
    words,
    outerWords,
    everyBody,
  };
  // The game's checks, then the caller's, in the order they are given.
  const hooks: readonly ReviewHook[] = [
    ...windowReview(splat),
    ...(splat.vocabulary.hooks?.review ?? []),
    ...(context.review ?? []),
  ];
  const named = [...lexed.tokens, ...lexed.placeIds];
  const typed = {
    setup,
    rules,
    words,
    sharedWords: [...sharedLeft, ...imported],
  };
  /** What a @variable holds, as far as this script and the game's others say. */
  const typeOfVariable = () => {
    let types: Map<string, ScriptType | undefined> | undefined;
    return (name: string) => {
      types ??= new Map([
        ...[
          ...settleScriptTypes(
            splat,
            context.variableTypes ?? [],
            scriptVariableSets(splat, typed, owner, context.ids, familyNames),
            context.editing,
          ),
        ].map(([one, { type }]) => [one, type] as const),
        ...scriptOwnVariableTypes(splat, source).map(
          (own) => [own.name, own.type] as const,
        ),
      ]);
      return types.get(name);
    };
  };
  const checks: Record<ScriptCheckName, () => ScriptProblem[]> = {
    math: () => [
      ...lexed.problems.map((problem) => ({
        ...problem,
        severity: "error" as const,
      })),
      ...mathPlaced(splat, parser.problems, lines, parser.expanded),
      ...mathNotes(splat, lines),
    ],
    functions: () => [
      ...givesNothingNotes(splat, everyBody, words, outerWords, lexed.lines),
      ...quotedCallTips(splat, parser.quotedCalls, words, outerWords),
      ...loops,
    ],
    variables: () => [
      ...misspeltVariables(
        splat,
        setup,
        everyBody,
        lexed.lines,
        words,
        familyNames,
      ),
      ...pathProblems(splat, setup, rules, words, lexed.lines),
      ...quotedPathTips(splat, masked, typeOfVariable()),
    ],
    callers: () =>
      callerProblems(
        splat,
        everyBody,
        words,
        outerWords,
        owner,
        lexed.lines,
        scopes.lends === true,
        libraryScopes(libraries),
      ),
    ids: () =>
      context.ids
        ? idProblems(splat, named, lexed.lines, context.ids, owner)
        : [],
    properties: () =>
      propertyProblems(splat, lexed.tokens, lexed.lines, owner, context),
    "their-variables": () =>
      context.ids
        ? theirVariableProblems(splat, masked, context.ids, context.self)
        : [],
    messages: () =>
      context.messages ? messageTips(splat, parser, context.messages) : [],
    // Without the game's @variable types, the types below aren't checked;
    // a list written out mixing words and numbers needs none of them.
    lists: () =>
      context.variableTypes
        ? []
        : mixedListProblems(splat, everyBody, lexed.lines),
    types: () =>
      scriptTypeProblems(
        splat,
        typed,
        lexed.lines,
        owner,
        {
          ids: context.ids,
          variableTypes: context.variableTypes,
          editing: context.editing,
          ...(scopes.family ? { family: scopes.family } : {}),
        },
        familyNames,
      ),
  };
  const hooked = (before: ScriptCheckName | undefined) =>
    hooks
      .filter((hook) => hook.before === before)
      .flatMap((hook) => hook.check(review));
  const found: ScriptProblem[] = [
    ...importProblems,
    ...CHECK_ORDER.flatMap((name) => [...hooked(name), ...checks[name]()]),
    ...hooked(undefined),
  ];
  // A retired wording says what's written now, instead of the line's
  // other problems.
  const retired = retiredWordProblems(splat, masked, owner);
  const retiredLines = new Set(retired.map((problem) => problem.line));
  // Nor is there more to say of a line that uses a feature that is off.
  const offLines = new Set(
    found.flatMap(({ code, line }) => (code === "feature.off" ? [line] : [])),
  );
  const problems = [
    ...retired,
    ...found.filter(
      ({ code, line }) =>
        !retiredLines.has(line) &&
        (!offLines.has(line) || code === "feature.off"),
    ),
  ].sort((a, b) => a.line - b.line);
  const red = redLines(problems, lines);
  return {
    setup: setup.filter((command) => runsDespiteRed(command, red)),
    rules: rules
      .filter((rule) => !red.lines.has(rule.event.line))
      .map((rule) => ({ ...rule, body: withoutRedLines(rule.body, red) })),
    problems,
    words: words
      .filter((word) => !loops.some((problem) => problem.line === word.line))
      .map((word) => ({
        ...word,
        // A red "learn" line: its function does nothing, so its calls
        // still read, and give back nothing.
        body: red.lines.has(word.line) ? [] : withoutRedLines(word.body, red),
      })),
    sharedWords: sharedAll,
    ...(libraries.length ? { imports: libraries } : {}),
  };
}
