/**
 * Reads what an `if` line asks: "@count is at least 3 and a 1 in 2 chance"
 * → one condition a game checks. The checks every game has are read here:
 * a value against another, what a list holds, nothing, and a chance. A
 * game's own ("I am docked", "{Door} is open") come from its vocabulary,
 * as words to match (`checks`) or as code (its `checks` hooks). Like the
 * phrase matcher, it never throws: it says what it can't read.
 */
import { scriptIdKey, scriptVariableId } from "./ids";
import type { SplatScript } from "./language";
import {
  readPropertyVariable,
  readTheirVariable,
  readTriggerVariable,
  scriptVariableShown,
  triggerValueOf,
} from "./lexer";
import { scriptMathShown } from "./math";
import {
  isScriptValueAsIs,
  SCRIPT_VALUE_WORDS,
  scriptChoicesFor,
  scriptOrList,
  wordAt,
  type LineText,
  type PhraseToken,
  type ScriptPlainValue,
  type ScriptValueArg,
} from "./phrases";
import type { ScriptProblem, ScriptProblemData } from "./problems";
import type { ScriptList, ScriptPointer, ScriptRecord } from "./values";
import type { PropertyDef } from "./vocabulary";
import {
  scriptOwnerIs,
  scriptWordOf,
  scriptWordWrongTrait,
  type OwnerTest,
  type ScriptOwner,
} from "./words";

/** under, over, at least, at most, or exactly. */
export type ScriptCompare = "lt" | "gt" | "le" | "ge" | "eq";

/** How a check is turned round or spread over a list, whatever it asks. */
export type ScriptCheckMarks = {
  not?: true;
  /**
   * "all @doors are locked", "any @doors is open": the check made on each
   * thing the @variable holds, true for all or for any of them.
   */
  each?: "all" | "any";
  /** "all @doors are not locked": the "not" is for each one. */
  eachNot?: true;
};

/** The checks every game has. */
export type ScriptCoreCheck<Kind extends string = string> =
  /** A `@variable` against a number, words, or another variable. */
  | {
      kind: "variable";
      name: string;
      op: ScriptCompare;
      value: ScriptPlainValue;
    }
  /**
   * "@key is nothing": a @variable never set or cleared, or math or a
   * function's result that comes to nothing.
   */
  | { kind: "nothing"; left: ScriptValueArg<Kind> }
  /** Two values: math, or what a function gave back, on either side. */
  | {
      kind: "value";
      left: ScriptValueArg<Kind>;
      op: ScriptCompare;
      value: ScriptValueArg<Kind>;
    }
  /** `{trigger id} is in {Coin brick}`: the thing is in the family with this name. */
  | { kind: "in_family"; id: string; family: string }
  /** `{Baker} is in @found`: the thing is one of the things the @variable holds. */
  | { kind: "in_list"; id: string; list: string }
  /**
   * `"Feb" is in @months`, `@guard is in {Ghosts}`: a value is one of a
   * list's, or one of a family.
   */
  | {
      kind: "value_in";
      left: ScriptValueArg<Kind>;
      list: ScriptValueArg<Kind>;
    }
  /** `@months is empty`: nothing, no words (""), or a list with none. */
  | { kind: "empty"; left: ScriptValueArg<Kind> }
  /** 0 to 1. */
  | { kind: "chance"; chance: number };

/** A check of a game's own: what it is, and whatever else it needs to say. */
export type ScriptGameCheck = { kind: string };

/** One check, without "and" or "or". */
export type ScriptConditionAtom<
  Game extends ScriptGameCheck = ScriptGameCheck,
  Kind extends string = string,
> = ScriptCheckMarks & (ScriptCoreCheck<Kind> | Game);

const CORE_CHECK_KINDS: ReadonlySet<string> = new Set([
  "variable",
  "nothing",
  "value",
  "in_family",
  "in_list",
  "value_in",
  "empty",
  "chance",
]);

/** A check as one of the language's own, or undefined for one of a game's. */
export function scriptCoreCheck(
  atom: ScriptConditionAtom,
): (ScriptCheckMarks & ScriptCoreCheck) | undefined {
  return CORE_CHECK_KINDS.has(atom.kind)
    ? (atom as ScriptCheckMarks & ScriptCoreCheck)
    : undefined;
}

/** Its parts, all of which ("and") or any of which ("or") must be true. */
export type ScriptCondition<
  Atom extends ScriptCheckMarks = ScriptConditionAtom,
