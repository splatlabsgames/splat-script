/**
 * How the script log says numbers, times and values, in words kids read.
 */
import { scriptValueJson } from "../records";
import {
  isScriptRecord,
  scriptValueWritten,
  type ScriptValue,
} from "../values";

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

/** The most letters of a record that the log shows. */
const RECORD_LETTERS = 1000;

/** A value as the log shows it: 3, "words", yes, no, nothing, or a record in full. */
export function scriptLogValue(value: ScriptValue): string {
  if (isScriptRecord(value)) {
    const json = scriptValueJson(value);
    return json.length > RECORD_LETTERS
      ? `${json.slice(0, RECORD_LETTERS)}…`
      : json;
  }
  return typeof value === "number"
    ? scriptLogNumber(value)
    : scriptValueWritten(value);
}
