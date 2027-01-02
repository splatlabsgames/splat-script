/**
 * Math in a Splat Script value: "@total is (2 + 2) / (1 + 1)". Times and
 * divide are done before plus and minus, brackets first, and dividing by 0
 * gives 0. The lexer hands a line's tokens here with its math signs still
 * in them; each sum comes back as one "math" token, so the rest of the
 * reader sees a value where it always saw one.
 */
import { scriptOwnWords, type ScriptSay } from "./messages";
import { prefixedVariable } from "./paths";
import type { ScriptProblemData } from "./problems";
import type {
  ScriptLexProblem,
  ScriptRawToken,
  ScriptSymbolToken,
  ScriptToken,
} from "./tokens";

export type ScriptMathSign = "+" | "-" | "*" | "/";

/** A sum: a sign, and what's on each side of it. */
export type ScriptMath = {
  math: ScriptMathSign;
  left: ScriptMathSide;
  right: ScriptMathSide;
};

/**
 * One side of a sum: a number, a @variable to read, another sum, or what a
 * function gave back. A function is written in brackets, "(double with 2)":
 * the lexer keeps its tokens as a `call`, and the parser, which knows the
 * functions, runs it before the line and leaves a `result` in its place
 * (the function's place on the line, from 0).
 */
export type ScriptMathSide =
  | number
  | { variable: string }
  | { result: number }
  | ScriptCallGroup
  | ScriptMath;

/** A function in brackets, as written: its tokens, and where it is. */
export type ScriptCallGroup = {
  call: ScriptToken[];
  line: number;
  start: number;
  end: number;
};

export function isScriptCallGroup(value: unknown): value is ScriptCallGroup {
  return typeof value === "object" && value !== null && "call" in value;
}

export function isScriptMath(value: unknown): value is ScriptMath {
  return typeof value === "object" && value !== null && "math" in value;
}

/** The @variables a sum reads, by name. */
export function scriptMathVariables(math: ScriptMathSide): string[] {
  if (typeof math === "number" || "result" in math) return [];
  if (isScriptCallGroup(math)) return scriptTokenVariables(math.call);
  if (!isScriptMath(math)) return [math.variable];
  return [
    ...scriptMathVariables(math.left),
    ...scriptMathVariables(math.right),
  ];
}

/** The @variables some tokens name, in their math and brackets too. */
export function scriptTokenVariables(tokens: readonly ScriptToken[]): string[] {
  return tokens.flatMap((token) =>
    token.type === "variable"
      ? [token.value]
      : token.type === "math"
        ? scriptMathVariables(token.value)
        : token.type === "group"
          ? scriptTokenVariables(token.tokens)
          : [],
  );
}

/** A sum as it's written, for messages: "(@a + 1) * 2". */
export function scriptMathShown(
  math: ScriptMathSide,
  variable: (name: string) => string,
  inside?: ScriptMathSign,
): string {
  if (typeof math === "number") return `${math}`;
  if ("result" in math || isScriptCallGroup(math)) return "(…)";
  if (!isScriptMath(math)) return variable(math.variable);
  const low = math.math === "+" || math.math === "-";
  const text = `${scriptMathShown(math.left, variable, low ? undefined : math.math)} ${math.math} ${scriptMathShown(math.right, variable, math.math === "+" ? undefined : math.math)}`;
  return inside !== undefined && (low || inside === "/") ? `(${text})` : text;
}

/** Whether a sum has a plain "/ 0" in it, which always gives 0. */
export function scriptMathDividesByZero(math: ScriptMathSide): boolean {
  if (!isScriptMath(math)) return false;
  return (
    (math.math === "/" && math.right === 0) ||
    scriptMathDividesByZero(math.left) ||
    scriptMathDividesByZero(math.right)
  );
}

/**
 * What a sum comes to. `read` gives the number a @variable holds, or a
 * function gave back; `onZero` is told when something is divided by 0
 * (which gives 0).
 */