> = {
  join: "and" | "or";
  atoms: Atom[];
  /** Boolean grouping refers to the flat atoms by source-order index. */
  expression?: ScriptConditionExpression;
};

export type ScriptConditionExpression =
  | { kind: "atom"; index: number }
  | { kind: "not"; child: ScriptConditionExpression }
  | { kind: "and" | "or"; parts: ScriptConditionExpression[] };

/** Evaluate grouping lazily; a skipped atom is never passed to holds. */
export function scriptConditionValue<Atom extends ScriptCheckMarks>(
  condition: ScriptCondition<Atom>,
  holds: (atom: Atom, index: number) => boolean,
): boolean {
  const read = (node: ScriptConditionExpression): boolean => {
    if (node.kind === "atom")
      return holds(condition.atoms[node.index]!, node.index);
    if (node.kind === "not") return !read(node.child);
    return node.kind === "and" ? node.parts.every(read) : node.parts.some(read);
  };
  return condition.expression
    ? read(condition.expression)
    : condition.join === "and"
      ? condition.atoms.every(holds)
      : condition.atoms.some(holds);
}

/** The words after "is" that compare, longest first. */
export const SCRIPT_COMPARES: readonly {
  words: readonly string[];
  op: ScriptCompare;
}[] = [
  { words: ["less", "than"], op: "lt" },
  { words: ["more", "than"], op: "gt" },
  { words: ["at", "least"], op: "ge" },
  { words: ["at", "most"], op: "le" },
  { words: ["under"], op: "lt" },
  { words: ["below"], op: "lt" },
  { words: ["over"], op: "gt" },
  { words: ["above"], op: "gt" },
];

/**
 * One of the things an `if` can ask, for a word list and a help page. With
 * `patterns`, its words alone say it, and the reader reads it from them;
 * without, it is listed only, and read as a property's value, by the
 * language, or by the game's own code (its `checks` hooks).
 */
export type CheckDef = {
  /** Its name; a check read from its patterns gives `{ kind: id }`. */
  id: string;
  /** What clicking it in a word list adds. */
  example: string;
  /** One line for a word list and a help page. */
  help: string;
  /** Who can ask it, as a word's `owners` says who can say it. Absent: everyone. */
  owners?: Readonly<Record<string, readonly string[]>>;
  /** Owners it is never offered to, as a word's `hiddenFrom`. */
  hiddenFrom?: readonly OwnerTest[];
  /**
   * The ways to write it: "I am docked", "{id} is full". `{id}` is a
   * thing's ID, kept as the check's `id`; an entity's ID (`{Dock}`) is
   * that entity. A "not" after its "is", "am" or "are" turns it round.
   */
  patterns?: readonly string[];
  /** The ways to write its opposite: "I am undocked", "{id} is empty". */
  opposite?: readonly string[];
  /** What else the check says, besides its kind and the ID written. */
  gives?: Readonly<Record<string, string | number | boolean>>;
  /**
   * The code of the message for an owner who can't ask it. Absent:
   * "check.wrong-owner".
   */
  message?: string;
};

/** What a check hook says is wrong: one of the vocabulary's messages. */
export type CheckHookProblem = { code: string; data?: ScriptProblemData };

/** One check as a hook sees it. */
export type CheckHookLine = {
  splat: SplatScript;
  /**
   * The check's tokens: without a "not" in front, an entity's ID as its
   * plain word ("hero" for `{Hero}`), and a @variable that stands for a
   * thing ("@door is locked") as that thing's ID.
   */
  tokens: readonly PhraseToken[];
  owner: ScriptOwner;
};

/**
 * Where a game's own code joins in as a check is read: checks too
 * irregular for patterns (how near two things are, what someone carries).
 */
export type CheckHooks = {
  /** Before the language's own checks: a slip only the game can name. */
  lead?(line: CheckHookLine): CheckHookProblem | undefined;
  /**
   * A check the language doesn't read. The game's own: what it asks
   * (`flip` when it was written as its opposite, "is off" for "is on"),
   * why it can't be read, or undefined when it isn't one of the game's.
   */
  check?(
    line: CheckHookLine,
  ):
    | { atom: ScriptGameCheck; flip?: boolean }
    | { error: CheckHookProblem }
    | undefined;
};

type Read = { atom: ScriptConditionAtom } | { error: CheckHookProblem };

