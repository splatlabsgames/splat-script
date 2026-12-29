/**
 * Paths: `@people.Baker.met`, `@people.@who`, `@months.2`. A path is one
 * @variable to the rest of the reader, with a name of its own kind: the
 * @variable it starts at and where to look next, step by step. So it can go
 * wherever a @variable can.
 */
import { type ScriptMath, scriptMathVariables } from "./math";

/**
 * Where a path looks next: a name or a place as written, or one worked out
 * when the line runs, from a @variable or a sum.
 */
export type ScriptPathStep =
  string | number | { variable: string } | ScriptMath;

export type ScriptPath = {
  /** The name of the @variable it starts at, "shared:" and all. */
  base: string;
  steps: readonly ScriptPathStep[];
};

/** In front of a path's name; nothing stores a @variable called that. */
const PATH_VARIABLE = "path:";

/** The variable's name for a path. */
export function pathVariable({ base, steps }: ScriptPath): string {
  return PATH_VARIABLE + JSON.stringify([base, ...steps]);
}

/** The path a variable's name is, if it is one. */
export function readPathVariable(name: string): ScriptPath | undefined {
  if (!name.startsWith(PATH_VARIABLE)) return undefined;
  const [base, ...steps] = JSON.parse(name.slice(PATH_VARIABLE.length)) as [
    string,
    ...ScriptPathStep[],
  ];
  return { base, steps };
}

/** The @variable a name starts at: itself, when it isn't a path. */
export function variableBase(name: string): string {
  return readPathVariable(name)?.base ?? name;
}

/** The @variables reading a name reads: itself, or a path's, each of its steps too. */
export function variablesRead(name: string): string[] {
  const path = readPathVariable(name);
  if (!path) return [name];
  return [
    path.base,
    ...path.steps.flatMap((step) =>
      typeof step !== "object"
        ? []
        : ("math" in step
            ? scriptMathVariables(step)
            : [step.variable]
          ).flatMap(variablesRead),
    ),
  ];
}

/** `prefix` in front of the @variable a name starts at ("shared @people.Baker"). */
export function prefixedVariable(prefix: string, name: string): string {
  const path = readPathVariable(name);
  return path
    ? pathVariable({ ...path, base: prefix + path.base })
    : prefix + name;
}
