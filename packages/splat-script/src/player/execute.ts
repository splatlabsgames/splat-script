/**
 * Goes through a rule's or function's instructions (program.ts) one at a
 * time, until one takes time or the tick's share is used up.
 */
import { SCRIPT_WORD_DEPTH, type ScriptCounter } from "../ast";
import { scriptBuiltinValue } from "../builtins";
import type { ScriptCondition } from "../conditions";
import { scriptIdKey, variableOfScriptId } from "../ids";
import { SIBLINGS_ID_KEY } from "../lexer";
import {
  isScriptList,
  isScriptPointer,
  isScriptRecord,
  NOTHING,
  SCRIPT_LIST_MOST,
  type ScriptList,
  scriptNumber,
  type ScriptRecord,
  type ScriptValue,
  scriptValueWritten,
} from "../values";
import { SCRIPT_REPEAT_FOREVER, SCRIPT_REPEAT_LIMITS } from "../words";
import { conditionHolds, explainCondition } from "./conditions";
import { readFile } from "./files";
import { spyOver, startSpy } from "./spies";
import {
  type ScriptCheckPart,
  type ScriptInstruction,
  scriptInstructionLine,
} from "./program";
import { scriptLogValue } from "./reports";
import {
  COUNT_AT,
  COUNT_BY,
  COUNT_OF,
  countPart,
  EACH_MEMBERS,
  idOfWho,
  isCountFrame,
  SCRIPT_NO_THING,
  SCRIPT_TOLD_RULE,
  type Turn,
} from "./turn";
import type {
  ScriptEvent,
  ScriptFrame,
  ScriptRun,
  ScriptSender,
} from "./types";

/** How many messages deep one can be set off inside another's "when". */
export const SCRIPT_MESSAGE_DEPTH = 8;

/**
 * A "repeat all {Ghosts}" counts too, from 0, under a name no @variable can
 * have.
 */
const EACH_COUNTER: ScriptCounter = { name: " each", from: 0, to: 0 };

type Does<Op extends ScriptInstruction["op"]> = Extract<
  ScriptInstruction,
  { op: Op }
>;

export function runSteps(turn: Turn): void {
  const { state, parts } = turn;
  while (
    state.run &&
    !state.ended &&
    !turn.busy() &&
    !turn.yielded &&
    !turn.full &&
    turn.budget > 0 &&
    (!parts.together || parts.together.left > 0)
  ) {
    const { run } = state;
    if (run.pending) turn.finished(run);
    turn.budget -= 1;
    if (parts.together) parts.together.left -= 1;
    const code = codeOf(turn, run);
    const instruction = code?.[run.step];
    if (!instruction || instruction.op === "return")
      giveBack(turn, instruction);
    else runInstruction(turn, run, instruction, code!);
  }
}

function codeOf(
  { program, state }: Turn,
  run: ScriptRun,
): readonly ScriptInstruction[] | undefined {
  if (run.fn !== undefined) return program.functions[run.fn];
  return run.rule === SCRIPT_TOLD_RULE
    ? state.told?.code
    : program.rules[run.rule]?.code;
}

