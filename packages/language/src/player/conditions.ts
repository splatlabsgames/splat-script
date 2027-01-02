/**
 * Whether a check is true now, and what it read, for the script log. The
 * language's own checks are here; the rest are the game's
 * (ScriptPlayerOptions.checks).
 */
import {
  scriptCoreCheck,
  scriptConditionValue,
  type ScriptCheckMarks,
  type ScriptCondition,
  type ScriptConditionAtom,
  type ScriptCoreCheck,
} from "../conditions";
import { SCRIPT_ME_ID, scriptIdKey } from "../ids";
import {
  FAMILY_ID_KEY,
  readPropertyVariable,
  scriptVariableShown,
  SIBLINGS_ID_KEY,
} from "../lexer";
import { isScriptMath, scriptMathShown } from "../math";
import { isScriptValueAsIs, type ScriptValueArg } from "../phrases";
import { scriptKeyOf } from "../records";
import {
  isNothing,
  isScriptList,
  isScriptNumeric,
  isScriptRecord,
  scriptListHas,
  scriptNameIndex,
  scriptValuesCompare,
  scriptValueWritten,
  type ScriptValue,
} from "../values";
import type { Turn } from "./turn";
import type { ScriptRun } from "./types";

/** The ID a check is about ("{Door} is locked"). */
function checkedThing(
  turn: Turn,
  atom: ScriptConditionAtom,
): string | undefined {
  const about = turn.parts.checks[atom.kind]?.about;
  if (about) return about.id(atom);
  return "id" in atom && typeof atom.id === "string" ? atom.id : undefined;
}

/** The same check about another thing, once ("all @doors": each door). */
function checkAbout(
  turn: Turn,
  atom: ScriptConditionAtom,
  id: string,
): ScriptConditionAtom {
  const { each: _each, eachNot: _eachNot, not: _not, ...one } = atom;
  const about = turn.parts.checks[atom.kind]?.about;
  return about ? about.with(one, id) : ({ ...one, id } as ScriptConditionAtom);
}

/** What one side of a check comes to now: a @variable read, math worked out. */
function sideValue(turn: Turn, value: ScriptValueArg): ScriptValue {
  if (!isScriptValueAsIs(value) && "variable" in value && !isScriptMath(value))
    return turn.variable(value.variable);
  return turn.value(value);
}

/**
 * Whether a list holds a value, or a record has a name; any other value
 * holds only itself. Nothing is in nothing.
 */
function listHolds(list: ScriptValue, value: ScriptValue): boolean {
  if (isNothing(value)) return false;
  if (isScriptList(list)) return scriptListHas(list, value);
  if (isScriptRecord(list)) {
    const key = scriptKeyOf(value);
    return key !== undefined && scriptNameIndex(list, key) >= 0;
  }
  return scriptValuesCompare(value, "eq", list);
}

function coreHolds(
  turn: Turn,
  atom: ScriptCoreCheck,
  part: number,
  run: ScriptRun,
): boolean {
  switch (atom.kind) {
    case "in_family": {
      const theirs = scriptIdKey(turn.familyOf(atom.id) ?? "");
      const family = scriptIdKey(atom.family);
      // "is in {Family}", "is in {Siblings}": the family of the script
      // whose turn it is. Its siblings are the others in it.
      if (family === FAMILY_ID_KEY || family === SIBLINGS_ID_KEY)
        return (
          theirs !== "" &&
          theirs === scriptIdKey(turn.familyOf(SCRIPT_ME_ID) ?? "") &&
          (family === FAMILY_ID_KEY || !turn.isMe(atom.id))
        );
      return theirs === family;
    }
    case "in_list":
      // "{Baker} is in @found", "@month is in @months": a thing, or what a
      // @variable holds.
      return listHolds(turn.variable(atom.list), turn.value({ id: atom.id }));
    case "value_in":
      return listHolds(sideValue(turn, atom.list), sideValue(turn, atom.left));
    case "empty": {
      const value = sideValue(turn, atom.left);
      return (
        isNothing(value) ||
        value === "" ||
        (isScriptList(value) && value.length === 0) ||
        (isScriptRecord(value) && value.record.length === 0)
      );
    }
    case "chance":
      return turn.roll(part, run) < atom.chance;
    case "variable": {
      const left = turn.variable(atom.name);
      const right =
        atom.value !== null && typeof atom.value === "object"
          ? turn.variable(atom.value.variable)
          : atom.value;
      return scriptValuesCompare(left, atom.op, right);
    }
    case "nothing":
      return isNothing(sideValue(turn, atom.left));
    case "value":
      return scriptValuesCompare(
        turn.value(atom.left),
        atom.op,
        turn.value(atom.value),
      );
  }
}

