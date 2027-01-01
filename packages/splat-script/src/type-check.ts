/**
 * The types of @variables, worked out before the game runs: what each
 * line that sets a @variable puts in it, across every script in the game,
 * and the one type each @variable settles on. From them come the notes
 * types give: a line that sets another type, a list used without "all",
 * a step on a thing that can't do it.
 *
 * The types themselves are types.ts; the values a running script holds
 * are values.ts.
 */
import type {
  ParsedScript,
  ScriptCommand,
  ScriptOwnWord,
  ScriptStatement,
} from "./ast";
import {
  scriptBuiltinOf,
  scriptBuiltinType,
  scriptBuiltinWants,
  scriptBuiltinWritten,
} from "./builtins";
import { scriptEntityOf } from "./check/names";
import { type ScriptCondition, scriptCoreCheck } from "./conditions";
import { SCRIPT_TEST_RULES } from "./core-words";
import type { ScriptFileRead } from "./files";
import { SCRIPT_ME_ID, scriptIdKey, variableOfScriptId } from "./ids";
import type { SplatScript } from "./language";
import {
  commentStart,
  scriptLongQuotes,
  scriptMaskedSource,
  SCRIPT_WRITTEN_MARK,
  readPropertyVariable,
  readTheirVariable,
  readMessageVariable,
  SHARED_VARIABLE,
  SENDER_ID_KEY,
  MESSAGE_TARGET_KEY,
  SIBLINGS_ID_KEY,
} from "./lexer";
import { isScriptMath, type ScriptMath, scriptMathVariables } from "./math";
import { readPathVariable } from "./paths";
import { scriptListOfNames, type ScriptValueArg } from "./phrases";
import { type ScriptProblem, type ScriptSaid, scriptSaid } from "./problems";
import type { ScriptIds, ScriptOwnVariable } from "./reading";
import {
  isScriptListType,
  isThingListType,
  joinScriptTypes,
  SCRIPT_THING,
  scriptItemType,
  scriptListTypeOf,
  scriptTypeFits,
  scriptTypeName,
  scriptTypePointer,
  type ScriptType,
} from "./types";
import { isScriptRecord } from "./values";
import { type ScriptOwner, scriptOwnerThing, scriptWordOf } from "./words";

/**
 * What a line puts in a @variable: a type; another @variable's; one value
 * of another @variable's list (`item 2 of @months`); or a list of another
 * @variable's values (`add @month to @picked`). The last three are worked
 * out once every line is known.
 */
export type ScriptSetType =
  ScriptType | { variable: string } | { itemOf: string } | { listOf: string };

/** Whether a set type waits on another @variable's. */
function isLaterType(
  type: ScriptSetType,
): type is { variable: string } | { itemOf: string } | { listOf: string } {
  return (
    typeof type === "object" &&
    ("variable" in type || "itemOf" in type || "listOf" in type)
  );
}

/** A set type, once the @variables it waits on are known. */
function laterType(
  type: ScriptSetType,
  known: (name: string) => ScriptType | undefined,
): ScriptType | undefined {
  if (!isLaterType(type)) return type;
  if ("variable" in type) return known(type.variable);
  if ("itemOf" in type) return scriptItemType(known(type.itemOf));
  return scriptListTypeOf(known(type.listOf));
}

/** One value of a list a set type is: words for a list of words. */
function itemSetType(
  type: ScriptSetType | undefined,
): ScriptSetType | undefined {
  if (type === undefined) return undefined;
  if (typeof type === "object" && "variable" in type)
    return { itemOf: type.variable };
  if (isLaterType(type)) return undefined;
  return scriptItemType(type);
}

/** A list of a set type's values: a list of words for words. */
function listSetType(
  type: ScriptSetType | undefined,
): ScriptSetType | undefined {
  if (type === undefined) return undefined;
  if (typeof type === "object" && "variable" in type)
    return { listOf: type.variable };
  if (isLaterType(type)) return undefined;
  return scriptListTypeOf(type);
}

/** One line that sets a shared @variable. */
export type ScriptVariableSet = {
  /** The @variable's name, without the "@", in small letters. */
  name: string;
  type: ScriptSetType;
  line: number;
  /** A line that says what the @variable is for the whole game (see WordDef.declares). */
  declared?: true;
};

/** The lines of one script that set the game's shared @variables. */
export type ScriptTypeSource = {
  /** Who it is, as a note says it: "the game script", "{Baker}'s script". */
  where: string;
  /** Its text, so the script being read can be left out (what is read now stands for it). */
  source: string;
  sets: readonly ScriptVariableSet[];
};

/** Every script's lines that set shared @variables: ScriptReadContext.variableTypes. */
export type ScriptTypeIndex = readonly ScriptTypeSource[];

/** The type the script's owner is as a value (`{me}`), if it is a thing. */
function ownerType(
  splat: SplatScript,
  owner: ScriptOwner,
): ScriptSetType | undefined {
  const thing = scriptOwnerThing(splat, owner);
  return thing === undefined ? undefined : { pointer: thing };
}