function runInstruction(
  turn: Turn,
  run: ScriptRun,
  instruction: Exclude<ScriptInstruction, { op: "return" }>,
  code: readonly ScriptInstruction[],
): void {
  switch (instruction.op) {
    case "do":
      // It can't start yet: asked again next tick, from here.
      if (turn.parts.game.notYet?.(turn.own, instruction.word)) {
        turn.yielded = true;
        return;
      }
      run.step += 1;
      turn.line = scriptInstructionLine(instruction);
      if (instruction.args.local) turn.makeLocal(instruction.args.variable!);
      if (instruction.log !== undefined && turn.logging)
        turn.loggedStep(instruction, instruction.log);
      else turn.apply(instruction.word, instruction.args);
      return;
    case "repeat":
      if (instruction.each) startEach(turn, run, instruction);
      else if (instruction.counter) startCount(turn, run, instruction);
      else startRepeat(turn, run, instruction);
      return;
    case "loop":
      goRound(turn, run, instruction, code);
      return;
    case "break":
      run.counts.pop();
      if (instruction.counter) turn.leaveCount();
      run.step = instruction.to;
      return;
    case "until": {
      const done = check(turn, run, instruction, (said, done) =>
        done ? `${said}, so done` : `${said}, so time ${untilRound(run)}`,
      );
      if (done) {
        run.counts.pop();
        run.step = instruction.to;
      } else run.step += 1;
      return;
    }
    case "branch": {
      const holds = check(turn, run, instruction, (said) =>
        // A "repeat until" check's part that isn't true: round again.
        instruction.part?.round ? `${said}, so time ${untilRound(run)}` : said,
      );
      run.step = holds ? run.step + 1 : instruction.otherwise;
      return;
    }
    case "jump":
      run.step = instruction.to;
      return;
    case "builtin":
      runBuiltin(turn, run, instruction);
      return;
    case "read":
      readFile(turn, turn.token(run), instruction);
      return;
    case "call":
      callFunction(turn, run, instruction);
      return;
    case "broadcast":
      broadcast(turn, run, instruction);
      return;
    case "stopMessage":
      run.step += 1;
      if (run.event) turn.parts.together?.stopped.add(run.event.token);
      return;
    case "tell":
      tell(turn, run, instruction);
      return;
  }
}

/**
 * "give back": its value, read while the function's own @values are still
 * there; one that ends without it gives back nothing. Then on from its
 * call. At the end of a rule's own steps, the rule is done.
 */
function giveBack(turn: Turn, instruction: Does<"return"> | undefined): void {
  const { state } = turn;
  const run = state.run!;
  const given = instruction ? turn.value(instruction.value) : NOTHING;
  if (instruction?.log !== undefined)
    turn.report(`${instruction.log}: gives back ${scriptLogValue(given)}`);
  const back = run.calls?.at(-1);
  if (!back) {
    state.run = undefined;
    // What the rule made local goes with it.
    state.locals = undefined;
    // A spy started it: the rule that waits hears that it came to its end,
    // and what a function gave back.
    spyOver(turn, run, undefined, given);
    return;
  }
  run.calls = run.calls!.length > 1 ? run.calls!.slice(0, -1) : undefined;
  // A started rule is over: the rule that started it has its own sender,
  // message and target again.
  if (back.rule) {
    delete run.event;
    Object.assign(run, back.rule);
  }
  run.fn = back.fn;
  run.step = back.step;
  run.counts = back.counts;
  run.results = resultsWith(back.results, back.into, given);
  // Its @values go, and any "repeat for" it was counting in.
  let left = state.locals ?? [];
  while (isCountFrame(left.at(-1))) left = left.slice(0, -1);
  left = left.slice(0, -1);
  state.locals = left.length > 0 ? left : undefined;
}

/** A line's results so far, with what one more function gave back. */
function resultsWith(
  results: ScriptValue[] | undefined,
  into: number | undefined,
  given: ScriptValue,
): ScriptValue[] | undefined {
  if (into === undefined) return results;
  const next = [...(results ?? [])];
  while (next.length < into) next.push(NOTHING);
  next[into] = given;
  return next;
}

/** What the line being run needed is there. */
export function fillResult(
  run: ScriptRun,
  into: number | undefined,
  value: ScriptValue,
): void {
  run.results = resultsWith(run.results, into, value);
}

/** A check in the steps: whether it's true, and its line in the log. */
function check(
  turn: Turn,
  run: ScriptRun,
  {
    condition,
    log,
    part,
  }: { condition: ScriptCondition; log?: string; part?: ScriptCheckPart },
  said: (explained: string, holds: boolean) => string,
): boolean {
  const holds = conditionHolds(turn, condition, run);
  if (
    log !== undefined &&
    turn.logging &&
    (part?.logWhen === undefined || part.logWhen === holds)
  )
    turn.report(
      `${log}: ${said(explainCondition(turn, part?.explain ?? condition, run), holds)}`,
    );
  return holds;
}

/** A "repeat until"'s round: its count goes down from forever, one a round. */
function untilRound(run: Pick<ScriptRun, "counts">): number {
  return (
    SCRIPT_REPEAT_FOREVER - (run.counts.at(-1) ?? SCRIPT_REPEAT_FOREVER) + 1
  );
}

