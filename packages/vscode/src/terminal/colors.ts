// Copied from the splat command by `pnpm words`. Don't change it here.
/**
 * The colors a script can write in. What each looks like is the player's
 * own terminal's: internal/screen makes them.
 */
import {
  type PhraseHookProblem,
  type PhraseHooks,
  type PhraseToken,
  SCRIPT_RESULT_MARK,
  scriptValueText,
} from "@splatlabsgames/splat-script";

import type { Line, Part } from "./messages";

const COLORS = [
  "red",
  "yellow",
  "green",
  "blue",
  "purple",
  "cyan",
  "gray",
  "rainbow",
] as const;
export type Color = (typeof COLORS)[number];

/** No color of its own. */
const NORMAL = "normal";

/** The words a script colors things with. */
const COLORED = ["say", "cry", "my_color"];

/** The color some words name, or "normal". Undefined when they name none. */
export function colorIn(words: string): Color | typeof NORMAL | undefined {
  const name = words.trim().toLowerCase();
  return [...COLORS, NORMAL].find((color) => color === name) as
    Color | typeof NORMAL | undefined;
}

export const ALL_COLORS = `${COLORS.join(", ")} or ${NORMAL}`;

/** A line to show, of parts that can each have a color. */
export function lineOf(...parts: Part[]): Line {
  const text = parts.map((part) => part.text).join("");
  return parts.some(({ color }) => color)
    ? { kind: "out", text, parts }
    : { kind: "out", text };
}

/** The same line, for stderr. */
export const cried = (line: Line): Line => ({ ...line, kind: "cry" });

export const inColor = (text: string, color: Color | undefined): Part =>
  color ? { text, color } : { text };

const FILLED_IN = new RegExp(`[@{${SCRIPT_RESULT_MARK}]`);

const isComma = (token: PhraseToken | undefined) =>
  token?.type === "word" && token.value === ",";

export const COLOR_HOOKS: PhraseHooks = {
  // A color written out can be checked before anything runs.
  matched({ word, args: { value } }): PhraseHookProblem | undefined {
    if (!COLORED.includes(word.id) || value === undefined) return undefined;
    if (value !== null && typeof value === "object") return undefined;
    // With something to fill in, "(@color)", it is known when it runs.
    const known = typeof value !== "string" || !FILLED_IN.test(value);
    if (!known || (typeof value === "string" && colorIn(value)))
      return undefined;
    return {
      code: "terminal/no-color",
      data: { written: scriptValueText(value), colors: ALL_COLORS },
    };
  },
  // `say "Hi", green`, `cry "Oh", red`, `my color = green`: a color with no
  // quotes.
  unmatched(stage, { tokens, line }) {
    const last = tokens.at(-1);
    if (stage !== "first" || last?.type !== "word") return undefined;
    const color = colorIn(last.value);
    const [first, second] = tokens;
    const says =
      first?.type === "word" &&
      (first.value === "say" || first.value === "cry") &&
      isComma(tokens.at(-2));
    const sets =
      first?.type === "word" &&
      first.value === "my" &&
      second?.type === "word" &&
      second.value === "color";
    if (!color || !(says || sets)) return undefined;
    return {
      code: "terminal/color-quotes",
      data: { color },
      span: { start: last.start, end: last.end },
      suggestion: `${line.text.slice(0, last.start - line.start)}"${color}"`,
    };
  },
};
