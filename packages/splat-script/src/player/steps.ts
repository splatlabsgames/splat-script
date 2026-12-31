/**
 * What a step does: the language's own words here, a game's as it says
 * (ScriptPlayerOptions.steps). First what every step has in common: a word
 * its owner doesn't have does nothing, "all @doors" does it to each, and
 * the slots written as @variables are read.
 */
import { readTheirVariable, SHARED_VARIABLE } from "../lexer";
import { readPathVariable } from "../paths";
import { scriptValueDumped } from "../dump";
import type { ScriptArgs, ScriptValueArg } from "../phrases";
import { scriptListClash, scriptListTakes } from "../records";
import {
  isScriptList,
  isScriptRecord,
  NOTHING,
  SCRIPT_LIST_MOST,
  type ScriptListItem,
  scriptListIndex,
  scriptNumber,
  scriptValueWritten,
} from "../values";
import { scriptWordOf, type WordDef } from "../words";
import { writeFile } from "./files";
import { newSpy, noteSpyTest, spyAnswers } from "./spies";
import { SCRIPT_NO_THING, type Turn } from "./turn";
import type { ScriptDoing, ScriptMode } from "./types";

/** The slots of a mode that say how long, not what it does. */
const MODE_TIMES = new Set(["refs", "forSeconds", "forSecondsTo"]);

export function doStep(turn: Turn, word: string, written: ScriptArgs): void {
  // Not one of its owner's words: it does nothing here.
  if (!turn.program.allowed.has(word)) return;
  const { game } = turn.parts;
  if (game.instead?.(turn.own, word, written)) return;
  // "open all @doors": the step, done to each one.
  if (written.all && written.id !== undefined) {
    const one = { ...written };
    delete one.all;
    const things = turn.things(written.id);
    if (things.length === 0)
      turn.report(`There are none to do it to, so it was skipped`);
    for (const thing of things) doStep(turn, word, { ...one, id: thing.ref });
    return;
  }
  const numbered = turn.withNumbers(word, written);
  // `hide {trigger id}`: the thing that sent the trigger.
  const args =
    numbered.id === undefined
      ? numbered
      : { ...numbered, id: turn.thing(numbered.id) };
  const def = scriptWordOf(turn.parts.splat, word);
  if (
    def.choiceFromValue &&
    args.choice === undefined &&
    args.value !== undefined
  ) {
    chooseFromValue(turn, def, args.value, written);
    return;
  }
  if (def.kind === "mode") startMode(turn, word, args);
  else if (def.own) setOwnVariable(turn, args, def.secret === true);
  else if (def.declares) startVariable(turn, args);
  else {
    const core = CORE_STEPS[word];
    if (core) core(turn, args, written);
    // "open @door", when @door points at nothing: a stage does nothing. A
    // game that steps its scripts itself is given SCRIPT_NO_THING.
    else if (!turn.parts.cast || args.id !== SCRIPT_NO_THING)
      gameStep(turn, word, args, written);
  }
}

/** A word of the game's own, done as the game says. */
function gameStep(
  turn: Turn,
  word: string,
  args: ScriptArgs,
  written: ScriptArgs,
): void {
  const step = turn.parts.game.steps?.[word];
  if (typeof step === "function") step(turn.own, args, { word, written });
  else if (step) {
    // A question in a run a spy started: the spy answers, and nobody waits.
    const { asks } = step;
    if (
      asks &&
      spyAnswers(
        turn,
        () => asks.question(turn.own, args),
        (answer) => asks.answer(turn.own, args, answer),
      )
    )
      return;
    if (turn.state.run) turn.state.doing = { word, args };
    step.start?.(turn.own, args, { word, written });
  }
}

/** Whether a step that is over when the game says so is still going. */
export function stillDoing(turn: Turn, { word, args }: ScriptDoing): boolean {
  const step = turn.parts.game.steps?.[word];
  return typeof step === "object" && step.going(turn.own, args);
}

/** "my weapon is @old": the value's words, if they're one of its choices. */
function chooseFromValue(
  turn: Turn,
  def: WordDef,
  value: ScriptValueArg,
  written: ScriptArgs,
): void {
  const held = turn.value(value);
  const said = typeof held === "boolean" ? "" : String(held).trim();
  const choice = said.toLowerCase();
  if (def.choices?.includes(choice))
    doStep(turn, def.id, { ...written, value: undefined, choice });
  else
    turn.report(
      `"${def.patterns[0]!.replace(" {choice}", "")}" can't be ${said ? `"${said}"` : "nothing"}, so it stays as it was.`,
    );
}

/** A mode goes on until another takes its place, or for as long as it says. */
function startMode(turn: Turn, word: string, args: ScriptArgs): void {
  const { state } = turn;
  const mode: ScriptMode = { word };
  for (const [slot, value] of Object.entries(args))
    if (value !== undefined && !MODE_TIMES.has(slot)) mode[slot] = value;
  state.modeFor =
    args.forSeconds === undefined
      ? undefined
      : {
          untilTick:
            turn.tick +
            turn.ticks(turn.picked(args.forSeconds, args.forSecondsTo, "for")),
          then: state.modeFor?.then ?? state.mode,
        };
  state.mode = mode;
}