function countFrame(
  name: string,
  at: number,
  by: number,
  rounds: number,
): ScriptFrame {
  return [
    [name, at],
    [COUNT_AT, at],
    [COUNT_BY, by],
    [COUNT_OF, rounds],
  ];
}

/**
 * A "repeat for … in"'s own @variables for the round at `at` (from 0): the
 * value it's on, and its place in the list, from 1, or its name.
 */
function eachNamed(
  name: string | undefined,
  index: string | undefined,
  members: ScriptList | ScriptRecord,
  at: number,
): ScriptFrame {
  const frame: ScriptFrame = [];
  // A record: its name, and what is under it.
  if (isScriptRecord(members)) {
    const [key, value] = members.record[at] ?? ["", NOTHING];
    if (name !== undefined) frame.push([name, value]);
    if (index !== undefined) frame.push([index, key]);
    return frame;
  }
  if (name !== undefined) frame.push([name, members[at] ?? NOTHING]);
  if (index !== undefined) frame.push([index, at + 1]);
  return frame;
}

/**
 * "repeat all {Ghosts}": the members now, in order; none skips it.
 * "repeat for @month in @months": a list's values as it starts, so changing
 * the list inside doesn't skip or repeat any.
 */
function startEach(turn: Turn, run: ScriptRun, repeat: Does<"repeat">): void {
  const { id, name, index } = repeat.each!;
  const found = turn.members(id);
  // "repeat all" goes through things, and a record has none.
  const members = isScriptRecord(found)
    ? name === undefined
      ? []
      : found
    : found.slice(0, SCRIPT_LIST_MOST);
  const rounds = isScriptRecord(members)
    ? members.record.length
    : members.length;
  if (repeat.log !== undefined && turn.logging)
    turn.report(
      `${repeat.log}: ${
        rounds === 0
          ? "none, so skipped"
          : name !== undefined
            ? `@${name} is ${scriptLogValue(eachNamed(name, undefined, members, 0)[0]![1])}, time 1 of ${rounds}`
            : `${rounds} of them, number 1`
      }`,
    );
  if (rounds === 0) {
    run.step = repeat.end + 1;
    return;
  }
  enterRepeat(turn, run, repeat, rounds, [
    ...countFrame(EACH_COUNTER.name, 0, 1, rounds),
    [EACH_MEMBERS, members],
    ...eachNamed(name, index, members, 0),
  ]);
}

/**
 * "repeat for @count from 1 to 5 by 2": the ends and step now. It counts
 * down when "from" is bigger, and always goes round once.
 */
function startCount(turn: Turn, run: ScriptRun, repeat: Does<"repeat">): void {
  const { name, from, to, by } = repeat.counter!;
  const start = turn.keptNumber(scriptNumber(turn.value(from)));
  const finish = turn.keptNumber(scriptNumber(turn.value(to)));
  // What it counts by, read now, must be more than 0, as one written in
  // must: the ends say which way it counts.
  const size = by === undefined ? 1 : scriptNumber(turn.value(by));
  if (!(size > 0)) {
    turn.report(
      `${repeat.log ?? `repeat for ${turn.shown(name)}`}: it counts by ${scriptLogValue(size)}, which isn't more than 0, so it was skipped`,
    );
    run.step = repeat.end + 1;
    return;
  }
  const total = Math.floor(Math.abs(finish - start) / size + 1e-9) + 1;
  if (repeat.log !== undefined)
    turn.report(
      `${repeat.log}: @${name} is ${scriptLogValue(start)}, time 1 of ${total}`,
    );
  enterRepeat(
    turn,
    run,
    repeat,
    total,
    countFrame(name, start, finish < start ? -size : size, total),
  );
}

/** Into a repeat that counts: its frame, and its first round. */
function enterRepeat(
  turn: Turn,
  run: ScriptRun,
  repeat: Does<"repeat">,
  rounds: number,
  frame: ScriptFrame,
): void {
  turn.state.locals = [...(turn.state.locals ?? []), frame];
  // Like "repeat forever", once a tick when nothing takes time.
  turn.rounds.add(repeat);
  run.counts.push(rounds);
  run.step += 1;
}