type PatternPart =
  | { type: "word"; value: string }
  | { type: "id" }
  | { type: "entity"; word: string };

type CheckPattern = {
  check: CheckDef;
  parts: readonly PatternPart[];
  /** It says the check's opposite. */
  opposite: boolean;
};

type CheckTables = {
  /** The plain word an entity's ID reads as in a check, by the ID's key. */
  entityWords: ReadonlyMap<string, string>;
  /** The entities a later check on a line can call "they", by their words. */
  they: ReadonlySet<string>;
  properties: ReadonlyMap<string, PropertyDef>;
  units: ReadonlySet<string>;
  /** Words after "is" that check a thing, and a word each needs on the line. */
  thingWords: ReadonlyMap<string, string | undefined>;
  patterns: readonly CheckPattern[];
};

/** A check's tokens come with "the" left out, so a pattern's is too. */
const SKIPPED = new Set(["the"]);

function tablesOf(splat: SplatScript): CheckTables {
  return splat.kept("conditions", () => {
    const { vocabulary } = splat;
    const entities = vocabulary.entities ?? [];
    const entityWords = new Map(
      entities.flatMap((entity) =>
        entity.word === undefined
          ? []
          : [[scriptIdKey(entity.id), entity.word] as const],
      ),
    );
    const part = (written: string): PatternPart[] => {
      if (SKIPPED.has(written.toLowerCase())) return [];
      const braces = /^\{(.+)\}$/.exec(written);
      if (!braces) return [{ type: "word", value: written.toLowerCase() }];
      if (braces[1] === "id") return [{ type: "id" }];
      const word = entityWords.get(scriptIdKey(braces[1]));
      return word === undefined
        ? [{ type: "word", value: written.toLowerCase() }]
        : [{ type: "entity", word }];
    };
    const compiled = (check: CheckDef, opposite: boolean) =>
      (opposite ? (check.opposite ?? []) : (check.patterns ?? [])).map(
        (pattern): CheckPattern => ({
          check,
          parts: pattern.trim().split(/\s+/).flatMap(part),
          opposite,
        }),
      );
    return {
      entityWords,
      they: new Set(
        entities.flatMap((entity) =>
          entity.they && entity.word !== undefined ? [entity.word] : [],
        ),
      ),
      properties: new Map(
        (vocabulary.properties ?? []).map((property) => [
          property.key,
          property,
        ]),
      ),
      units: new Set(vocabulary.checkUnits ?? ["percent", "%"]),
      thingWords: new Map<string, string | undefined>([
        ["in", undefined],
        ...(vocabulary.checkThingWords ?? []).map(
          (word) =>
            (typeof word === "string"
              ? [word, undefined]
              : [word.word, word.needs]) as [string, string | undefined],
        ),
      ]),
      patterns: (vocabulary.checks ?? []).flatMap((check) => [
        ...compiled(check, false),
        ...compiled(check, true),
      ]),
    };
  });
}

/** A number at `index`, and its unit if one follows, filling the rest of the tokens. */
export function scriptCheckNumberToEnd(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
  index: number,
): number | null {
  const token = tokens[index];
  if (token?.type !== "number") return null;
  const unit = wordAt(tokens, index + 1);
  const end =
    unit !== undefined && tablesOf(splat).units.has(unit)
      ? index + 2
      : index + 1;
  return end === tokens.length ? token.value : null;
}

/** The compare words at `at` ("at least"), or undefined. */
export function scriptCompareAt(
  tokens: readonly PhraseToken[],
  at: number,
): (typeof SCRIPT_COMPARES)[number] | undefined {
  return SCRIPT_COMPARES.find((compare) =>
    compare.words.every((word, index) => wordAt(tokens, at + index) === word),
  );
}

/**
 * "@door is locked", "all @doors are locked", "any @doors is near me": the
 * line with the @variable as a thing's ID, "are" as "is", and the "all" or
 * "any" taken off. Undefined when it isn't one.
 */