/**
 * `my @x is 5`: the script's own @variable, from now on. The value is read
 * first, so "my @x is @x" copies in the game's @x.
 */
function setOwnVariable(turn: Turn, args: ScriptArgs, secret: boolean): void {
  const name = args.variable;
  // (A path here is an error already: the setting is the whole @variable.)
  if (
    !name ||
    name.startsWith(SHARED_VARIABLE) ||
    readTheirVariable(name) ||
    readPathVariable(name)
  )
    return;
  const { state } = turn;
  const value = turn.assigned(name, turn.value(args.value));
  state.mine = {
    ...state.mine,
    [name]: turn.fits(name, value) ? value : (state.mine?.[name] ?? NOTHING),
  };
  // Secret or not, as its latest "my" line says.
  const secrets = (state.secret ?? []).filter((other) => other !== name);
  if (secret) secrets.push(name);
  state.secret = secrets.length ? secrets : undefined;
}

/** `@x starts at 5`: a new game's. A value it already has is kept. */
function startVariable(turn: Turn, args: ScriptArgs): void {
  if (
    !args.variable ||
    readTheirVariable(args.variable) ||
    readPathVariable(args.variable)
  )
    return;
  const name = args.variable.startsWith(SHARED_VARIABLE)
    ? args.variable.slice(SHARED_VARIABLE.length)
    : args.variable;
  if (turn.sharedVariable(name) !== NOTHING) return;
  const value = turn.assigned(name, turn.value(args.value));
  if (turn.fits(name, value)) turn.setSharedVariable(name, value);
}

type CoreStep = (turn: Turn, args: ScriptArgs, written: ScriptArgs) => void;

/** The most letters of a value that `dump` writes. */
const DUMP_LETTERS = 10000;

/** What the language's own words do (SCRIPT_CORE_WORDS). */
const CORE_STEPS: Readonly<Record<string, CoreStep>> = {
  wait: (turn, args) =>
    turn.wait(turn.picked(args.seconds ?? 1, args.secondsTo, "wait")),
  log(turn, args) {
    if (turn.logging)
      turn.report(turn.filledIn(args.text ?? "").slice(0, 300), true);
  },
  log_value(turn, args) {
    // "log @boss": what it holds, and for a thing, what it points at.
    const asked = args.value;
    if (
      !turn.logging ||
      asked === undefined ||
      asked === null ||
      typeof asked !== "object" ||
      !("variable" in asked) ||
      asked.variable === undefined
    )
      return;
    turn.report(
      `${turn.shownVariable(asked.variable)} is ${turn.loggedValue(turn.variableAsKept(asked.variable))}`,
      true,
    );
  },
  dump(turn, args) {
    if (!turn.logging) return;
    // "dump @room": what it holds, written as a script writes it.
    const shown = scriptValueDumped(turn.value(args.value));
    turn.report(
      shown.length > DUMP_LETTERS
        ? `${shown.slice(0, DUMP_LETTERS)}\n… and ${shown.length - DUMP_LETTERS} more letters`
        : shown,
      true,
    );
  },
  test(turn, args) {
    const { tests } = turn.parts;
    const { run } = turn.state;
    // In a rule a spy started, it is one of the spy's tests too.
    const spied = run?.spy !== undefined;
    if (!args.condition || !run || (!tests.on() && !spied)) return;
    const passed = turn.holds(args.condition);
    if (tests.on())
      tests.write({
        who: turn.world.who ?? "Script",
        text: args.text ?? "",
        passed,
        seconds: turn.tick / turn.world.ticksPerSecond,
      });
    if (spied) noteSpyTest(run, passed, args.text ?? "", turn.line);
  },
  set_variable(turn, args) {
    if (args.variable)
      turn.setVariable(
        args.variable,
        turn.assigned(args.variable, turn.value(args.value)),
      );
  },
  set_whether(turn, args) {
    // "@seen is whether I see {Hero}": yes or no, now.
    if (args.variable && args.condition && turn.state.run)
      turn.setVariable(args.variable, turn.holds(args.condition));
  },
  set_spy(turn, args) {
    // "@spy = spy on when I start": a spy that nothing has started yet.
    if (args.variable) turn.setVariable(args.variable, newSpy(turn, args));
  },
  set_random(turn, args) {
    if (!args.variable) return;
    // Each end a whole number within a variable's limits; either way round
    // ("from 10 to 1" is the same as "from 1 to 10").
    const { min, max } = turn.parts.numberLimits;
    const end = (value: ScriptValueArg | undefined) =>
      Math.max(
        min,
        Math.min(max, Math.round(scriptNumber(turn.value(value ?? 0)))),
      );
    const one = end(args.value);
    const other = end(args.valueTo);
    const low = Math.min(one, other);
    const high = Math.max(one, other);
    turn.setVariable(
      args.variable,
      low + Math.floor(turn.roll("random") * (high - low + 1)),
    );
  },
  exit(turn, args) {
    turn.state.ended = {
      ...(args.text === undefined ? {} : { words: turn.filledIn(args.text) }),
      // (Within its limits already.)
      code: Math.round(args.count ?? 0),
    };
  },
  write_json: writeFile,
  goes_up_by: (turn, args) => goBy(turn, args, 1),
  goes_down_by: (turn, args) => goBy(turn, args, -1),
  add_to_list: addToList,
  set_item: setItem,
  remove_from_list: removeFromList,
  remove_item: (turn, { variable }) => {
    if (variable) turn.removeVariable(variable);
  },
};

