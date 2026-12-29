/**
 * Reading and writing files: asking the game for one, waiting for it, and
 * what its answer gives the script. The game has the files
 * (ScriptPlayerOptions.files); what is in them, and what can go wrong with
 * them, is worked out here, so it is the same in every game.
 */
import {
  readScriptFile,
  SCRIPT_FILE_ENDINGS,
  type ScriptFileAs,
  scriptFileNameProblem,
} from "../files";
import { writeScriptJson } from "../json";
import type { ScriptArgs, ScriptValueArg } from "../phrases";
import { NOTHING, type ScriptValue } from "../values";
import { fillResult } from "./execute";
import { scriptLogValue } from "./reports";
import type { Turn } from "./turn";

/** How names are told apart: to some systems "A" and "a" are the same. */
const nameKey = (name: string) => name.toLowerCase();

/** What a file gives the script. Undefined while the game still reads it. */
export function askToRead(
  turn: Turn,
  as: ScriptFileAs,
  name: string,
  token: string,
): { value: ScriptValue } | undefined {
  const { files } = turn.parts.game;
  const answer = files?.read({ name, token }, turn.world);
  if (!answer) return undefined;
  const { broken } = turn.parts;
  const wrong = (why: string) => {
    // What is in it is somebody's: it isn't written over.
    if (as === "json") broken.add(nameKey(name));
    turn.report(`"${name}" can't be read: ${why}. It gives nothing`);
    return { value: NOTHING };
  };
  if ("problem" in answer) return wrong(answer.problem);
  if (answer.text !== null) {
    const { min, max } = turn.parts.numberLimits;
    const read = readScriptFile(answer.text, as, {
      size: turn.parts.valueMost,
      number: { min, max },
    });
    if ("why" in read)
      return wrong(
        read.line === undefined ? read.why : `line ${read.line}: ${read.why}`,
      );
    if (as === "json") broken.delete(nameKey(name));
    return { value: read.value };
  }
  if (as === "json") broken.delete(nameKey(name));
  return { value: NOTHING };
}

/** Whether the game is done with a file it was asked to write. */
function askToWrite(
  turn: Turn,
  { name, token, text }: { name: string; token: string; text: string },
): boolean {
  const answer = turn.parts.game.files?.write(
    { name, token, text },
    turn.world,
  );
  if (!answer) return false;
  if ("problem" in answer) notWritten(turn, name, answer.problem);
  return true;
}

function notWritten(turn: Turn, name: string, why: string): void {
  turn.report(`"${name}" wasn't written: ${why}`);
  // (Its line isn't "done", then.)
  if (turn.state.run) delete turn.state.run.pending;
}

/** What is wrong with a name that was worked out, in the log's words. */
function nameWrong(name: string, as: ScriptFileAs): string | undefined {
  const wrong = scriptFileNameProblem(name, as);
  return (
    wrong &&
    (wrong === "ending"
      ? `its name doesn't end in ${SCRIPT_FILE_ENDINGS[as]}`
      : "it can't be the name of a file here")
  );
}

/** "the json of "dialog.json"" on a line: the line runs once it is read. */
export function readFile(
  turn: Turn,
  token: string,
  {
    as,
    name: written,
    result,
    log,
  }: {
    as: ScriptFileAs;
    name: ScriptValueArg | undefined;
    result?: number;
    log?: string;
  },
): void {
  const run = turn.state.run!;
  run.step += 1;
  const name =
    typeof written === "string" ? turn.filledIn(written) : turn.value(written);
  const wrong =
    typeof name === "string"
      ? nameWrong(name, as)
      : "a file's name has to be words";
  if (typeof name !== "string" || wrong) {
    turn.report(
      `${typeof name === "string" ? `"${name}"` : scriptLogValue(name)} can't be read: ${wrong}. It gives nothing`,
    );
    fillResult(run, result, NOTHING);
    return;
  }
  const read = askToRead(turn, as, name, token);
  turn.state.asking = {
    does: "read",
    as,
    name,
    token,
    startTick: turn.tick,
    ...(result === undefined ? {} : { into: result }),
    ...(log !== undefined && turn.logging ? { log } : {}),
    ...(read ? { done: true, value: read.value } : {}),
  };
}

/** "write the json of @scores to "scores.json"". */
export function writeFile(turn: Turn, args: ScriptArgs): void {
  const { run } = turn.state;
  if (!run) return;
  const name = turn.filledIn(args.text ?? "");
  const wrong =
    nameWrong(name, "json") ??
    (turn.parts.broken.has(nameKey(name))
      ? "what is in it couldn't be read, so it is kept as it is"
      : undefined);
  if (wrong) {
    notWritten(turn, name, wrong);
    return;
  }
  const text = writeScriptJson(turn.value(args.value));
  const token = turn.token(run);
  const done = askToWrite(turn, { name, token, text });
  turn.state.asking = {
    does: "write",
    name,
    token,
    startTick: turn.tick,
    ...(done ? { done: true } : { text }),
  };
}

/** The file it waits for: over in a later tick, once the game has done it. */
export function settleAsking(turn: Turn): void {
  const { asking, run } = turn.state;
  if (!asking || turn.tick <= asking.startTick) return;
  if (asking.does === "write") {
    if (asking.done || askToWrite(turn, asking)) turn.state.asking = undefined;
    return;
  }
  const read = asking.done
    ? { value: asking.value ?? NOTHING }
    : askToRead(turn, asking.as, asking.name, asking.token);
  if (!read) return;
  turn.state.asking = undefined;
  if (asking.log !== undefined)
    turn.report(`${asking.log}: ${scriptLogValue(read.value)}`);
  if (run) fillResult(run, asking.into, read.value);
}
