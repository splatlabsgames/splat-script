/**
 * Timing functions for Splat Script:
 * how a move or a glide speeds up and slows down, written as CSS writes
 * them (`ease-in`, `cubic-bezier(0.55, 0, 1, 0.45)`, `linear(0, 0.3 20%,
 * 1)`, `steps(4)`), so anything copied from a generator works. A timing
 * turns how far through its time a move is (0 to 1) into how far along
 * its way it should be (0 to 1, or a little past either end for a curve
 * that overshoots). It never changes the way itself.
 */
import { scriptOwnWords, type ScriptSay } from "./messages";
import type { ScriptProblemData } from "./problems";
import type { ScriptToken } from "./tokens";

export type ScriptTiming =
  | { kind: "bezier"; x1: number; y1: number; x2: number; y2: number }
  /** CSS `linear(…)`: stops as [how far through, how far along], in order. */
  | { kind: "linear"; stops: [number, number][] }
  | { kind: "steps"; count: number; position: StepsPosition };

export type StepsPosition =
  "jump-start" | "jump-end" | "jump-none" | "jump-both";

/** The CSS keywords, and what each stands for. */
export const SCRIPT_TIMING_KEYWORDS: Record<string, ScriptTiming> = {
  linear: {
    kind: "linear",
    stops: [
      [0, 0],
      [1, 1],
    ],
  },
  ease: { kind: "bezier", x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 },
  "ease-in": { kind: "bezier", x1: 0.42, y1: 0, x2: 1, y2: 1 },
  "ease-out": { kind: "bezier", x1: 0, y1: 0, x2: 0.58, y2: 1 },
  "ease-in-out": { kind: "bezier", x1: 0.42, y1: 0, x2: 0.58, y2: 1 },
};

/** The function names a timing can be written with. */
export const SCRIPT_TIMING_FUNCTIONS = ["cubic-bezier", "linear", "steps"];

/** For the help and the word list: each way of writing a timing. */
export const SCRIPT_TIMING_WORDS: readonly { example: string; help: string }[] =
  [
    {
      example: "with ease-in",
      help: "Start slowly and speed up. Also “ease-out” (slow down at the end), “ease-in-out”, “ease” and “linear” (steady).",
    },
    {
      example: "with cubic-bezier(0.55, 0, 1, 0.45)",
      help: "A curve of your own, as CSS writes it: the four numbers from any cubic-bezier generator.",
    },
    {
      example: "with linear(0, 0.3 20%, 1)",
      help: "A list of points to pass through, as CSS writes it. A number over 1 overshoots and comes back.",
    },
    {
      example: "with steps(4)",
      help: "Move in jerks: this many equal steps.",
    },
  ];

const STEPS_POSITIONS: Record<string, StepsPosition> = {
  "jump-start": "jump-start",
  start: "jump-start",
  "jump-end": "jump-end",
  end: "jump-end",
  "jump-none": "jump-none",
  "jump-both": "jump-both",
};

/** A function written in a script, "cubic-bezier(0.55, 0, 1, 0.45)". */
export type ScriptFunctionToken = Extract<ScriptToken, { type: "function" }>;

/**
 * A timing, or why the function isn't one: the message's code, the facts
 * it was filled in with, and its words (`error`).
 */
export type TimingRead =
  | { timing: ScriptTiming }
  | {
      code: string;
      data?: ScriptProblemData;
      error: string;
      suggestion?: string;
    };

/** Whether a word on its own names a timing ("ease-in"). */
export function isTimingKeyword(word: string): boolean {
  return Object.hasOwn(SCRIPT_TIMING_KEYWORDS, word);
}

/** A number argument, or undefined. */
function numberArg(
  part: ScriptFunctionToken["args"][number] | undefined,
): number | undefined {
  const [only, extra] = part ?? [];
  return only?.type === "number" && !only.percent && extra === undefined
    ? only.value
    : undefined;
}

/** Reads a function written in a script as a timing, or says what's wrong. */
export function readTimingFunction(
  token: ScriptFunctionToken,
  say: ScriptSay = scriptOwnWords,
): TimingRead {
  const { name, args } = token;
  const wrong = (
    code: string,
    suggestion?: string,
    data?: ScriptProblemData,
  ): TimingRead => ({
    code,
    ...(data ? { data } : {}),
    error: say(code, data),
    ...(suggestion === undefined ? {} : { suggestion }),
  });
  if (name === "cubic-bezier") {
    const numbers = args.map(numberArg);
    if (numbers.length !== 4 || numbers.some((value) => value === undefined))
      return wrong("timing.bezier-numbers", "cubic-bezier(0.25, 0.1, 0.25, 1)");
    const [x1, y1, x2, y2] = numbers as number[];
    if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1)
      return wrong("timing.bezier-range");
    return { timing: { kind: "bezier", x1, y1, x2, y2 } };
  }
  if (name === "steps") {
    const count = numberArg(args[0]);
    const [positionWord, extra] = args[1] ?? [];
    const position =
      positionWord === undefined
        ? "jump-end"
        : positionWord.type === "word" && extra === undefined
          ? Object.hasOwn(STEPS_POSITIONS, positionWord.value)
            ? STEPS_POSITIONS[positionWord.value]
            : undefined
          : undefined;
    if (
      count === undefined ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 100 ||
      args.length > 2
    )
      return wrong("timing.steps-count", "steps(4)");
    if (!position) return wrong("timing.steps-position");
    if (count === 1 && position === "jump-none")
      return wrong("timing.steps-never");
    return { timing: { kind: "steps", count, position } };
  }
  if (name === "linear") {
    // Each part: a number, then up to two percents (CSS: a stop may name
    // where it starts and where it ends).
    const stops: [number | null, number][] = [];
    for (const part of args) {
      const [value, ...rest] = part;
      if (value?.type !== "number" || value.percent || rest.length > 2)
        return wrong("timing.linear-part");
      const positions = rest.map((token) =>
        token.type === "number" && token.percent ? token.value / 100 : NaN,
      );
      if (positions.some(Number.isNaN)) return wrong("timing.linear-percent");
      if (positions.length === 0) stops.push([null, value.value]);
      for (const position of positions) stops.push([position, value.value]);
    }
    if (stops.length < 2)
      return wrong("timing.linear-numbers", "linear(0, 0.5 20%, 1)");
    return { timing: { kind: "linear", stops: placeLinearStops(stops) } };
  }
  return wrong("timing.unknown", undefined, { name });
}