/** The type an ID is as a value: `{Baker}` a character, `{Ghosts}` a list. */
function idType(
  splat: SplatScript,
  id: string,
  ids: ScriptIds | undefined,
  owner: ScriptOwner,
): ScriptSetType | undefined {
  const held = variableOfScriptId(id);
  if (held !== undefined) return { variable: held };
  if (id === SCRIPT_ME_ID) return ownerType(splat, owner);
  const key = scriptIdKey(id);
  if (key === "me") return ownerType(splat, owner);
  const entity = scriptEntityOf(splat, id);
  if (entity?.type) return entity.type;
  if (key === SENDER_ID_KEY || key === MESSAGE_TARGET_KEY)
    return { pointer: SCRIPT_THING };
  if (key === SIBLINGS_ID_KEY) return { list: SCRIPT_THING };
  const entry = ids?.get(key);
  if (!entry) return undefined;
  return (
    entry.type ??
    (entry.family ? { list: SCRIPT_THING } : { pointer: SCRIPT_THING })
  );
}

/**
 * What reading a script's values needs: the game's IDs, whose script it
 * is, what its functions give back, and which function each value a line
 * uses came from (`{ result }`).
 */
type TypeReading = {
  splat: SplatScript;
  ids: ScriptIds | undefined;
  owner: ScriptOwner;
  /** Each function's name and the type its `give back` hands back. */
  gives: ReadonlyMap<string, ScriptSetType>;
  /** The line's functions run for their values, by place: each one's name and values. */
  results: Map<number, { name: string; values: readonly ScriptValueArg[] }>;
};

/**
 * The type of a list written out (`"Jan", "Feb"`, `{Baker}, {Ghosts}`):
 * the list of what its values agree on. Undefined when they don't, or
 * can't be known.
 */
function writtenListType(
  values: readonly ScriptValueArg[],
  read: TypeReading,
  locals: ReadonlySet<string>,
): ScriptSetType | undefined {
  const types = values.map((value) => valueType(value, read, locals));
  let joined: ScriptType | undefined;
  for (const type of types) {
    if (type === undefined || isLaterType(type)) continue;
    const list = scriptListTypeOf(type);
    if (!list) return undefined;
    joined = joined ? joinScriptTypes(read.splat, joined, list) : list;
    if (!joined) return undefined;
  }
  if (joined) return joined;
  return listSetType(types.find((type) => type !== undefined));
}

/** The type a value puts in a @variable, if it can be known. */
function valueType(
  value: ScriptValueArg | undefined,
  read: TypeReading,
  locals: ReadonlySet<string>,
): ScriptSetType | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "number") return "number";
  if (typeof value === "string") return "words";
  if (typeof value === "boolean") return "yes_no";
  // A list written at the top of a script: words or numbers.
  if (Array.isArray(value)) {
    const first = value[0];
    return typeof first === "number"
      ? { list: "number" }
      : typeof first === "string"
        ? { list: "words" }
        : first === undefined
          ? undefined
          : isScriptRecord(first)
            ? { list: "record" }
            : { list: first.pointer };
  }
  if ("record" in value) return "record";
  if ("pointer" in value) return { pointer: value.pointer };
  if (isScriptMath(value)) return "number";
  if ("result" in value) {
    const called = read.results.get(value.result);
    if (called === undefined) return undefined;
    const id = scriptBuiltinOf(called.name);
    if (id === "list") return writtenListType(called.values, read, locals);
    // A list in square brackets can hold yes and no, and lists: there is no
    // kind of list for those, so it holds anything.
    if (id === "written_list") {
      const inside = called.values.map((each) => valueType(each, read, locals));
      return inside.some(
        (type) =>
          type === "yes_no" ||
          type === "mixed" ||
          (typeof type === "object" && "list" in type),
      )
        ? "mixed"
        : writtenListType(called.values, read, locals);
    }
    if (id === "written_record") return "record";
    if (id === "item")
      return itemSetType(valueType(called.values[1], read, locals));
    if (id === "random_one" && called.values.length === 1)
      return itemSetType(valueType(called.values[0], read, locals));
    return scriptBuiltinType(called.name) ?? read.gives.get(called.name);
  }
  if ("id" in value) return idType(read.splat, value.id, read.ids, read.owner);
  if ("variable" in value) {
    // "{Guard} @blocks": the type the Guard's own line gives it.
    const theirs = readTheirVariable(value.variable);
    if (theirs)
      return read.ids
        ?.get(scriptIdKey(theirs.id))
        ?.variables?.find((own) => own.name === theirs.name)?.type;
    const name = sharedName(value.variable, locals);
    return name === undefined ? undefined : { variable: name };
  }
  return undefined;
}

/**
 * The shared @variable a name in a script is, or undefined for one of its
 * own: a function's @values, a "repeat for" counter, one of the script's
 * own, someone else's (`{Guard} @x`), a property or a message's.
 */
function sharedName(
  name: string,
  locals: ReadonlySet<string>,
): string | undefined {
  // What a path comes to could be anything.
  if (readPathVariable(name)) return undefined;
  if (name.startsWith(SHARED_VARIABLE))
    return name.slice(SHARED_VARIABLE.length);
  if (
    locals.has(name) ||
    readTheirVariable(name) ||
    readPropertyVariable(name) ||
    readMessageVariable(name) !== undefined
  )
    return undefined;
  return name;
}