function variableThingLead(
  t: CheckTables,
  rest: readonly PhraseToken[],
): { rest: readonly PhraseToken[]; each?: "all" | "any" } | undefined {
  const quantifier = wordAt(rest, 0);
  const each =
    quantifier === "all" || quantifier === "any" ? quantifier : undefined;
  const at = each ? 1 : 0;
  const who = rest[at];
  const verb = wordAt(rest, at + 1);
  const next = wordAt(rest, at + 2);
  const what = next === "not" ? wordAt(rest, at + 3) : next;
  if (
    who?.type !== "variable" ||
    readTheirVariable(who.value) ||
    readPropertyVariable(who.value) ||
    readTriggerVariable(who.value) !== undefined ||
    (verb !== "is" && verb !== "are") ||
    what === undefined ||
    !t.thingWords.has(what)
  )
    return undefined;
  // "@far is within 5" compares a number; "@guard is within 5 blocks of
  // me" is how near a thing is: the word that tells them apart.
  const needs = t.thingWords.get(what);
  if (
    needs !== undefined &&
    !rest.some((_token, index) => index > at && wordAt(rest, index) === needs)
  )
    return undefined;
  const id = { ...who, type: "id", value: scriptVariableId(who.value) };
  const is = { ...rest[at + 1], type: "word", value: "is" };
  return {
    rest: [id, is, ...rest.slice(at + 2)] as PhraseToken[],
    ...(each ? { each } : {}),
  };
}

/**
 * A check on a list: `"Feb" is in @months`, `3 is not in @numbers`, `@x +
 * 1 is in @numbers`, `@months is empty`. A @variable's "is in" was read
 * already, as a thing's check is (variableThingLead). Undefined when the
 * tokens aren't one.
 */
function readListCheck(
  rest: readonly PhraseToken[],
):
  | { atom: ScriptConditionAtom; not?: true }
  | { error: CheckHookProblem }
  | undefined {
  const lead = rest[0];
  const left: ScriptValueArg | undefined =
    lead?.type === "text"
      ? lead.value
      : lead?.type === "number" && !lead.percent
        ? lead.value
        : lead?.type === "variable" && !readPropertyVariable(lead.value)
          ? { variable: lead.value }
          : lead?.type === "math"
            ? lead.value
            : lead?.type === "result"
              ? { result: lead.value }
              : undefined;
  if (left === undefined || wordAt(rest, 1) !== "is") return undefined;
  let at = 2;
  const not = wordAt(rest, at) === "not";
  if (not) at += 1;
  const turned = not ? { not: true as const } : {};
  if (wordAt(rest, at) === "empty" && rest.length === at + 1)
    return { atom: { kind: "empty", left }, ...turned };
  if (wordAt(rest, at) !== "in") return undefined;
  const group = rest[at + 1];
  if (
    (group?.type !== "variable" && group?.type !== "id") ||
    rest.length !== at + 2
  )
    return { error: { code: "check.which-list" } };
  return {
    atom: {
      kind: "value_in",
      left,
      list:
        group.type === "variable"
          ? { variable: group.value }
          : { id: group.value },
    },
    ...turned,
  };
}

/** A value as a check's own words can write it: never a list, a record or a pointer. */
type WrittenValue = Exclude<
  ScriptValueArg,
  ScriptPointer | ScriptList | ScriptRecord
>;

/** A token as a value a check compares against, or undefined. */
function tokenValue(token: PhraseToken): WrittenValue | undefined {
  return token.type === "number"
    ? token.value
    : token.type === "id"
      ? { id: token.value }
      : token.type === "word"
        ? SCRIPT_VALUE_WORDS.get(token.value)
        : token.type === "text"
          ? token.value
          : token.type === "variable"
            ? { variable: token.value }
            : token.type === "math"
              ? token.value
              : token.type === "result"
                ? { result: token.value }
                : undefined;
}

/**
 * A check that starts with a value: "@answer is yes", "@count is at least
 * 3", "@a isn't @b", "@a + 1 equals @b * 2", "my health is under 50", and
 * what a function gave back. `flip` when a "not" after "is" turns it round.
 */