/**
 * Fills in the stops CSS leaves out: the first is at 0, the last at 1,
 * and ones between known places are spread evenly. Places never go
 * backwards.
 */
function placeLinearStops(
  stops: [number | null, number][],
): [number, number][] {
  const placed: (number | null)[] = stops.map(([at]) => at);
  if (placed[0] === null) placed[0] = 0;
  if (placed[placed.length - 1] === null) placed[placed.length - 1] = 1;
  let index = 0;
  while (index < placed.length) {
    if (placed[index] !== null) {
      index += 1;
      continue;
    }
    let next = index;
    while (placed[next] === null) next += 1;
    const from = placed[index - 1] as number;
    const to = placed[next] as number;
    const gap = next - index + 1;
    for (let fill = index; fill < next; fill += 1)
      placed[fill] = from + ((to - from) * (fill - index + 1)) / gap;
    index = next;
  }
  let highest = -Infinity;
  return stops.map(([, value], at) => {
    highest = Math.max(highest, placed[at] as number);
    return [highest, value];
  });
}

/** The x or y of a cubic Bézier through (0,0), (a), (b), (1,1) at t. */
function bezierAxis(t: number, a: number, b: number): number {
  const mt = 1 - t;
  return 3 * mt * mt * t * a + 3 * mt * t * t * b + t * t * t;
}

/** The t at which the curve's x is `x`: Newton's method, then bisection. */
function bezierParameter(x: number, x1: number, x2: number): number {
  let t = x;
  for (let round = 0; round < 8; round += 1) {
    const mt = 1 - t;
    const slope =
      3 * mt * mt * x1 + 6 * mt * t * (x2 - x1) + 3 * t * t * (1 - x2);
    if (Math.abs(slope) < 1e-6) break;
    const error = bezierAxis(t, x1, x2) - x;
    if (Math.abs(error) < 1e-6) return t;
    t -= error / slope;
  }
  let low = 0;
  let high = 1;
  t = x;
  for (let round = 0; round < 24; round += 1) {
    const here = bezierAxis(t, x1, x2);
    if (Math.abs(here - x) < 1e-6) return t;
    if (here < x) low = t;
    else high = t;
    t = (low + high) / 2;
  }
  return t;
}

/**
 * How far along (0 to 1, or past an end for a curve that overshoots) a
 * timing puts something that is `progress` (0 to 1) through its time. No
 * timing is a steady, straight line.
 */
export function scriptTimingValue(
  timing: ScriptTiming | undefined,
  progress: number,
): number {
  const t = Math.min(1, Math.max(0, progress));
  if (!timing) return t;
  if (t <= 0) return timing.kind === "linear" ? timing.stops[0][1] : 0;
  if (t >= 1)
    return timing.kind === "linear"
      ? timing.stops[timing.stops.length - 1][1]
      : 1;
  switch (timing.kind) {
    case "bezier":
      return bezierAxis(
        bezierParameter(t, timing.x1, timing.x2),
        timing.y1,
        timing.y2,
      );
    case "steps": {
      const { count, position } = timing;
      const step = Math.floor(t * count);
      switch (position) {
        case "jump-end":
          return step / count;
        case "jump-start":
          return (step + 1) / count;
        case "jump-none":
          return step / (count - 1);
        case "jump-both":
          return (step + 1) / (count + 1);
        // A position nobody knows steps like "jump-end".
        default:
          return step / count;
      }
    }
    case "linear": {
      const { stops } = timing;
      if (t <= stops[0][0]) return stops[0][1];
      for (let index = 1; index < stops.length; index += 1) {
        const [at, value] = stops[index];
        if (t > at) continue;
        const [from, start] = stops[index - 1];
        if (at <= from) return value;
        return start + ((value - start) * (t - from)) / (at - from);
      }
      return stops[stops.length - 1][1];
    }
  }
}

/** A timing as a kid would write it, for messages and the fix button. */
export function timingText(timing: ScriptTiming): string {
  for (const [word, known] of Object.entries(SCRIPT_TIMING_KEYWORDS))
    if (JSON.stringify(known) === JSON.stringify(timing)) return word;
  switch (timing.kind) {
    case "bezier":
      return `cubic-bezier(${timing.x1}, ${timing.y1}, ${timing.x2}, ${timing.y2})`;
    case "steps":
      return timing.position === "jump-end"
        ? `steps(${timing.count})`
        : `steps(${timing.count}, ${timing.position})`;
    case "linear":
      return `linear(${timing.stops
        .map(([at, value]) => `${value} ${Math.round(at * 100)}%`)
        .join(", ")})`;
  }
}