export function scriptMathValue(
  math: ScriptMathSide,
  read: (value: { variable: string } | { result: number }) => number,
  onZero?: () => void,
): number {
  if (typeof math === "number") return math;
  if (isScriptCallGroup(math)) return 0;
  if (!isScriptMath(math)) return read(math);
  const left = scriptMathValue(math.left, read, onZero);
  const right = scriptMathValue(math.right, read, onZero);
  let value: number;
  if (math.math === "+") value = left + right;
  else if (math.math === "-") value = left - right;
  else if (math.math === "*") value = left * right;
  else if (right === 0) {
    onZero?.();
    value = 0;
  } else value = left / right;
  return Number.isFinite(value) ? value : 0;
}

/** Something wrong in a sum: where, and which message says so. */
class MathFault {
  constructor(
    readonly start: number,
    readonly end: number,
    /** The message's code. Empty when the problem has been reported already. */
    readonly code: string,
    readonly data?: ScriptProblemData,
  ) {}
}

/**
 * The most brackets that can sit one inside another. Reading goes one call
 * deeper for each, so without a limit a long run of "(" would run the
 * reader out of room.
 */
export const SCRIPT_MATH_MAX_DEPTH = 20;

const WORDS_FAULT = "math.words";

function isSign(
  token: ScriptRawToken | undefined,
  ...signs: ScriptSymbolToken["value"][]
): token is ScriptSymbolToken {
  return token?.type === "symbol" && signs.includes(token.value);
}

/**
 * A line's tokens with each sum made one "math" token, and the commas and
 * signs gone. A sum that can't be read is a problem, and the line is left
 * out (a "broken" token, as for a quote left open). `shared` is put in
 * front of the name of a "shared @x", so it stays apart from a plain @x.
 */
