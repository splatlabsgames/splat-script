/**
 * Slow changes: a number on its way from one value to another between two
 * ticks ("my opacity is 50% over 2 seconds"). Plain values, so a glide can
 * be kept in a script's state.
 */
import { scriptTimingValue, type ScriptTiming } from "../timing";

/** A value going from `from` to `to` between two ticks; at once when they're the same. */
export type ScriptGlide = {
  from: number;
  to: number;
  startTick: number;
  endTick: number;
  /** How it speeds up and slows down ("with ease-in"); steady when absent. */
  timing?: ScriptTiming;
  /**
   * The word's limits. A timing curve can overshoot (a cubic-bezier's
   * numbers outside 0 to 1), so the value along the way stays inside them.
   */
  min?: number;
  max?: number;
};

/** Where a glide is at `tick`. */
export function scriptGlideValue(glide: ScriptGlide, tick: number): number {
  if (tick >= glide.endTick || glide.endTick <= glide.startTick)
    return glide.to;
  if (tick <= glide.startTick) return glide.from;
  const done = scriptTimingValue(
    glide.timing,
    (tick - glide.startTick) / (glide.endTick - glide.startTick),
  );
  const value = glide.from + (glide.to - glide.from) * done;
  if (glide.min !== undefined && value < glide.min) return glide.min;
  if (glide.max !== undefined && value > glide.max) return glide.max;
  return value;
}