/**
 * "repeat @count times": the variable now, kept within the limits; none, or
 * words, is 0, and the loop is skipped.
 */
function startRepeat(turn: Turn, run: ScriptRun, repeat: Does<"repeat">): void {
  const times =
    typeof repeat.times === "number"
      ? repeat.times
      : Math.min(
          SCRIPT_REPEAT_LIMITS.max,
          Math.round(
            scriptNumber(
              "result" in repeat.times
                ? turn.value(repeat.times)
                : repeat.times.math !== undefined
                  ? turn.value(repeat.times.math)
                  : turn.variable(repeat.times.variable),
            ),
          ),
        );
  if (repeat.log !== undefined)
    turn.report(
      `${repeat.log}: ${times < 1 ? "0 times, so skipped" : times === SCRIPT_REPEAT_FOREVER ? "time 1" : `time 1 of ${times}`}`,
    );
  if (times < 1) {
    run.step = repeat.end + 1;
    return;
  }
  if (times === SCRIPT_REPEAT_FOREVER) turn.rounds.add(repeat);
  run.counts.push(times);
  run.step += 1;
}

/** The end of a repeat's steps: round again, or out of it. */
function goRound(
  turn: Turn,
  run: ScriptRun,
  { start }: Does<"loop">,
  code: readonly ScriptInstruction[],
): void {
  const left = (run.counts.at(-1) ?? 1) - 1;
  const instruction = code[start];
  const repeat = instruction?.op === "repeat" ? instruction : undefined;
  const counting = repeat?.counter ?? (repeat?.each ? EACH_COUNTER : undefined);
  if (left <= 0) {
    run.counts.pop();
    if (counting) turn.leaveCount();
    run.step += 1;
    return;
  }
  if (repeat && (repeat.times === SCRIPT_REPEAT_FOREVER || counting)) {
    // A whole round this tick with no step that took time: it goes round
    // again next tick, from here.
    if (turn.rounds.has(repeat)) {
      turn.yielded = true;
      return;
    }
    turn.rounds.add(repeat);
  }
  if (repeat && counting) countOn(turn, repeat, counting, left);
  else if (repeat?.log !== undefined)
    turn.report(
      `${repeat.log}: ${
        repeat.times === SCRIPT_REPEAT_FOREVER
          ? "again"
          : typeof repeat.times === "number"
            ? `time ${repeat.times - left + 1} of ${repeat.times}`
            : `again, ${left - 1} more after this`
      }`,
    );
  run.counts[run.counts.length - 1] = left;
  run.step = start + 1;
}

/** "repeat for": on by its step, from where the count was up to. */
function countOn(
  turn: Turn,
  repeat: Does<"repeat">,
  counting: ScriptCounter,
  left: number,
): void {
  const { state } = turn;
  const frames = state.locals ?? [];
  const frame = frames.at(-1);
  if (!frame || !isCountFrame(frame)) return;
  const at = turn.keptNumber(
    countPart(frame, COUNT_AT) + countPart(frame, COUNT_BY),
  );
  // "repeat for @number, @month in @months": the next value, and its place.
  const { each } = repeat;
  const members = frame.find(([name]) => name === EACH_MEMBERS)?.[1];
  const named = new Map(
    each &&
      members !== undefined &&
      (isScriptList(members) || isScriptRecord(members))
      ? eachNamed(each.name, each.index, members, at)
      : [],
  );
  state.locals = [
    ...frames.slice(0, -1),
    frame.map(([name, value]): [string, ScriptValue] =>
      name === counting.name || name === COUNT_AT
        ? [name, at]
        : named.has(name)
          ? [name, named.get(name)!]
          : [name, value],
    ),
  ];
  if (repeat.log === undefined || !turn.logging) return;
  const total = countPart(frame, COUNT_OF);
  const value =
    each?.name === undefined ? at : (named.get(each.name) ?? NOTHING);
  turn.report(
    `${repeat.log}: @${each?.name ?? counting.name} is ${scriptLogValue(value)}, time ${total - left + 1} of ${total}`,
  );
}