/** What one line puts in its @variable. */
function commandSet(
  command: ScriptCommand,
  read: TypeReading,
  locals: ReadonlySet<string>,
): ScriptVariableSet | undefined {
  const { args } = command;
  if (args.variable === undefined) return undefined;
  const path = readPathVariable(args.variable);
  if (path) {
    // "@people.Baker.met = yes": @people is a record. A place, "@months.2",
    // or one a @variable says, "@people.@who", could be in either kind.
    const held = sharedName(path.base, locals);
    return held !== undefined &&
      typeof path.steps[0] === "string" &&
      scriptWordOf(read.splat, command.word).sets
      ? { name: held, type: "record", line: command.line }
      : undefined;
  }
  const name = sharedName(args.variable, locals);
  if (name === undefined) return undefined;
  const word = scriptWordOf(read.splat, command.word);
  let type: ScriptSetType | undefined;
  switch (word.variableType) {
    case undefined:
      return undefined;
    case "value":
      // "@x is a list of words": an empty list that says its kind.
      type =
        args.listOf !== undefined
          ? { list: args.listOf }
          : args.file
            ? fileType(args.file)
            : valueType(args.value, read, locals);
      break;
    // "add "May" to @months": a list of what's added.
    case "list":
      type = listSetType(valueType(args.value, read, locals));
      break;
    case "answer": {
      // `with @answers`: one value of the list.
      if (args.answersFrom !== undefined) {
        type = itemSetType(
          valueType({ variable: args.answersFrom }, read, locals),
        );
        break;
      }
      // `with yes or no` is yes or no; quoted answers are words; both is
      // anything.
      const values = args.answerValues;
      type = !values
        ? "words"
        : values.every((value) => typeof value === "boolean")
          ? "yes_no"
          : "mixed";
      break;
    }
    default:
      type = word.variableType;
  }
  if (type === undefined) return undefined;
  return {
    name,
    type,
    line: command.line,
    ...(word.declares ? { declared: true as const } : {}),
  };
}

/** What a setting is that is read from a file. */
function fileType({ as }: ScriptFileRead): ScriptType {
  if (as === "lines") return { list: "words" };
  return as === "text" ? "words" : "mixed";
}

/** Each statement, and those inside it, with the @values it can see. */
function walkStatements(
  statements: readonly ScriptStatement[],
  locals: ReadonlySet<string>,
  visit: (statement: ScriptStatement, locals: ReadonlySet<string>) => void,
) {
  for (const statement of statements) {
    visit(statement, locals);
    if (statement.type === "if") {
      for (const branch of statement.branches)
        walkStatements(branch.body, locals, visit);
      if (statement.otherwise)
        walkStatements(statement.otherwise, locals, visit);
    } else if (statement.type === "repeat") {
      const own = [
        statement.counter?.name,
        statement.each?.name,
        statement.each?.index,
      ].filter((name): name is string => name !== undefined);
      const inner = own.length ? new Set([...locals, ...own]) : locals;
      walkStatements(statement.body, inner, visit);
    }
  }
}

/** The parts of a script, once read, that its types are worked out from. */
export type ScriptTypedParts = {
  setup: readonly ScriptCommand[];
  rules: ParsedScript["rules"];
  words: readonly ScriptOwnWord[];
  /** The functions it has from the scripts it shares with (see ScriptScopes). */
  sharedWords?: readonly ScriptOwnWord[];
};

/**
 * Every statement of a parsed script, with the @values each can see. A
 * line's functions run for their values come just before it: `results`
 * names them for it, and is emptied once a line has used them.
 */
function walkScript(
  parsed: ScriptTypedParts,
  own: ReadonlySet<string>,
  read: TypeReading,
  visit: (statement: ScriptStatement, locals: ReadonlySet<string>) => void,
) {
  const visitWithResults = (
    statement: ScriptStatement,
    locals: ReadonlySet<string>,
  ) => {
    if (statement.type === "call" && statement.result !== undefined) {
      // A built-in's values are checked (its results so far are known).
      if (scriptBuiltinOf(statement.name)) visit(statement, locals);
      read.results.set(statement.result, {
        name: statement.name,
        values: statement.values,
      });
      return;
    }
    visit(statement, locals);
    read.results.clear();
  };
  walkStatements(parsed.setup, own, visitWithResults);
  // What the five rules for testing make local is all five's.
  const tests = parsed.rules.flatMap((rule) =>
    SCRIPT_TEST_RULES.has(rule.event.word) ? (rule.locals ?? []) : [],
  );
  for (const rule of parsed.rules) {
    const locals = SCRIPT_TEST_RULES.has(rule.event.word)
      ? tests
      : (rule.locals ?? []);
    walkStatements(
      rule.body,
      locals.length ? new Set([...own, ...locals]) : own,
      visitWithResults,
    );
  }
  for (const word of parsed.words)
    walkStatements(
      word.body,
      new Set([...own, ...word.params, ...(word.locals ?? [])]),
      visitWithResults,
    );
}

/**
 * What each function gives back (its `give back` lines' type), by name:
 * the script's own and those it shares. A function whose lines give back
 * different types has none.
 */
function functionGives(
  splat: SplatScript,
  parsed: ScriptTypedParts,
  ids: ScriptIds | undefined,
  owner: ScriptOwner,
): Map<string, ScriptSetType> {
  const gives = new Map<string, ScriptSetType>();
  const read: TypeReading = { splat, ids, owner, gives, results: new Map() };
  for (const word of [...(parsed.sharedWords ?? []), ...parsed.words]) {
    let type: ScriptSetType | undefined;
    let mixed = false;
    const own = new Set([...word.params, ...(word.locals ?? [])]);
    walkStatements(word.body, own, (statement, locals) => {
      if (statement.type !== "return") return;
      const one = valueType(statement.value, read, locals);
      if (one === undefined) return;
      if (type !== undefined && JSON.stringify(type) !== JSON.stringify(one))
        mixed = true;
      type ??= one;
    });
    if (type !== undefined && !mixed) gives.set(word.name, type);
  }
  return gives;
}