function readValueCheck(
  splat: SplatScript,
  t: CheckTables,
  rest: readonly PhraseToken[],
  lead: PhraseToken,
  owner: ScriptOwner,
): { atom: ScriptConditionAtom; flip: boolean } | { error: CheckHookProblem } {
  const variableShown = (name: string) => scriptVariableShown(splat, name);
  const wrong = (code: string, data?: ScriptProblemData) => ({
    error: { code, ...(data ? { data } : {}) },
  });
  const shown =
    lead.type === "variable"
      ? variableShown(lead.value)
      : lead.type === "math"
        ? scriptMathShown(lead.value, variableShown)
        : "the function";
  const example = lead.type === "variable" ? shown : "@count";
  const read =
    lead.type === "variable" ? readPropertyVariable(lead.value) : undefined;
  const property = read ? t.properties.get(read.property) : undefined;
  const checked = property?.check;
  let flip = false;
  const done = (atom: ScriptConditionAtom) => ({ atom, flip });
  // "if @door_open" alone: "if @door_open is yes".
  if (rest.length === 1 && lead.type === "variable" && !read)
    return done({ kind: "variable", name: lead.value, op: "eq", value: true });
  // "if contains @answer, "lamp"" alone: what the function gave back is yes.
  if (rest.length === 1 && lead.type === "result")
    return done({
      kind: "value",
      left: { result: lead.value },
      op: "eq",
      value: true,
    });
  const operator = rest[1];
  if (operator?.type !== "word" || !operator.comparison)
    return wrong("check.comparison-operator");
  // The legacy-shaped word tokens share the original symbol's full span.
  // Consume that span only: "== over" cannot become a greater-than check.
  let at = 1;
  while (
    at < rest.length &&
    rest[at]!.start === operator.start &&
    rest[at]!.end === operator.end
  )
    at += 1;
  const op: ScriptCompare = (
    {
      "==": "eq",
      "!=": "eq",
      "<": "lt",
      "<=": "le",
      ">": "gt",
      ">=": "ge",
    } as const
  )[operator.comparison];
  flip = operator.comparison === "!=";
  const token = rest[at];
  // What a rule the game starts brings: "trigger power-up is speed boost"
  // or "is a speed boost", without quotes, like a setting's words. Words
  // in quotes and @variables are checked as usual, below.
  const brought =
    lead.type === "variable" ? triggerValueOf(splat, lead.value) : undefined;
  if (brought?.choices && lead.type === "variable") {
    const after = rest.slice(at);
    const skip =
      after.length > 1 &&
      (wordAt(after, 0) === "a" || wordAt(after, 0) === "an")
        ? 1
        : 0;
    const bare = after.slice(skip);
    const said = bare.every((each) => each.type === "word")
      ? bare.map((each) => (each as { value: string }).value).join(" ")
      : undefined;
    const { choices } = brought;
    if (op !== "eq")
      return wrong("check.words-need-is", { shown, choice: choices[0] ?? "" });
    if (said !== undefined && said !== "" && said !== "nothing") {
      if (!choices.includes(said))
        return wrong("check.choices", {
          shown,
          choices: scriptOrList(choices),
        });
      return done({
        kind: "value",
        left: { variable: lead.value },
        op,
        value: said,
      });
    }
  }
  // A property that holds one of a word's choices: "my weapon is lobbed
  // shot", "my look is dark", "my weapon is "Ninja star"", or another value.
  if (
    lead.type === "variable" &&
    checked?.choicesOf !== undefined &&
    !(checked.numberFor ?? []).some((test) => scriptOwnerIs(owner, test))
  ) {
    const choices = scriptChoicesFor(
      splat,
      scriptWordOf(splat, checked.choicesOf),
      owner,
    );
    const listed = { shown, choices: scriptOrList(choices) };
    const said = rest
      .slice(at)
      .map((each) => (each.type === "word" ? each.value : "\0"))
      .join(" ");
    const named =
      token?.type === "word" && rest.length > at
        ? said
        : rest.length === at + 1
          ? token
          : undefined;
    if (
      named === undefined ||
      (typeof named === "string" && !choices.includes(named))
    )
      return wrong(checked.choicesMessage ?? "check.choices", listed);
    if (op !== "eq")
      return wrong("check.words-need-is", { shown, choice: choices[0] ?? "" });
    const value = typeof named === "string" ? named : tokenValue(named);
    if (value === undefined) return wrong("check.choices", listed);
    return done({ kind: "value", left: { variable: lead.value }, op, value });
  }
  const against = read
    ? wrong("check.against-number", {
        shown,
        example:
          checked?.example ?? (property?.to === undefined ? "> 1" : "< 5"),
      })
    : wrong("check.against-value", { shown, example });
  // A property's number can say its unit: "is under 5 blocks", "is over
  // 50%".
  const unit =
    read !== undefined &&
    token?.type === "number" &&
    t.units.has(wordAt(rest, at + 1) ?? "")
      ? 1
      : 0;
  if (!token || rest.length !== at + 1 + unit) return against;
  const rightRead =
    token.type === "variable" ? readPropertyVariable(token.value) : undefined;
  if (token.type === "number" && token.percent && !checked?.percent)
    return against;
  if (
    lead.type === "number" &&
    lead.percent &&
    !(rightRead && t.properties.get(rightRead.property)?.check?.percent)
  )
    return against;
  const left = tokenValue(lead);
  if (left === undefined) return against;
  if (
    op !== "eq" &&
    (typeof left === "string" ||
      typeof left === "boolean" ||
      left === null ||
      (!isScriptValueAsIs(left) && "id" in left))
  )
    return wrong("check.against-number", { shown, example: "==" });
  // "@key is nothing": never set, or cleared.
  if (wordAt(rest, at) === "nothing" && rest.length === at + 1 && !read) {
    if (op !== "eq") return wrong("check.nothing-needs-is", { example });
    return done({ kind: "nothing", left });
  }
  const valueWord =
    token.type === "word" ? SCRIPT_VALUE_WORDS.get(token.value) : undefined;
  const value: WrittenValue | undefined =
    typeof valueWord === "boolean" && !read
      ? valueWord
      : token.type === "number" && (!token.percent || checked?.percent)
        ? token.value
        : // "@boss is {Slimy}": the same thing.
          token.type === "id" && !read
          ? { id: token.value }
          : tokenValue(token);
  if (value === undefined) return against;
  if (!isScriptValueAsIs(value) && "id" in value && op !== "eq")
    return wrong("check.things-need-is", { example, id: value.id });
  if (typeof value === "boolean" && op !== "eq")
    return wrong("check.yes-no-needs-is", { example });
  if (typeof value === "string" && op !== "eq")
    return wrong("check.words-only-is", { example });
  if (
    lead.type === "variable" &&
    (isScriptValueAsIs(value) || "variable" in value)
  )
    return done({ kind: "variable", name: lead.value, op, value });
  return done({ kind: "value", left, op, value });
}