function atomHolds(
  turn: Turn,
  atom: ScriptConditionAtom,
  part: number,
  run: ScriptRun,
): boolean {
  // "all @doors are locked": the check on each one. A list with nothing in
  // it is never all locked, nor any.
  if (atom.each) {
    const id = checkedThing(turn, atom);
    const things = id === undefined ? [] : turn.things(id);
    const holds = ({ ref }: { ref: string }) =>
      atomHolds(turn, checkAbout(turn, atom, ref), part, run) !==
      (atom.eachNot === true);
    return atom.each === "all"
      ? things.length > 0 && things.every(holds)
      : things.some(holds);
  }
  const core = scriptCoreCheck(atom);
  if (core) return coreHolds(turn, core, part, run);
  return turn.parts.checks[atom.kind]?.holds(turn.own, atom, run) ?? false;
}

/** Whether a condition is true now, for `run`. */
export function conditionHolds(
  turn: Turn,
  condition: ScriptCondition,
  run: ScriptRun,
): boolean {
  const holds = (atom: ScriptConditionAtom, part: number) =>
    atomHolds(turn, atom, part, run) !== (atom.not === true);
  return scriptConditionValue(condition, holds);
}

const quoted = (value: ScriptValue) =>
  isScriptNumeric(value) ? String(value) : scriptValueWritten(value);

/** What one side of a check is and holds, for the log: none for one as written. */
function sideFact(
  turn: Turn,
  value: ScriptValueArg,
  now: ScriptValue,
): string[] {
  if (isScriptValueAsIs(value)) return [];
  if ("result" in value) return [`the function gave back ${quoted(now)}`];
  const shown = (name: string) => scriptVariableShown(turn.parts.splat, name);
  return [
    `${
      isScriptMath(value)
        ? scriptMathShown(value, shown)
        : "id" in value
          ? `{${value.id}}`
          : shown(value.variable)
    } is ${quoted(now)}`,
  ];
}

/** A @variable and what it holds: "@apples is 2", "my health is 40%". */
function variableFact(turn: Turn, name: string): string {
  const now = quoted(turn.variable(name));
  const property = readPropertyVariable(name)?.property;
  const percent =
    property !== undefined &&
    turn.parts.properties[property]?.percent === true &&
    now !== "nothing";
  return `${scriptVariableShown(turn.parts.splat, name)} is ${now}${percent ? "%" : ""}`;
}

function coreFact(
  turn: Turn,
  atom: ScriptCoreCheck,
  part: number,
  run: ScriptRun,
): string {
  switch (atom.kind) {
    case "in_family": {
      const family = turn.familyOf(atom.id);
      return family
        ? `{${atom.id}} is in {${family}}`
        : `{${atom.id}} is in no family`;
    }
    case "in_list":
      return `${scriptVariableShown(turn.parts.splat, atom.list)} is ${quoted(turn.variable(atom.list))}`;
    case "value_in":
    case "empty": {
      const sides =
        atom.kind === "empty" ? [atom.left] : [atom.left, atom.list];
      const facts = sides.flatMap((side) =>
        sideFact(turn, side, sideValue(turn, side)),
      );
      return facts.length
        ? facts.join(", ")
        : quoted(sideValue(turn, atom.left));
    }
    case "chance":
      return `the chance ${turn.roll(part, run) < atom.chance ? "came up" : "didn't come up"}`;
    case "variable":
      return atom.value !== null && typeof atom.value === "object"
        ? `${variableFact(turn, atom.name)}, ${variableFact(turn, atom.value.variable)}`
        : variableFact(turn, atom.name);
    case "nothing": {
      const now = sideValue(turn, atom.left);
      return sideFact(turn, atom.left, now)[0] ?? quoted(now);
    }
    case "value":
      return [atom.left, atom.value]
        .flatMap((side) => sideFact(turn, side, turn.value(side)))
        .join(", ");
  }
}

/** What one part of a check read, for the log ("@apples is 2"). */
function atomFact(
  turn: Turn,
  atom: ScriptConditionAtom,
  part: number,
  run: ScriptRun,
): string | undefined {
  const core: (ScriptCheckMarks & ScriptCoreCheck) | undefined =
    scriptCoreCheck(atom);
  return core
    ? coreFact(turn, core, part, run)
    : turn.parts.checks[atom.kind]?.explain?.(turn.own, atom, run);
}

/**
 * A check's answer and what it read, for the script log: "no, @apples is
 * 2", or "yes, my health is 40%, I see the {Hero}".
 */
export function explainCondition(
  turn: Turn,
  condition: ScriptCondition,
  run: ScriptRun,
): string {
  const answer = conditionHolds(turn, condition, run) ? "yes" : "no";
  const read = new Set(
    condition.atoms.map((atom, part) => atomFact(turn, atom, part, run)),
  );
  return [answer, ...read].filter((said) => said !== undefined).join(", ");
}