/** A script's own @variables (see WordDef.own), which aren't the game's. */
function ownVariables(
  splat: SplatScript,
  parsed: Pick<ScriptTypedParts, "setup">,
  extra: Iterable<string>,
) {
  const own = new Set(extra);
  for (const command of parsed.setup)
    if (
      scriptWordOf(splat, command.word).own &&
      command.args.variable !== undefined
    )
      own.add(command.args.variable);
  return own;
}

/** How a script's values are read, ready to walk it. */
function readingOf(
  splat: SplatScript,
  parsed: ScriptTypedParts,
  ids: ScriptIds | undefined,
  owner: ScriptOwner,
): TypeReading {
  return {
    splat,
    ids,
    owner,
    gives: functionGives(splat, parsed, ids, owner),
    results: new Map(),
  };
}

/**
 * The lines of a parsed script that set the game's shared @variables, and
 * what each puts there. `ownNames` are @variables it has of its own beyond
 * its own lines' (its family's).
 */
export function scriptVariableSets(
  splat: SplatScript,
  parsed: ScriptTypedParts,
  owner: ScriptOwner,
  ids?: ScriptIds,
  ownNames: Iterable<string> = [],
): ScriptVariableSet[] {
  const sets: ScriptVariableSet[] = [];
  const read = readingOf(splat, parsed, ids, owner);
  walkScript(
    parsed,
    ownVariables(splat, parsed, ownNames),
    read,
    (statement, locals) => {
      if (statement.type !== "command") return;
      const set = commandSet(statement, read, locals);
      if (set) sets.push(set);
    },
  );
  return sets;
}

/** A line that sets a @variable, and where it is. */
type PlacedSet = ScriptVariableSet & { where: string; here: boolean };

/** What each @variable settled on, and the lines that set it. */
export type ScriptSettledTypes = ReadonlyMap<
  string,
  { type?: ScriptType; sets: readonly (PlacedSet & { type: ScriptType })[] }
>;

/**
 * Every shared @variable's type: the one its declaring line says, or the
 * one every line that sets it agrees on. Lines that set another
 * @variable's value take that one's type, once it's known. A @variable
 * whose lines can't agree has no type.
 */