/** One of the vocabulary's checks whose words the tokens are, or undefined. */
function readPatternCheck(
  splat: SplatScript,
  t: CheckTables,
  rest: readonly PhraseToken[],
  owner: ScriptOwner,
):
  | { atom: ScriptGameCheck; flip: boolean }
  | { error: CheckHookProblem }
  | undefined {
  // A "not" after "is", "am" or "are" turns the check round.
  const notAt = rest.findIndex(
    (token, index) =>
      index > 0 &&
      token.type === "word" &&
      token.value === "not" &&
      ["is", "am", "are"].includes(wordAt(rest, index - 1) ?? ""),
  );
  const tokens = notAt < 0 ? rest : rest.filter((_token, at) => at !== notAt);
  for (const pattern of t.patterns) {
    if (pattern.parts.length !== tokens.length) continue;
    let id: string | undefined;
    const fits = pattern.parts.every((part, index) => {
      const token = tokens[index];
      if (part.type === "id") {
        if (token.type !== "id") return false;
        id = token.value;
        return true;
      }
      return (
        token.type === "word" &&
        token.value === (part.type === "word" ? part.value : part.word)
      );
    });
    if (!fits) continue;
    const { check } = pattern;
    const trait = scriptWordWrongTrait(splat, check, owner);
    if (trait)
      return {
        error: {
          code: check.message ?? "check.wrong-owner",
          data: {
            example: check.example,
            allowed: scriptOrList(
              (check.owners?.[trait.key] ?? []).map(
                (value) => trait.values[value]?.name ?? trait.other ?? value,
              ),
            ),
          },
        },
      };
    return {
      atom: {
        kind: check.id,
        ...check.gives,
        ...(id === undefined ? {} : { id }),
      },
      flip: pattern.opposite !== notAt >= 0,
    };
  }
  return undefined;
}

/** "a 1 in 3 chance", "a 30% chance": 0 to 1, or undefined when it isn't one. */
function readChance(rest: readonly PhraseToken[]): number | undefined {
  const first = wordAt(rest, 0);
  const chanceAt = first === "a" || first === "an" ? 1 : 0;
  const amount = rest[chanceAt];
  if (amount?.type !== "number") return undefined;
  const out = rest[chanceAt + 2];
  if (
    wordAt(rest, chanceAt + 1) === "in" &&
    out?.type === "number" &&
    rest.length === chanceAt + 4
  ) {
    if (out.value > 0 && amount.value >= 0)
      return Math.min(1, amount.value / out.value);
  }
  const unit = wordAt(rest, chanceAt + 1);
  const percentEnd =
    amount.percent || unit === "percent" || unit === "%"
      ? amount.percent
        ? chanceAt + 2
        : chanceAt + 3
      : -1;
  return percentEnd === rest.length && amount.value >= 0
    ? Math.min(1, amount.value / 100)
    : undefined;
}

