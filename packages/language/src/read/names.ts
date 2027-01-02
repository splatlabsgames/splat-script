/**
 * The names a script makes: its functions' "learn to …" lines, and names
 * that would clash with Splat Script's own words.
 */
import type { ScriptLearned } from "../ast";
import {
  scriptBuiltinNameClash,
  scriptBuiltinSameName,
  scriptFilterWords,
} from "../builtins";
import type { SplatScript } from "../language";
import { lexScript } from "../lexer";
import {
  firstWord,
  groupLines,
  isLearnLine,
  isWordToken,
  type ScriptLine,
} from "../lines";
import { readPathVariable } from "../paths";
import { EVENT_STARTS } from "../phrases";
import { type ScriptSaid, scriptSaid } from "../problems";
import {
  scriptListedWords,
  scriptOwnerTraits,
  type ScriptOwner,
} from "../words";

/**
 * A `learn` line: the function's name, and its @values' names. "to" right
 * after "learn" is the official way to write it, but may be left out.
 */
export function readLearnHeader(
  splat: SplatScript,
  line: ScriptLine,
): { name: string; params: string[]; secret?: true } | { error: ScriptSaid } {
  const lead = firstWord(line) === "secret" ? 1 : 0;
  const tokens = line.tokens.slice(
    isWordToken(line.tokens[lead + 1], "to") ? lead + 2 : lead + 1,
  );
  const nameParts: string[] = [];
  let at = 0;
  for (; at < tokens.length; at += 1) {
    const token = tokens[at];
    if (token.type === "word" && token.value === "with") break;
    if (token.type !== "word")
      return {
        error: scriptSaid(splat, "learn.name-plain"),
      };
    nameParts.push(token.value);
  }
  if (nameParts.length === 0)
    return {
      error: scriptSaid(splat, "learn.needs-name"),
    };
  const clash = scriptBuiltinNameClash(
    nameParts.join(" "),
    splat.features.has("files"),
  );
  if (clash)
    return {
      error: scriptSaid(splat, "learn.name-builtin", { name: clash }),
    };
  // "find @word, "x"" is Splat Script's own, and so is "starts with @a, @b".
  const same = scriptBuiltinSameName(
    nameParts.join(" "),
    at < tokens.length - 1,
  );
  if (same)
    return {
      error: scriptSaid(splat, "learn.name-is-builtin", { name: same }),
    };
  // "learn the filter shout with @words": a filter, used as "then shout".
  const filter = nameParts[0] === "filter";
  if (filter) {
    if (nameParts.length === 1)
      return {
        error: scriptSaid(splat, "learn.filter-needs-name"),
      };
    const own = nameParts.slice(1).join(" ");
    if (scriptFilterWords(own))
      return {
        error: scriptSaid(splat, "learn.filter-builtin", { name: own }),
      };
  }
  const params: string[] = [];
  const given = tokens.slice(at + 1);
  for (const [index, token] of given.entries()) {
    if (
      index % 2 === 1 &&
      token.type === "word" &&
      token.value === "," &&
      index < given.length - 1
    )
      continue;
    if (
      index % 2 === 1 ||
      (token.type === "word" && (token.value === "and" || token.value === ","))
    )
      return {
        error: scriptSaid(splat, "learn.values-commas", {
          name: nameParts.join(" "),
        }),
      };
    if (token.type !== "variable" || readPathVariable(token.value))
      return {
        error: scriptSaid(splat, "learn.values-variables", {
          name: nameParts.join(" "),
        }),
      };
    if (params.includes(token.value))
      return {
        error: scriptSaid(splat, "learn.value-twice", { name: token.value }),
      };
    params.push(token.value);
  }
  if (at < tokens.length && params.length === 0)
    return {
      error: scriptSaid(splat, "learn.values-after-with"),
    };
  if (filter && params.length !== 1)
    return {
      error: scriptSaid(splat, "learn.filter-one-value", {
        name: nameParts.slice(1).join(" "),
      }),
    };
  return {
    name: nameParts.join(" "),
    params,
    ...(lead ? { secret: true as const } : {}),
  };
}