export function foldScriptMath(
  raw: readonly ScriptRawToken[],
  problems: ScriptLexProblem[],
  shared: string,
  /** How many brackets these tokens are already inside (a function's). */
  outside = 0,
  /**
   * A message's words by its code: a game's own (SplatScript.message), or
   * the language's when this is left out.
   */
  say: ScriptSay = scriptOwnWords,
): ScriptToken[] {
  const plain = (tokens: readonly ScriptRawToken[]) =>
    tokens.filter((token): token is ScriptToken => token.type !== "symbol");
  if (raw.some((token) => token.type === "broken")) return plain(raw);

  const out: ScriptToken[] = [];
  let at = 0;

  /** How many tokens the @variable at `index` takes: "shared @x" is 2. */
  const variableLength = (index: number): number => {
    const token = raw[index];
    if (token?.type === "variable") return 1;
    const scoped =
      token?.type === "word" &&
      (token.value === "shared" || (token.value === "my" && index > 0)) &&
      raw[index + 1]?.type === "variable";
    return scoped ? 2 : 0;
  };
  /** How many tokens the number or @variable at `index` takes; 0 for none. */
  const operandLength = (index: number): number => {
    const token = raw[index];
    if (token?.type === "number") return token.percent ? 0 : 1;
    return variableLength(index);
  };
  /** Whether a value can start at `index`. */
  const startsValue = (index: number) =>
    operandLength(index) > 0 || isSign(raw[index], "(");
  /** A number written with its "-" stuck on: "@a -3" is "@a - 3". */
  const isMinusNumber = (token: ScriptRawToken | undefined) =>
    token?.type === "number" &&
    !token.percent &&
    (token.value < 0 || Object.is(token.value, -0));

  /** The token a "-3" read as "- 3" starts at: its number is read as 3. */
  let minusAt = -1;
  /** How many brackets the token being read is inside, on this line. */
  let depth = outside;

  const primary = (after: ScriptRawToken): ScriptMathSide => {
    const token = raw[at];
    if (isSign(token, "(")) {
      if (depth >= SCRIPT_MATH_MAX_DEPTH)
        throw new MathFault(
          token.start,
          raw[raw.length - 1].end,
          "math.too-deep",
          { max: SCRIPT_MATH_MAX_DEPTH },
        );
      const inside = raw[at + 1];
      // A value and its filters in brackets, "(@name then reverse)": read
      // as a function is, as the parser takes the filters out of the line.
      const filters = (() => {
        let level = 0;
        for (let index = at; index < raw.length; index += 1) {
          const each = raw[index];
          if (isSign(each, "(")) level += 1;
          else if (isSign(each, ")")) level -= 1;
          if (level === 0) return false;
          if (level === 1 && each.type === "word" && each.value === "then")
            return true;
        }
        return false;
      })();
      // Words in brackets: a function, "(double with 2)", up to its ")".
      if (
        (inside?.type === "word" && variableLength(at + 1) === 0) ||
        filters
      ) {
        let depth = 1;
        let close = at + 1;
        for (; close < raw.length; close += 1) {
          if (isSign(raw[close], "(")) depth += 1;
          else if (isSign(raw[close], ")")) depth -= 1;
          if (depth === 0) break;
        }
        if (depth !== 0)
          throw new MathFault(
            token.start,
            raw[raw.length - 1].end,
            "math.open-function",
          );
        const call = foldScriptMath(
          raw.slice(at + 1, close),
          problems,
          shared,
          depth + 1,
          say,
        );
        if (call.some((part) => part.type === "broken"))
          throw new MathFault(token.start, raw[close].end, "");
        const group: ScriptCallGroup = {
          call,
          line: token.line,
          start: token.start,
          end: raw[close].end,
        };
        at = close + 1;
        return group;
      }
      at += 1;
      depth += 1;
      const value = sum(token);
      depth -= 1;
      const close = raw[at];
      if (!isSign(close, ")"))
        throw new MathFault(token.start, raw[at - 1].end, "math.open-bracket");
      at += 1;
      return value;
    }
    if (isSign(token, "-") && startsValue(at + 1)) {
      at += 1;
      const value = primary(token);
      return typeof value === "number"
        ? -value
        : { math: "-", left: 0, right: value };
    }
    if (token?.type === "number" && !token.percent) {
      const value = at === minusAt ? Math.abs(token.value) : token.value;
      at += 1;
      return value;
    }
    const length = variableLength(at);
    if (length > 0) {
      const scope = length === 2 ? raw[at] : undefined;
      const variable = raw[at + length - 1];
      at += length;
      if (variable.type !== "variable") return 0;
      return {
        variable:
          scope?.type === "word" && scope.value === "shared"
            ? prefixedVariable(shared, variable.value)
            : variable.value,
      };
    }
    if (token?.type === "text")
      throw new MathFault(token.start, token.end, WORDS_FAULT);
    if (token?.type === "number")
      throw new MathFault(token.start, token.end, "math.percent");
    const shown =
      after.type === "symbol"
        ? after.value
        : after.type === "number"
          ? "-"
          : "(";
    if (
      token?.type === "word" &&
      !["yes", "no", "nothing"].includes(token.value)
    )
      throw new MathFault(after.start, token.end, "math.function-in-math", {
        sign: shown === "(" ? "+" : shown,
      });
    throw new MathFault(after.start, after.end, "math.sign-needs-value", {
      sign: shown,
      example: shown === "(" ? "* (2 + 1)" : `${shown} 2`,
    });
  };

  /** Times and divide, done before plus and minus. */
  const product = (after: ScriptRawToken): ScriptMathSide => {
    let left = primary(after);
    for (;;) {
      const sign = raw[at];
      if (!isSign(sign, "*", "/")) return left;
      at += 1;
      left = {
        math: sign.value === "*" ? "*" : "/",
        left,
        right: primary(sign),
      };
    }
  };

  const sum = (after: ScriptRawToken): ScriptMathSide => {
    let left = product(after);
    for (;;) {
      const sign = raw[at];
      if (isSign(sign, "+", "-")) {
        at += 1;
        left = {
          math: sign.value === "+" ? "+" : "-",
          left,
          right: product(sign),
        };
        continue;
      }
      if (sign && isMinusNumber(sign)) {
        minusAt = at;
        left = { math: "-", left, right: product(sign) };
        continue;
      }
      return left;
    }
  };

  /** Reads the sum that starts at `at` into one token. */
  const fold = () => {
    const first = raw[at];
    const value = sum(first);
    const place = {
      line: first.line,
      start: first.start,
      end: raw[at - 1].end,
    };
    if (typeof value === "number")
      out.push({ type: "number", value, percent: false, ...place });
    else if (isScriptMath(value)) out.push({ type: "math", value, ...place });
    else if (isScriptCallGroup(value))
      out.push({ type: "group", tokens: value.call, ...place });
    else if ("variable" in value)
      out.push({ type: "variable", value: value.variable, ...place });
  };

  try {
    while (at < raw.length) {
      const token = raw[at];
      if (token.type === "symbol") {
        if (token.value === ",") {
          out.push({
            type: "word",
            value: ",",
            line: token.line,
            start: token.start,
            end: token.end,
          });
          at += 1;
        } else if (token.value === "(") {
          let nesting = 1;
          let end = at + 1;
          for (; end < raw.length && nesting > 0; end += 1) {
            if (isSign(raw[end], "(")) nesting += 1;
            else if (isSign(raw[end], ")")) nesting -= 1;
          }
          const inner = raw.slice(at + 1, end - 1);
          const condition = inner.some(
            (part) =>
              part.type === "word" &&
              !part.binding &&
              ["is", "equals", "and", "or", "not"].includes(part.value),
          );
          if (nesting === 0 && condition) {
            if (outside >= SCRIPT_MATH_MAX_DEPTH)
              throw new MathFault(
                token.start,
                raw[end - 1].end,
                "math.too-deep",
                { max: SCRIPT_MATH_MAX_DEPTH },
              );
            const tokens = foldScriptMath(
              inner,
              problems,
              shared,
              outside + 1,
              say,
            );
            if (tokens.some((part) => part.type === "broken"))
              throw new MathFault(token.start, raw[end - 1].end, "");
            out.push({
              type: "group",
              condition: true,
              tokens,
              line: token.line,
              start: token.start,
              end: raw[end - 1].end,
            });
            at = end;
          } else fold();
        } else if (token.value === "-") {
          // A "-" on its own, with no value after it, was always skipped.
          if (startsValue(at + 1)) fold();
          else at += 1;
        } else if (token.value === ")")
          throw new MathFault(token.start, token.end, "math.stray-close");
        else
          throw new MathFault(
            token.start,
            token.end,
            out.at(-1)?.type === "text" ? WORDS_FAULT : "math.sign-needs-sides",
            { sign: token.value },
          );
        continue;
      }
      const length = operandLength(at);
      const next = raw[at + length];
      if (
        length > 0 &&
        (isSign(next, "+", "-", "*", "/") || isMinusNumber(next))
      ) {
        fold();
        continue;
      }
      if (
        token.type === "text" &&
        (isSign(raw[at + 1], "+", "*", "/") ||
          (isSign(raw[at + 1], "-") &&
            (startsValue(at + 2) || raw[at + 2]?.type === "text")))
      )
        throw new MathFault(token.start, raw[at + 1].end, WORDS_FAULT);
      out.push(token);
      at += 1;
    }
  } catch (fault) {
    if (!(fault instanceof MathFault)) throw fault;
    const line = raw[0].line;
    if (fault.code)
      problems.push({
        line,
        start: fault.start,
        end: fault.end,
        code: fault.code,
        ...(fault.data ? { data: fault.data } : {}),
        message: say(fault.code, fault.data),
      });
    return [
      ...plain(raw),
      { type: "broken", line, start: fault.start, end: fault.end },
    ];
  }
  return out;
}