/** A built-in function, like "the date": worked out at once. */
function runBuiltin(
  turn: Turn,
  run: ScriptRun,
  { id, values, result, log }: Does<"builtin">,
): void {
  const { game } = turn.parts;
  const given = values.map((value) => turn.value(value));
  const value = turn.kept(
    scriptBuiltinValue(
      id,
      given,
      game.now?.() ?? new Date(),
      turn.roll("one"),
      game.timeZone?.(),
    ),
  );
  const list = given[1] ?? NOTHING;
  // A record or a list in a list holds no thing: one a variable brings is
  // left out, and the log says so.
  if (turn.logging && (id === "written_record" || id === "written_list")) {
    const thing = given.find((one, at) =>
      id === "written_record"
        ? at % 2 === 1 &&
          (isScriptPointer(one) ||
            (isScriptList(one) && one.some(isScriptPointer)))
        : isScriptList(one) && one.some(isScriptPointer),
    );
    if (thing !== undefined)
      turn.report(
        `${id === "written_record" ? "A record" : "A list in a list"} can't hold ${scriptValueWritten(
          isScriptList(thing) ? thing.find(isScriptPointer)! : thing,
        )}, so ${
          id === "written_record" ? "its name holds nothing" : "it's left out"
        }. Keep its name in quotes instead`,
      );
  }
  if (log !== undefined) turn.report(`${log}: ${scriptLogValue(value)}`);
  // "item 9 of @months": past the end of the list.
  else if (
    id === "item" &&
    value === NOTHING &&
    isScriptList(list) &&
    turn.logging
  )
    turn.report(
      `There's no item ${scriptLogValue(given[0] ?? NOTHING)} in a list of ${list.length}, so it's nothing`,
    );
  run.results = resultsWith(run.results, result, value);
  run.step += 1;
}

function callFunction(turn: Turn, run: ScriptRun, call: Does<"call">): void {
  const { fn, params, values, result, log } = call;
  // Functions can call functions only so deep; past that, skipped. A rule
  // that a line starts counts as one, which stops a rule that starts itself.
  if ((run.calls?.length ?? 0) >= SCRIPT_WORD_DEPTH) {
    run.results = resultsWith(run.results, result, NOTHING);
    run.step += 1;
    return;
  }
  // "do when I start with 3": the rule's message, read before it has one.
  const message = call.rule
    ? messageFrom(
        turn,
        run,
        "",
        `${turn.token(run)}|do`,
        values.map((value) => turn.value(value)),
        call.names,
      )
    : undefined;
  const frame: ScriptFrame = params.map((param, index) => [
    param,
    turn.value(values[index]),
  ]);
  if (log !== undefined && turn.logging)
    turn.report(
      `${log}: ${
        frame.length > 0
          ? frame
              .map(([param, value]) => `@${param} is ${scriptLogValue(value)}`)
              .join(", ")
          : "started"
      }`,
    );
  turn.state.locals = [...(turn.state.locals ?? []), frame];
  run.calls = [
    ...(run.calls ?? []),
    {
      fn: run.fn,
      step: run.step + 1,
      counts: run.counts,
      ...(run.results ? { results: run.results } : {}),
      ...(result === undefined ? {} : { into: result }),
      ...(message
        ? {
            rule: {
              ...(run.event ? { event: run.event } : {}),
              ...(run.brings ? { brings: run.brings } : {}),
              ...(run.at ? { at: run.at } : {}),
            },
          }
        : {}),
    },
  ];
  run.fn = fn;
  run.step = 0;
  run.counts = [];
  run.results = undefined;
  if (!message) return;
  // A started rule has a sender and a message of its own, nothing a game's
  // event brings, and no thing it happened at.
  run.event = message;
  delete run.brings;
  delete run.at;
}

/** The message a line of this script sends, with these values. */
function messageFrom(
  turn: Turn,
  run: ScriptRun,
  key: string,
  token: string,
  values: ScriptValue[],
  names: readonly string[] | undefined,
): ScriptEvent {
  const { world } = turn;
  const who = idOfWho(world.who);
  const sender: ScriptSender = turn.parts.game.sender?.(turn.own) ?? {
    name: who,
    id: world.id ?? who,
    ref: world.id ?? who,
  };
  return {
    ...sender,
    key,
    token,
    values,
    ...(names ? { names: [...names] } : {}),
    sentBy: turn.sentBy(),
    depth: (run.event?.depth ?? 0) + 1,
  };
}

