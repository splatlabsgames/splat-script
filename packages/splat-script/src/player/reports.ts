/**
 * How the script log says numbers, times and values, in words kids read.
 */
import { scriptValueWritten, type ScriptValue } from "../values";

/** A number for the log: whole, or to one decimal. */
export function scriptLogNumber(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/** A length of time, from ticks: "1 second", "2.4 seconds". */
export function scriptLogDuration(
  ticks: number,
  ticksPerSecond: number,
): string {
  const seconds = scriptLogNumber(ticks / ticksPerSecond);
  return `${seconds} ${seconds === "1" ? "second" : "seconds"}`;
}

/** A value as the log shows it: 3, "words", yes, no or nothing. */
export function scriptLogValue(value: ScriptValue): string {
  return typeof value === "number"
    ? scriptLogNumber(value)
    : scriptValueWritten(value);
}