function goBy(turn: Turn, args: ScriptArgs, way: 1 | -1): void {
  if (!args.variable) return;
  const amount = scriptNumber(turn.value(args.value));
  turn.setVariable(
    args.variable,
    turn.keptNumber(scriptNumber(turn.variable(args.variable)) + way * amount),
  );
}

/** A @variable's list to change: one value is a list of it, nothing an empty one. */
function listIn(turn: Turn, name: string): ScriptListItem[] {
  const now = turn.variable(name);
  if (isScriptList(now)) return [...now];
  // A lone yes or no starts a new list, as it always did.
  return now === NOTHING || typeof now === "boolean" ? [] : [now];
}

/** A record isn't made a list of itself: its names are set, not added. */
function isRecordNow(turn: Turn, name: string): boolean {
  if (!isScriptRecord(turn.variable(name))) return false;
  turn.report(
    `${turn.shown(name)} holds a record, not a list, so it wasn't changed`,
  );
  return true;
}

function addToList(turn: Turn, args: ScriptArgs): void {
  if (!args.variable || isRecordNow(turn, args.variable)) return;
  const list = listIn(turn, args.variable);
  const value = turn.value(args.value);
  const shown = turn.shown(args.variable);
  // A list added adds its values, but for one added to a list of lists.
  const added: ScriptListItem[] =
    isScriptList(value) && !(list.length > 0 && list.every(isScriptList))
      ? [...value]
      : scriptListTakes(list, value)
        ? [value]
        : [];
  const clash = scriptListClash(list, added);
  if (added.length === 0)
    turn.report(
      `${scriptValueWritten(value)} can't go in a list, so nothing was added to ${shown}`,
    );
  else if (clash)
    turn.report(
      `${shown} holds ${clash.holds}, and ${scriptValueWritten(value)} is ${clash.is}, so nothing was added`,
    );
  else if (list.length + added.length > SCRIPT_LIST_MOST)
    turn.report(
      `${shown} has ${list.length} values, and a list holds ${SCRIPT_LIST_MOST}, so nothing was added`,
    );
  else turn.setVariable(args.variable, turn.kept([...list, ...added]));
}

function setItem(turn: Turn, args: ScriptArgs, written: ScriptArgs): void {
  if (!args.variable || isRecordNow(turn, args.variable)) return;
  const list = listIn(turn, args.variable);
  const value = turn.value(args.value);
  const shown = turn.shown(args.variable);
  // The place as written or read now, not kept within the slot's limits, so
  // a place past either end changes nothing.
  const ref = written.refs?.count;
  const place = Math.round(
    ref ? turn.numberOf({ ...ref, times: 1 }) : (written.count ?? 0),
  );
  if (place < 1 || place > list.length) {
    turn.report(
      `There's no item ${place} in ${shown}, which has ${list.length === 1 ? "1 value" : `${list.length} values`}, so nothing was changed`,
    );
    return;
  }
  if (!scriptListTakes(list, value)) {
    turn.report(
      `${scriptValueWritten(value)} can't go in a list, so ${shown} wasn't changed`,
    );
    return;
  }
  const clash = scriptListClash(
    list.filter((_, index) => index !== place - 1),
    [value],
    list,
  );
  if (clash) {
    turn.report(
      `${shown} holds ${clash.holds}, and ${scriptValueWritten(value)} is ${clash.is}, so it wasn't changed`,
    );
    return;
  }
  list[place - 1] = value;
  turn.setVariable(args.variable, turn.kept(list));
}

function removeFromList(turn: Turn, args: ScriptArgs): void {
  if (!args.variable || isRecordNow(turn, args.variable)) return;
  const list = listIn(turn, args.variable);
  const value = turn.value(args.value);
  const at = scriptListIndex(list, value);
  if (at < 0) {
    turn.report(
      `${scriptValueWritten(value)} isn't in ${turn.shown(args.variable)}, so nothing was taken out`,
    );
    return;
  }
  list.splice(at, 1);
  turn.setVariable(args.variable, list);
}