export function settleScriptTypes(
  splat: SplatScript,
  index: ScriptTypeIndex,
  here: readonly ScriptVariableSet[],
  editing?: string,
): ScriptSettledTypes {
  const placed: PlacedSet[] = [
    ...index
      .filter((script) => editing === undefined || script.source !== editing)
      .flatMap((script) =>
        script.sets.map((set) => ({
          ...set,
          where: script.where,
          here: false,
        })),
      ),
    ...here.map((set) => ({ ...set, where: "", here: true })),
  ];
  const byName = new Map<string, PlacedSet[]>();
  for (const set of placed)
    byName.set(set.name, [...(byName.get(set.name) ?? []), set]);

  const known = new Map<string, ScriptType | undefined>();
  const resolved = (set: PlacedSet): ScriptType | undefined =>
    laterType(set.type, (name) => known.get(name));
  const settle = (sets: readonly PlacedSet[]) => {
    const declared = sets.filter((set) => set.declared);
    let type: ScriptType | undefined;
    let first = true;
    for (const set of declared.length ? declared : sets) {
      const one = resolved(set);
      if (one === undefined) continue;
      if (first) {
        type = one;
        first = false;
        continue;
      }
      type = type && joinScriptTypes(splat, type, one);
      if (!type) return undefined;
    }
    return type;
  };
  // A @variable set from another one waits for it: a few rounds settle a
  // chain of them.
  for (let round = 0; round < 4; round += 1) {
    let changed = false;
    for (const [name, sets] of byName) {
      const type = settle(sets);
      if (JSON.stringify(type) !== JSON.stringify(known.get(name))) {
        known.set(name, type);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const settled = new Map<
    string,
    { type?: ScriptType; sets: (PlacedSet & { type: ScriptType })[] }
  >();
  for (const [name, sets] of byName)
    settled.set(name, {
      ...(known.get(name) ? { type: known.get(name) } : {}),
      sets: sets.flatMap((set) => {
        const type = resolved(set);
        return type ? [{ ...set, type }] : [];
      }),
    });
  return settled;
}

/** Where `@name` is written on a line, or the whole line. */
function spanOf(lines: readonly string[], line: number, name?: string) {
  const text = lines[line - 1] ?? "";
  const indent = text.length - text.trimStart().length;
  if (name !== undefined) {
    const at = text.toLowerCase().indexOf(`@${name.toLowerCase()}`);
    if (at >= 0) return { line, start: at, end: at + name.length + 1 };
  }
  return { line, start: indent, end: text.trimEnd().length };
}

/**
 * Lines that set a @variable to a type it doesn't hold: another declared
 * type, or one the other lines that set it don't agree with.
 */
function typeChangeProblems(
  splat: SplatScript,
  settled: ScriptSettledTypes,
  lines: readonly string[],
): ScriptProblem[] {
  const problems: ScriptProblem[] = [];
  /** "on line 4", "in the game script". */
  const placeOf = (set: PlacedSet) =>
    set.here
      ? splat.message("type.place-here", { line: set.line })
      : splat.message("type.place-there", { where: set.where });
  for (const [name, { type, sets }] of settled) {
    const declared = sets.find((set) => set.declared);
    for (const set of sets) {
      if (!set.here) continue;
      let other: (typeof sets)[number] | undefined;
      if (type && !scriptTypeFits(splat, set.type, type))
        other =
          declared ?? sets.find((one) => scriptTypeFits(splat, one.type, type));
      else if (!type)
        other = sets.find(
          (one) =>
            one !== set &&
            joinScriptTypes(splat, one.type, set.type) === undefined,
        );
      if (!other || other === set) continue;
      problems.push({
        ...spanOf(lines, set.line, name),
        severity: "warning",
        ...(other.declared
          ? scriptSaid(splat, "type.starts-at", {
              name,
              declared: scriptTypeName(splat, other.type),
              place: placeOf(other),
              type: scriptTypeName(splat, set.type),
            })
          : scriptSaid(splat, "type.changes", {
              name,
              type: scriptTypeName(splat, set.type),
              other: scriptTypeName(splat, other.type),
              place: placeOf(other),
            })),
      });
    }
  }
  return problems;
}

/** A check's thing, when a @variable says it: a game's check names it as `id`, or as its `who`. */
function atomVariable(atom: { kind: string }): string | undefined {
  const found = atom as { id?: unknown; who?: unknown };
  const who = found.who as { id?: unknown } | null | undefined;
  const id =
    typeof found.id === "string"
      ? found.id
      : typeof who === "object" && who !== null && typeof who.id === "string"
        ? who.id
        : undefined;
  return id === undefined ? undefined : variableOfScriptId(id);
}

/** The @variable a value names, if it's one. */
function variableNamed(value: ScriptValueArg | undefined): string | undefined {
  return typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "variable" in value &&
    !isScriptMath(value)
    ? value.variable
    : undefined;
}

/** What the type notes are read against (see ScriptReadContext). */
export type ScriptTypeContext = {
  ids?: ScriptIds;
  variableTypes?: ScriptTypeIndex;
  editing?: string;
  /** The owner's family: its own @variables, which the owner's take the place of. */
  family?: { name?: string; variables: readonly ScriptOwnVariable[] };
};

/**
 * The notes types give a script: a line that sets a @variable to another
 * type, a list used without "all" (in a step, a telling or a check), a
 * list as where something goes, and a step on a thing that can't do it.
 */
export function scriptTypeProblems(
  splat: SplatScript,
  parsed: ScriptTypedParts,
  lines: readonly string[],
  owner: ScriptOwner,
  context: ScriptTypeContext,
  ownNames: Iterable<string> = [],
): ScriptProblem[] {
  if (!context.variableTypes) return [];
  const here = scriptVariableSets(splat, parsed, owner, context.ids, ownNames);
  const settled = settleScriptTypes(
    splat,
    context.variableTypes,
    here,
    context.editing,
  );
  const problems = typeChangeProblems(splat, settled, lines);
  const read = readingOf(splat, parsed, context.ids, owner);
  const named = (type: ScriptType) => scriptTypeName(splat, type);
  const fits = (from: ScriptType, into: ScriptType) =>
    scriptTypeFits(splat, from, into);
  const say = (code: string, data?: Record<string, string | number>) =>
    scriptSaid(splat, code, data);
  const typeOf = (name: string, locals: ReadonlySet<string>) => {
    const shared = sharedName(name, locals);
    return shared === undefined ? undefined : settled.get(shared)?.type;
  };
  /** A value's type, a @variable's as it settled. */
  const typeOfValue = (
    value: ScriptValueArg | undefined,
    locals: ReadonlySet<string>,
  ): ScriptType | undefined => {
    const type = valueType(value, read, locals);
    return type === undefined
      ? undefined
      : laterType(type, (name) => settled.get(name)?.type);
  };
  const note = (
    line: number,
    name: string | undefined,
    said: ScriptSaid,
    severity: ScriptProblem["severity"] = "error",
  ) => problems.push({ ...spanOf(lines, line, name), severity, ...said });
  /**
   * A list where one thing goes: "all" fixes a list of things; a list of
   * words or numbers holds no things at all.
   */
  const listNote = (
    line: number,
    name: string,
    fix: string,
    type?: ScriptType,
  ) =>
    note(
      line,
      name,
      type && !isThingListType(type)
        ? say("type.not-things", { name, type: named(type) })
        : say("type.list-of-things", { name, fix }),
    );
  /** Things, lists and records: what math, "under" and "over" can't use. */
  const isThing = (type: ScriptType | undefined) =>
    typeof type === "object" || type === "record";

  /** "if @door is 3": a thing next to what it can never be. */
  const compared = (
    left: ScriptType | undefined,
    op: string,
    right: ScriptType | undefined,
    line: number,
    name: string | undefined,
  ) => {
    if (!left || !right || left === "mixed" || right === "mixed") return;
    if (!isThing(left) && !isThing(right)) return;
    if (op !== "eq")
      note(
        line,
        name,
        isScriptListType(left) || isScriptListType(right)
          ? say("type.lists-not-compared", { name: name ?? "list" })
          : say("type.things-not-compared"),
      );
    else if (!fits(left, right) && !fits(right, left))
      note(
        line,
        name,
        say("type.never-equal", { left: named(left), right: named(right) }),
      );
  };

  const checks = (
    condition: ScriptCondition | undefined,
    line: number,
    locals: ReadonlySet<string>,
  ) => {
    for (const atom of condition?.atoms ?? []) {
      const core = scriptCoreCheck(atom);
      if (core?.kind === "variable") {
        const right =
          core.value !== null && typeof core.value === "object"
            ? typeOf(core.value.variable, locals)
            : typeOfValue(core.value, locals);
        compared(typeOf(core.name, locals), core.op, right, line, core.name);
        continue;
      }
      if (core?.kind === "value") {
        const left = typeOfValue(core.left, locals);
        // "if find @answer, "lamp"": a function alone, which never gives yes.
        const called =
          core.left !== null &&
          typeof core.left === "object" &&
          "result" in core.left &&
          core.value === true
            ? read.results.get(core.left.result)
            : undefined;
        if (called && (left === "number" || left === "words")) {
          const id = scriptBuiltinOf(called.name);
          note(
            line,
            undefined,
            say("type.check-not-yes-no", {
              name: id ? scriptBuiltinWritten(id) : called.name,
              type: named(left),
            }),
            "warning",
          );
        }
        compared(
          left,
          core.op,
          typeOfValue(core.value, locals),
          line,
          variableNamed(core.left),
        );
        continue;
      }
      // "@month is in @months": the value checked against a list.
      if (core?.kind === "in_list" || core?.kind === "value_in") {
        const list =
          core.kind === "in_list" ? core.list : variableNamed(core.list);
        const type = list === undefined ? undefined : typeOf(list, locals);
        if (
          list !== undefined &&
          type !== undefined &&
          type !== "mixed" &&
          !isScriptListType(type) &&
          type !== "record" &&
          typeof type !== "object"
        )
          note(
            line,
            list,
            type === "words"
              ? say("type.in-words", { name: list })
              : say("type.in-not-list", { name: list, type: named(type) }),
            "warning",
          );
        if (core.kind === "value_in") continue;
      }
      if (core?.kind === "empty") continue;
      const name = atomVariable(atom);
      if (name === undefined || atom.each) continue;
      const type = typeOf(name, locals);
      if (isScriptListType(type))
        listNote(
          line,
          name,
          splat.message("type.fix-all-check", { name }),
          type,
        );
    }
  };

  /** "@door + 1": math on a thing. */
  const mathOn = (
    found: unknown,
    line: number,
    locals: ReadonlySet<string>,
  ) => {
    for (const math of mathsIn(found))
      for (const name of scriptMathVariables(math)) {
        const type = typeOf(name, locals);
        if (type !== undefined && isThing(type))
          note(
            line,
            name,
            say("type.math-on-thing", { name, type: named(type) }),
          );
      }
  };

  /** "@door then upper case": a built-in given what it can't use. */
  const builtinValues = (
    statement: Extract<ScriptStatement, { type: "call" }>,
    locals: ReadonlySet<string>,
  ) => {
    const id = scriptBuiltinOf(statement.name);
    const wants = id === undefined ? undefined : scriptBuiltinWants(id);
    if (id === undefined || !wants) return;
    for (const value of statement.values) {
      const type = typeOfValue(value, locals);
      const wrong = isThing(type) || (wants === "number" && type === "words");
      if (!type || !wrong) continue;
      const name = variableNamed(value);
      const facts = {
        type: named(type),
        builtin: scriptBuiltinWritten(id),
        wants: splat.message(
          wants === "number"
            ? "type.wants-numbers"
            : "type.wants-words-numbers",
        ),
      };
      note(
        statement.line,
        name,
        name
          ? say("type.builtin-holds", { name, ...facts })
          : say("type.builtin-is", facts),
        // Words might be a number written in quotes ("3.5"): only a warning.
        isThing(type) ? "error" : "warning",
      );
    }
  };

  /** A type with one value where a list was wanted: words, a number, yes or no, a record. */
  const notAList = (
    type: ScriptType | undefined,
  ): type is "number" | "words" | "yes_no" | "record" =>
    type !== undefined && type !== "mixed" && typeof type === "string";

  /**
   * The lists a script writes out, and the built-ins that use lists: one
   * kind of value in a list; "the number of" and "item … of" given a list.
   */
  const listValues = (
    statement: Extract<ScriptStatement, { type: "call" }>,
    locals: ReadonlySet<string>,
  ) => {
    const id = scriptBuiltinOf(statement.name);
    if (id === "list" || id === "written_list") {
      let first: ScriptType | undefined;
      for (const value of statement.values) {
        const type = typeOfValue(value, locals);
        // A list in square brackets keeps a list in it as one value.
        if (id === "written_list" && typeof type === "object" && "list" in type)
          continue;
        const one = scriptListTypeOf(type);
        if (!one) continue;
        if (first && !joinScriptTypes(splat, first, one)) {
          note(
            statement.line,
            undefined,
            say("list.mixed", {
              first: named(first).replace(/^a list of /, ""),
              other: named(one).replace(/^a list of /, ""),
            }),
          );
          return;
        }
        first = first ? joinScriptTypes(splat, first, one) : one;
      }
      return;
    }
    if (id === "names_in" || id === "values_in") {
      const from = statement.values[0];
      const name = variableNamed(from);
      const type = typeOfValue(from, locals);
      // A list has values too, but only a record has names.
      const fits =
        type === undefined ||
        type === "mixed" ||
        type === "record" ||
        (id === "values_in" && isScriptListType(type));
      if (!fits && name !== undefined)
        note(
          statement.line,
          name,
          say(id === "names_in" ? "type.no-names" : "type.no-values", {
            name,
            type: named(type),
          }),
          "warning",
        );
      return;
    }
    if (id !== "count" && id !== "item") return;
    const listed = statement.values[id === "item" ? 1 : 0];
    const name = variableNamed(listed);
    const type = typeOfValue(listed, locals);
    // "the number of @baker" is how many names it has.
    if (notAList(type) && !(type === "record" && id === "count")) {
      const letters = type === "words" && id === "count";
      note(
        statement.line,
        name,
        name
          ? say(
              letters ? "type.holds-not-list-letters" : "type.holds-not-list",
              { name, type: named(type) },
            )
          : say(letters ? "type.is-not-list-letters" : "type.is-not-list", {
              type: named(type),
            }),
        "warning",
      );
    }
    if (id === "item") {
      const at = statement.values[0];
      const atType = typeOfValue(at, locals);
      if (atType !== undefined && atType !== "number" && atType !== "mixed")
        note(
          statement.line,
          variableNamed(at),
          say("type.item-place", { name: name ?? "months" }),
          atType === "words" ? "warning" : "error",
        );
    }
  };

  walkScript(
    parsed,
    ownVariables(splat, parsed, ownNames),
    read,
    (statement, locals) => {
      mathOn(ownParts(statement), statement.line, locals);
      if (statement.type === "call") {
        builtinValues(statement, locals);
        listValues(statement, locals);
      }
      if (statement.type === "if")
        for (const branch of statement.branches)
          checks(branch.condition, branch.line, locals);
      if (statement.type === "repeat") {
        checks(statement.until?.condition, statement.line, locals);
        // "repeat for @month in @word": a list was wanted.
        const list =
          statement.each === undefined
            ? undefined
            : variableOfScriptId(statement.each.id);
        const type = list === undefined ? undefined : typeOf(list, locals);
        if (list !== undefined && notAList(type) && type !== "record")
          note(
            statement.line,
            list,
            say("type.repeat-not-list", { name: list, type: named(type) }),
            "warning",
          );
      }
      if (statement.type === "tell") {
        const name = variableOfScriptId(statement.id);
        const type = name === undefined ? undefined : typeOf(name, locals);
        if (name !== undefined && !statement.all && isScriptListType(type))
          listNote(
            statement.line,
            name,
            splat.message("type.fix-all-tell", { name, said: statement.said }),
            type,
          );
        return;
      }
      if (statement.type !== "command") return;
      const { args } = statement;
      const word = scriptWordOf(splat, statement.word);
      checks(args.condition, statement.line, locals);
      // "with @answers": a list of words or numbers was wanted.
      if (word.variableType === "answer" && args.answersFrom !== undefined) {
        const list = args.answersFrom;
        const type = typeOf(list, locals);
        if (notAList(type))
          note(
            statement.line,
            list,
            say("type.answers-one", { name: list, type: named(type) }),
          );
        else if (type !== undefined && isThingListType(type))
          note(
            statement.line,
            list,
            say("type.answers-things", { name: list, type: named(type) }),
          );
      }
      // "add "May" to @name": a list was wanted.
      if (
        (word.id === "add_to_list" ||
          word.id === "remove_from_list" ||
          word.id === "set_item") &&
        args.variable !== undefined
      ) {
        const type = typeOf(args.variable, locals);
        const value = typeOfValue(args.value, locals);
        // "set item 2 of @months to …": one value goes in one place.
        if (word.id === "set_item" && isScriptListType(value))
          note(statement.line, args.variable, say("type.list-place-one"));
        if (notAList(type))
          note(
            statement.line,
            args.variable,
            say("type.add-not-list", {
              name: args.variable,
              type: named(type),
            }),
          );
        const wanted = scriptItemType(type);
        if (
          word.id === "remove_from_list" &&
          type &&
          value &&
          wanted &&
          value !== "mixed" &&
          !fits(value, wanted) &&
          !fits(scriptListTypeOf(value) ?? value, type)
        )
          note(
            statement.line,
            args.variable,
            say("type.never-in-list", {
              name: args.variable,
              type: named(type),
              given: named(value),
            }),
            "warning",
          );
      }
      const name =
        args.id === undefined ? undefined : variableOfScriptId(args.id);
      if (name === undefined) return;
      const type = typeOf(name, locals);
      if (!type) return;
      if (word.oneThing !== undefined && isScriptListType(type)) {
        listNote(statement.line, name, splat.message(word.oneThing), type);
        return;
      }
      if (isScriptListType(type) && (!args.all || !isThingListType(type))) {
        listNote(
          statement.line,
          name,
          splat.message("type.fix-all-step", { name }),
          type,
        );
        return;
      }
      const can = word.things;
      const kind = scriptTypePointer(type);
      if (typeof type === "string" && type !== "mixed")
        note(
          statement.line,
          name,
          say("type.not-a-thing", { name, type: named(type) }),
        );
      else if (
        can &&
        kind !== undefined &&
        !can.kinds.some(
          (one) =>
            fits({ pointer: kind }, { pointer: one }) ||
            fits({ pointer: one }, { pointer: kind }),
        )
      )
        note(
          statement.line,
          name,
          say("type.wrong-kind", {
            name,
            kind: named({ pointer: kind }),
            what: can.what,
          }),
        );
    },
  );

  // An owner's own @variable takes the place of its family's: the same
  // kind of value, so the family's lines still work.
  const family = context.family;
  if (family) {
    const theirs = new Map(family.variables.map((own) => [own.name, own.type]));
    for (const command of parsed.setup) {
      if (!scriptWordOf(splat, command.word).own) continue;
      const name = command.args.variable;
      const familyType = name === undefined ? undefined : theirs.get(name);
      const { file, value } = command.args;
      const mine = file ? fileType(file) : typeOfValue(value, new Set());
      if (!familyType || !mine || fits(mine, familyType)) continue;
      note(
        command.line,
        name,
        family.name
          ? say("type.family-differs-named", {
              name: name!,
              type: named(familyType),
              family: family.name,
            })
          : say("type.family-differs", {
              name: name!,
              type: named(familyType),
            }),
        "warning",
      );
    }
  }
  return problems;
}

/**
 * A statement's own parts, not the statements inside it: what its math can
 * be in.
 */
function ownParts(statement: ScriptStatement): unknown {
  switch (statement.type) {
    case "command":
      return statement.args;
    case "tell":
      return [statement.values, statement.command?.args];
    case "call":
      return statement.values;
    case "return":
      return statement.value;
    case "repeat":
      return [statement.times, statement.counter, statement.until?.condition];
    case "if":
      return statement.branches.map((branch) => branch.condition);
    default:
      return undefined;
  }
}

/** Every bit of math in a value, however deep. */
function mathsIn(found: unknown, into: ScriptMath[] = []): ScriptMath[] {
  if (found === null || typeof found !== "object") return into;
  // (A step's number written as math is kept as { math: sum }, a
  // ScriptNumberRef: the sum is the one inside it.)
  if (
    isScriptMath(found as ScriptValueArg) &&
    typeof (found as ScriptMath).math === "string"
  ) {
    into.push(found as ScriptMath);
    return into;
  }
  for (const part of Object.values(found as object)) mathsIn(part, into);
  return into;
}

/**
 * A script's own @variables and the type each `my` line gives it, when the
 * line says it plainly: a number, words, yes or no, or a thing in braces.
 * Read quickly from its lines (no full reading).
 */
export function scriptOwnVariableTypes(
  splat: SplatScript,
  source: string,
): { name: string; type?: ScriptType }[] {
  const found = new Map<string, ScriptType | undefined>();
  // A list in square brackets or a record in two braces is hidden in the
  // masked lines: it is found again by where its opening bracket is.
  const lines = source.split("\n");
  const quotes =
    source.includes("[") || source.includes("{{")
      ? scriptLongQuotes(lines)
      : undefined;
  const writtenAt = (offset: number): ScriptType | undefined => {
    let line = 0;
    let start = offset;
    while (line < lines.length && start > lines[line]!.length) {
      start -= lines[line]!.length + 1;
      line += 1;
    }
    const value = quotes?.[line]?.find(
      (each) => each.value && each.start === start,
    )?.value;
    if (!value) return undefined;
    if (value.kind === "record") return "record";
    const each = value.parts.map((part) =>
      part.inside.length
        ? ""
        : part.pieces
            .map((piece) => lines[piece.at]!.slice(piece.start, piece.end))
            .join(" ")
            .trim(),
    );
    if (!each.length) return undefined;
    if (each.every((one) => /^"[^"]*"$/.test(one))) return { list: "words" };
    if (each.every((one) => /^-?\d+(\.\d+)?$/.test(one)))
      return { list: "number" };
    return undefined;
  };
  for (const match of scriptMaskedSource(source).matchAll(
    /^[ \t]*(?:log[ \t]+)?(?:secret[ \t]+)?my[ \t]+@([a-z0-9_]+)[ \t]*=(?!=)[ \t]*(.*)$/gim,
  )) {
    const name = match[1]!.toLowerCase();
    if (found.has(name)) continue;
    const value = match[2]!;
    const comment = commentStart(value);
    const written = (comment < 0 ? value : value.slice(0, comment)).trim();
    // A list written out: "Jan", "Feb", "Mar"; 1, 2, 3.
    const listOf = (one: string) =>
      new RegExp(`^${one}(\\s*,\\s*${one})+$`, "i");
    // An empty list that says its kind: "a list of words".
    const emptyOf = /^(?:a|an\s+empty)\s+list\s+of\s+([a-z]+)$/i.exec(
      written,
    )?.[1];
    const empty =
      emptyOf === undefined
        ? undefined
        : scriptListOfNames(splat).get(emptyOf.toLowerCase());
    found.set(
      name,
      written === SCRIPT_WRITTEN_MARK
        ? writtenAt(match.index + match[0].indexOf(SCRIPT_WRITTEN_MARK))
        : empty !== undefined
          ? { list: empty }
          : /^-?\d+(\.\d+)?%?$/.test(written)
            ? "number"
            : /^"[^"]*"$/.test(written)
              ? "words"
              : /^(yes|no)$/i.test(written)
                ? "yes_no"
                : /^\{[^}]+\}$/.test(written)
                  ? { pointer: SCRIPT_THING }
                  : listOf('"[^"]*"').test(written)
                    ? { list: "words" }
                    : listOf("-?\\d+(\\.\\d+)?").test(written)
                      ? { list: "number" }
                      : undefined,
    );
  }
  return [...found].map(([name, type]) => ({
    name,
    ...(type ? { type } : {}),
  }));
}