/** The script last asked about, and the answer: the same text is asked often. */
let learnsAsked: { source: string; learns: boolean } | undefined;

/**
 * Whether a script has a "learn" line at all: the quick test before reading
 * it for its functions. It looks along one line at a time (spaces and tabs
 * only before the word), so a script of blank lines costs nothing.
 */
export function scriptLearns(source: string): boolean {
  if (learnsAsked?.source !== source)
    learnsAsked = {
      source,
      learns: /^[ \t]*(?:secret[ \t]+)?learn\b/im.test(source),
    };
  return learnsAsked.learns;
}

/**
 * The functions a script learns, as another script knows them (for
 * ScriptContext.ids): their names, @values, and which are secret.
 */
export function scriptLearnedFunctions(
  splat: SplatScript,
  source: string,
): ScriptLearned[] {
  if (!scriptLearns(source)) return [];
  const lexed = lexScript(splat, source);
  return groupLines(splat, lexed.tokens, lexed.lines).flatMap((line) => {
    if (line.broken || !isLearnLine(line)) return [];
    const head = readLearnHeader(splat, line);
    // A name Splat Script won't take isn't a function at all.
    return "error" in head || builtinClash(splat, head.name) ? [] : [head];
  });
}

/** Lines a script is shaped by: never the start of a word of your own. */
const SHAPE_WORDS = new Set([
  "when",
  "every",
  "after",
  "before",
  "if",
  "else",
  "end",
  "repeat",
  "stop",
  "learn",
  "secret",
  "my",
  "not",
  "and",
  "or",
  "broadcast",
  "parent",
]);

/**
 * Why a name can't be a function's (one Splat Script has), if it can't.
 * A word only some owners have by a scoped trait (see OwnerTraitDef) only
 * counts for an owner who could have it: anyone else can use its name.
 */
export function builtinClash(
  splat: SplatScript,
  name: string,
  owner?: ScriptOwner,
): ScriptSaid | undefined {
  const parts = name.split(" ");
  // "do" and then a rule's first line starts that rule: a function can be
  // called "do a flip", but not "do", nor "do when ready".
  if (
    SHAPE_WORDS.has(parts[0]) ||
    (parts[0] === "do" && (parts.length === 1 || EVENT_STARTS.has(parts[1]!)))
  )
    return scriptSaid(splat, "learn.name-shape-word", { word: parts[0] });
  const scoped = scriptOwnerTraits(splat).filter((trait) => trait.scoped);
  /** Whether a word is no word at all to this owner. */
  const noWord = (owners: Readonly<Record<string, readonly string[]>>) =>
    scoped.some((trait) => {
      const allowed = owners[trait.key];
      if (!allowed) return false;
      const has =
        owner !== undefined &&
        Object.entries(trait.scoped ?? {}).every(([key, values]) =>
          values.includes(owner.traits[key] ?? ""),
        );
      const mine = owner?.traits[trait.key];
      return !(has && (mine === undefined || allowed.includes(mine)));
    });
  for (const word of scriptListedWords(splat)) {
    if (word.owners && noWord(word.owners)) continue;
    for (const pattern of word.patterns) {
      const lead: string[] = [];
      for (const part of pattern.toLowerCase().split(/\s+/)) {
        if (part.startsWith("{")) break;
        if (part === "the" || part === "a" || part === "an") continue;
        lead.push(part);
      }
      if (lead.length === 0) continue;
      const shorter = Math.min(lead.length, parts.length);
      if (
        lead.slice(0, shorter).join(" ") === parts.slice(0, shorter).join(" ")
      )
        return scriptSaid(splat, "learn.name-like-word", {
          name,
          example: word.example,
        });
    }
  }
  return undefined;
}