/** Values a line gave another script, for the log: ", with 2, "Hi"". */
function withValues(values: readonly ScriptValue[]): string {
  return values.length ? `, with ${values.map(scriptLogValue).join(", ")}` : "";
}

/** `broadcast "alarm"`: every script hears it, once the game hands it on. */
function broadcast(turn: Turn, run: ScriptRun, step: Does<"broadcast">): void {
  run.step += 1;
  const { state } = turn;
  const { log } = step;
  const depth = (run.event?.depth ?? 0) + 1;
  /** What a message from this script brings, with these values. */
  const brought = (key: string, token: string, values: ScriptValue[]) =>
    messageFrom(turn, run, key, token, values, step.names);
  if (step.spy !== undefined) {
    startSpy(
      turn,
      run,
      step.spy,
      {
        values: step.values.map((value) => turn.value(value)),
        ...(step.names ? { names: step.names } : {}),
        brought,
      },
      log,
    );
    return;
  }
  if (depth > SCRIPT_MESSAGE_DEPTH) {
    if (log !== undefined)
      turn.report(
        `${log}: skipped, it was set off inside ${SCRIPT_MESSAGE_DEPTH} other messages`,
      );
    return;
  }
  const values = step.values.map((value) => turn.value(value));
  const token = `${turn.token(run)}|broadcast`;
  const event = brought(step.key, token, values);
  turn.effect({ kind: "broadcast", name: step.name, event });
  const logged = log !== undefined && turn.logging;
  if (!step.go)
    state.broadcasting = {
      token,
      startTick: turn.tick,
      ...(logged ? { log } : {}),
    };
  else if (logged) turn.report(`${log}: set off${withValues(values)}`);
  // The game hands it on after this turn: the next step sees it.
  turn.yielded = true;
}

/** "{Baker} say hello": told once the game hands it on. */
function tell(turn: Turn, run: ScriptRun, told: Does<"tell">): void {
  run.step += 1;
  const { state, world } = turn;
  const { log } = told;
  const values = (told.values ?? []).map((value) => turn.value(value));
  const token = turn.token(run);
  // "all @ghosts attack": each thing the @variable holds, told on its own
  // and all waited on.
  // "all {Siblings} cheer": the same, since the game doesn't know the name.
  const each =
    told.all &&
    (variableOfScriptId(told.id) !== undefined ||
      scriptIdKey(told.id) === SIBLINGS_ID_KEY)
      ? turn.things(told.id).map((thing) => thing.ref)
      : undefined;
  if (each?.length === 0)
    turn.report(`There are none to tell, so it was skipped`);
  // "{sender} attack": the thing that sent the message.
  const id = each ? (each[0] ?? SCRIPT_NO_THING) : turn.thing(told.id);
  const command = told.command && {
    word: told.command.word,
    // Its "@range blocks" are this script's: read now.
    args: turn.withAnswers(
      turn.withNumbers(told.command.word, told.command.args),
    ),
  };
  for (const one of each ?? [id])
    turn.effect({
      kind: "tell",
      id: one,
      token,
      from: world.who ?? "A script",
      said: told.said,
      ...(told.name === undefined ? {} : { name: told.name, values }),
      ...(told.names ? { names: told.names } : {}),
      ...(command ? { command } : {}),
      ...(told.all && !each ? { all: true as const } : {}),
      ...turn.runMarks(),
    });
  const logged = log !== undefined && turn.logging;
  if (!told.go)
    state.telling = {
      id: turn.refKey(id),
      ...(each ? { ids: each.map((one) => turn.refKey(one)) } : {}),
      token,
      startTick: turn.tick,
      ...(logged
        ? { log, shown: `${told.all ? "all " : ""}{${told.id}}` }
        : {}),
    };
  else if (logged) turn.report(`${log}: told${withValues(values)}`);
  // It's told by the game after this turn: the next step sees it.
  turn.yielded = true;
}