/** One check, without "and" or "or": "@count is at least 3". */
function readAtom(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
  owner: ScriptOwner,
): Read {
  const t = tablesOf(splat);
  // A symbolic comparison treats both sides as values, including entity IDs.
  // Predicate matching below may give an entity its vocabulary word instead.
  const operator = tokens[1];
  if (tokens[0] && operator?.type === "word" && operator.comparison) {
    const read = readValueCheck(splat, t, tokens, tokens[0], owner);
    return "error" in read
      ? read
      : {
          atom: { ...read.atom, ...(read.flip ? { not: true as const } : {}) },
        };
  }
  // An entity's ID reads as its plain word: "the {Hero} is near" as "the
  // hero is near" did.
  let rest: readonly PhraseToken[] = tokens.map((token) => {
    const word =
      token.type === "id"
        ? t.entityWords.get(scriptIdKey(token.value))
        : undefined;
    return word === undefined
      ? token
      : ({ ...token, type: "word", value: word } as PhraseToken);
  });
  let not = false;
  if (wordAt(rest, 0) === "not") {
    not = true;
    rest = rest.slice(1);
  }
  // "@door is locked", "all @doors are locked", "any @doors is near me":
  // what a @variable points at, checked as a thing is.
  let each: "all" | "any" | undefined;
  const thingLead = variableThingLead(t, rest);
  if (thingLead) {
    each = thingLead.each;
    rest = thingLead.rest;
  }
  // "not all @doors are locked" is about the list; "all @doors are not
  // locked", each door.
  const outerNot = not;
  const done = (atom: ScriptConditionAtom, flip?: boolean): Read => {
    if (flip) not = !not;
    const inner = each !== undefined && not !== outerNot;
    return {
      atom: {
        ...atom,
        ...((each ? outerNot : not) ? { not: true as const } : {}),
        ...(each ? { each } : {}),
        ...(inner ? { eachNot: true as const } : {}),
      },
    };
  };
  const hooks = splat.vocabulary.hooks?.checks;
  const line: CheckHookLine = { splat, tokens: rest, owner };

  const slip = hooks?.lead?.(line);
  if (slip) return { error: slip };

  // "@x is in @months", ""Feb" is not in @months", "@ghost is in {Ghosts}",
  // and "@months is empty".
  const listCheck = readListCheck(rest);
  if (listCheck) {
    if ("error" in listCheck) return listCheck;
    return done(listCheck.atom, listCheck.not);
  }

  const lead = rest[0];
  if (
    lead?.type === "variable" ||
    lead?.type === "math" ||
    lead?.type === "result"
  ) {
    const read = readValueCheck(splat, t, rest, lead, owner);
    return "error" in read ? read : done(read.atom, read.flip);
  }

  // "{trigger id} is in {Coin brick}": what family it's in. "{Baker} is in
  // @found": one of the things a @variable holds.
  if (lead?.type === "id" && wordAt(rest, 1) === "is") {
    const turned = wordAt(rest, 2) === "not";
    const at = turned ? 3 : 2;
    if (wordAt(rest, at) === "in") {
      const group = rest[at + 1];
      if (
        (group?.type !== "id" && group?.type !== "variable") ||
        rest.length !== at + 2
      )
        return {
          error: { code: "check.which-family", data: { id: lead.value } },
        };
      return done(
        group.type === "id"
          ? { kind: "in_family", id: lead.value, family: group.value }
          : { kind: "in_list", id: lead.value, list: group.value },
        turned,
      );
    }
  }

  // The game's own checks: by its code, then by its words.
  const own = hooks?.check?.(line) ?? readPatternCheck(splat, t, rest, owner);
  if (own) return "error" in own ? own : done(own.atom, own.flip);

  // "a 1 in 3 chance", "a 30% chance".
  if (wordAt(rest, rest.length - 1) === "chance") {
    const chance = readChance(rest);
    return chance === undefined
      ? { error: { code: "check.chance" } }
      : done({ kind: "chance", chance });
  }

  if (rest.some((token) => token.type === "word" && token.value === "equals"))
    return { error: { code: "check.equals-elsewhere" } };
  return { error: { code: "check.not-understood" } };
}

/**
 * Reads the check after `if` or `else if` (`tokens`, with "the" already
 * left out), or reports why it can't.
 */
export function readScriptCondition(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
  line: LineText & { number: number },
  owner: ScriptOwner,
  problems: ScriptProblem[],
): ScriptCondition | null {
  const report = ({ code, data }: CheckHookProblem) => {
    problems.push({
      line: line.number,
      start: line.start,
      end: line.end,
      severity: "error",
      code,
      ...(data ? { data } : {}),
      message: splat.message(code, data),
    });
    return null;
  };
  if (tokens.length === 0) return report({ code: "check.empty" });
  const t = tablesOf(splat);
  let named: string | undefined;
  const atoms: ScriptConditionAtom[] = [];
  let failed: CheckHookProblem | undefined;
  const atom = (
    part: readonly PhraseToken[],
  ): Extract<ScriptConditionExpression, { kind: "atom" }> => {
    const subject = named;
    const they =
      subject !== undefined && wordAt(part, 0) === "they"
        ? part.map((token, index) =>
            token.type !== "word"
              ? token
              : {
                  ...token,
                  value:
                    index === 0
                      ? subject
                      : index === 1 && token.value === "have"
                        ? "has"
                        : index === 1 && token.value === "are"
                          ? "is"
                          : token.value,
                },
          )
        : part;
    for (const token of part) {
      const word =
        token.type === "word"
          ? token.value
          : token.type === "id"
            ? t.entityWords.get(scriptIdKey(token.value))
            : undefined;
      if (named === undefined && word !== undefined && t.they.has(word))
        named = word;
    }
    const read = readAtom(splat, they, owner);
    if ("error" in read) {
      failed ??= read.error;
      return { kind: "atom", index: 0 };
    }
    const index = atoms.length;
    atoms.push(read.atom);
    return { kind: "atom", index };
  };
  const split = (input: readonly PhraseToken[], join: "and" | "or") => {
    const parts: PhraseToken[][] = [[]];
    for (const token of input) {
      if (wordAt([token], 0) === join) parts.push([]);
      else parts.at(-1)!.push(token);
    }
    if (parts.some((part) => part.length === 0))
      failed ??= { code: "check.missing-part", data: { join } };
    return parts;
  };
  let grouped = false;
  const readNot = (
    input: readonly PhraseToken[],
  ): ScriptConditionExpression => {
    let from = 0;
    while (wordAt(input, from) === "not") from += 1;
    const rest = input.slice(from);
    const first = rest[0];
    if (rest.length === 1 && first?.type === "group" && first.condition) {
      grouped = true;
      const inside = readOr(first.tokens as PhraseToken[]);
      return from % 2 ? { kind: "not", child: inside } : inside;
    }
    const result = atom(rest);
    if (from % 2 && !failed) {
      const item = atoms[result.index]!;
      if (item.not) delete item.not;
      else item.not = true;
    }
    return result;
  };
  const readAnd = (
    input: readonly PhraseToken[],
  ): ScriptConditionExpression => {
    const parts = split(input, "and").map(readNot);
    return parts.length === 1 ? parts[0]! : { kind: "and", parts };
  };
  const readOr = (input: readonly PhraseToken[]): ScriptConditionExpression => {
    const parts = split(input, "or").map(readAnd);
    return parts.length === 1 ? parts[0]! : { kind: "or", parts };
  };
  const expression = readOr(tokens);
  if (failed) return report(failed);
  const joins = new Set(
    tokens.flatMap((token) =>
      token.type === "word" && (token.value === "and" || token.value === "or")
        ? [token.value]
        : [],
    ),
  );
  const join = joins.has("or") ? "or" : "and";
  return { join, atoms, ...(grouped || joins.size > 1 ? { expression } : {}) };
}

/** The checks of the vocabulary's an owner is offered, in the order given. */
export function scriptChecksFor(
  splat: SplatScript,
  owner: ScriptOwner,
): CheckDef[] {
  return (splat.vocabulary.checks ?? []).filter(
    (check) =>
      scriptWordWrongTrait(splat, check, owner) === undefined &&
      !(check.hiddenFrom ?? []).some((test) => scriptOwnerIs(owner, test)),
  );
}
