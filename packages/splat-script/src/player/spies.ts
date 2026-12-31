/**
 * Spies: `@spy = spy on when I start` makes a record of one of the script's
 * rules, or `@spy = spy on bake` of one of its functions, and `trigger @spy`,
 * in a rule for testing, starts that rule or function and waits for it. When
 * it is over, the record says how it went. Meanwhile the questions it asks
 * take the spy's `answers` (the specification's "Spies").
 */
import { SCRIPT_TEST_RULES } from "../core-words";
import type { ScriptArgs } from "../phrases";
import { scriptRuleKey, valuesByName } from "../read/statement-helpers";
import { scriptInside } from "../records";
import {
  isScriptList,
  isScriptPointer,
  isScriptRecord,
  NOTHING,
  SCRIPT_LIST_MOST,
  scriptValueText,
  type ScriptListItem,
  type ScriptRecord,
  type ScriptRecordValue,
  type ScriptValue,
} from "../values";
import { SCRIPT_SPIED_RULE, type Turn } from "./turn";
import type {
  ScriptEvent,
  ScriptFrame,
  ScriptPaused,
  ScriptRun,
  ScriptSpying,
} from "./types";

/** How long a spy gives its rule when it doesn't say, in seconds. */
export const SCRIPT_SPY_SECONDS = 10;

/** Why a spy's rule wasn't happy: what the spy's `error` holds. */
export const SCRIPT_SPY_ERRORS = {
  /** It was still going when its time was up, and was stopped. */
  long: "Timed out",
  /** Something else stopped it: another rule took over from it, say. */
  stopped: "Stopped",
  /** The script has no rule with the first line the spy holds. */
  missing: "No such rule",
  /** The script has no function with the name the spy holds. */
  unlearned: "No such function",
  /** It was given values it can't take: nothing was started. */
  values: "Wrong values",
  /** It asked a question, and the spy had no answer left. It was stopped. */
  unanswered: "No answer",
  /** The game wouldn't take the spy's answer to its question. It was stopped. */
  refused: "Wrong answer",
} as const;

/** A record with these names, in this order, after the ones it has. */
function withNames(
  record: ScriptRecord | undefined,
  names: readonly (readonly [string, ScriptRecordValue])[],
): ScriptRecord {
  const given = new Map(names);
  return {
    record: [
      ...(record?.record ?? []).map(
        ([name, value]) =>
          [name, given.has(name) ? given.get(name)! : value] as const,
      ),
      ...names.filter(
        ([name]) => !record?.record.some((each) => each[0] === name),
      ),
    ],
  };
}

/** A value as a record keeps it: a record holds no thing. */
function kept(value: ScriptValue): ScriptRecordValue {
  if (isScriptPointer(value)) return NOTHING;
  return isScriptList(value)
    ? (value.filter((one) => !isScriptPointer(one)) as ScriptRecordValue)
    : (value as ScriptRecordValue);
}

/** The name of the function a spy is on, when it is on one. */
function learnedOf(spy: ScriptRecord): string | undefined {
  const name = scriptInside(spy, "learned");
  return typeof name === "string" && name !== "" ? name : undefined;
}

/**
 * `@spy = spy on when I start`: the spy, before anything has started it. Its
 * `rule` is the rule's first line as the rule itself has it. A spy on a
 * function has the function's name as `learned` in its place, and `gave`
 * for what the function gives back.
 */
export function newSpy(turn: Turn, args: ScriptArgs): ScriptRecord {
  const rule = turn.program.rules.find(
    (each) =>
      scriptRuleKey({ word: each.event, args: each.args }) === args.spies,
  );
  const { learned } = args;
  return withNames(undefined, [
    learned === undefined
      ? ["rule", rule?.written ?? args.text ?? ""]
      : ["learned", learned],
    ["timeout", SCRIPT_SPY_SECONDS],
    ["answers", []],
    ["happy", false],
    ["error", NOTHING],
    ...(learned === undefined ? [] : [["gave", NOTHING] as const]),
    ["asked", []],
    ["tests", []],
  ]);
}

/** How a spy's run went, in the spy. */
function filled(
  spy: ScriptRecord,
  {
    tests = [],
    error,
    gave,
    asked = [],
    answers,
  }: {
    tests?: readonly ScriptRecord[];
    error?: string;
    gave?: ScriptValue;
    asked?: readonly string[];
    /** What is left of them. Undefined: its `answers` is as it was. */
    answers?: readonly ScriptListItem[];
  },
): ScriptRecord {
  return withNames(spy, [
    ...(answers ? [["answers", kept(answers)] as const] : []),
    ["happy", error === undefined],
    ["error", error ?? NOTHING],
    ...(learnedOf(spy) === undefined
      ? []
      : [["gave", kept(gave ?? NOTHING)] as const]),
    ["asked", asked],
    ["tests", tests],
  ]);
}

/** What `trigger @spy with …` gives: its values, read, and how they'd come. */
export type ScriptSpyGiven = {
  values: ScriptValue[];
  /** The values' names, when given by name, in the order of `values`. */
  names?: readonly string[];
  /** What a trigger with this name brings, with the values. */
  brought(key: string, token: string, values: ScriptValue[]): ScriptEvent;
};

/**
 * What a spy starts: the run, without its mark, and the @values a function
 * starts with. Or why nothing starts, in one of the spy's `error` words.
 */
function begun(
  turn: Turn,
  spy: ScriptRecord,
  given: ScriptSpyGiven,
  token: string,
): { run: ScriptRun; locals?: ScriptFrame[] } | string {
  const { program, parts } = turn;
  const learned = learnedOf(spy);
  if (learned !== undefined) {
    const known = program.learned?.get(learned);
    if (!known) return SCRIPT_SPY_ERRORS.unlearned;
    // By name they go to the function's @values of those names, in any
    // order: each value's place in what was given, put in that order.
    const places = given.values.map((_, at) => at);
    const ordered = given.names
      ? valuesByName(
          parts.splat,
          { values: places, names: given.names },
          known.params,
          learned,
        )
      : places;
    if (!Array.isArray(ordered) || ordered.length !== known.params.length)
      return SCRIPT_SPY_ERRORS.values;
    return {
      run: { rule: SCRIPT_SPIED_RULE, fn: known.fn, step: 0, counts: [] },
      locals: [
        known.params.map((param, at) => [
          param,
          given.values[ordered[at] as number] ?? NOTHING,
        ]),
      ],
    };
  }
  const written = scriptInside(spy, "rule");
  const rule = program.rules.findIndex(
    (each) => each.written === written && !SCRIPT_TEST_RULES.has(each.event),
  );
  if (rule < 0) return SCRIPT_SPY_ERRORS.missing;
  if (given.values.length === 0) return { run: { rule, step: 0, counts: [] } };
  // Only a `when "alarm"` has anything brought to it.
  const key = [...program.heard].find(([, rules]) => rules.includes(rule))?.[0];
  if (key === undefined) return SCRIPT_SPY_ERRORS.values;
  return {
    run: {
      rule,
      step: 0,
      counts: [],
      event: given.brought(key, token, given.values),
    },
  };
}

/**
 * `trigger @spy`: the rule or the function that the spy in @spy is on starts,
 * and the rule that said so waits until it is over. Where rules run side by
 * side it goes on a track of its own; otherwise the waiting rule is put by,
 * as it is for a `when "alarm"`.
 */
export function startSpy(
  turn: Turn,
  run: ScriptRun,
  variable: string,
  given: ScriptSpyGiven,
  log?: string,
): void {
  const { state, program } = turn;
  const spy = turn.variable(variable);
  if (!isScriptRecord(spy)) {
    turn.report(
      `${log ?? `trigger ${turn.shown(variable)}`}: skipped, ${turn.shown(variable)} holds no spy`,
    );
    return;
  }
  const token = `${turn.token(run)}|spy`;
  const starts = begun(turn, spy, given, token);
  if (typeof starts === "string") {
    turn.setVariable(variable, filled(spy, { error: starts }));
    if (log !== undefined)
      turn.report(`${log}: skipped, ${starts.toLowerCase()}`);
    return;
  }
  const timeout = scriptInside(spy, "timeout");
  const seconds =
    typeof timeout === "number" && Number.isFinite(timeout)
      ? Math.max(0, timeout)
      : SCRIPT_SPY_SECONDS;
  const answers = scriptInside(spy, "answers");
  const started: ScriptRun = { ...starts.run, spy: token };
  const { rule } = started;
  state.spying = {
    token,
    variable,
    startTick: turn.tick,
    ticks: turn.ticks(seconds),
    // (An `answers` that is no list has no answers, and is left as it is.)
    ...(isScriptList(answers) ? { answers } : {}),
    ...(log !== undefined && turn.logging ? { log } : {}),
  };
  if (program.tracks) {
    // A rule's own earlier run stops, as when the game starts it again.
    const same = (other: ScriptRun) =>
      rule !== SCRIPT_SPIED_RULE &&
      other.rule === rule &&
      other.event?.ref === undefined &&
      turn.parts.marks.every(
        (mark) => (other as Record<string, unknown>)[mark] === undefined,
      );
    state.tracks = [
      ...(state.tracks ?? []).filter((other) => !same(other.run)),
      { run: started, ...(starts.locals ? { locals: starts.locals } : {}) },
    ];
    // It has its go after this one's.
    turn.yielded = true;
    return;
  }
  state.paused = [...(state.paused ?? []), turn.heldRun() as ScriptPaused];
  turn.clearWaits();
  state.run = started;
  if (starts.locals) state.locals = starts.locals;
}

/** The wait for a spy, wherever it is kept, with `change` made to it. */
function changeSpying(
  turn: Turn,
  token: string,
  change: (spying: ScriptSpying) => ScriptSpying,
): void {
  const { state } = turn;
  // (A turn never changes the state before it: what is put by is shared.)
  state.paused = state.paused?.map((held) =>
    held.spying?.token === token
      ? { ...held, spying: change(held.spying) }
      : held,
  );
  for (const track of state.tracks ?? [])
    if (track.spying?.token === token) track.spying = change(track.spying);
}

/**
 * The spy whose run the running rule is part of: the run a spy started, or,
 * one rule at a time, a rule that run set off with a trigger and waits for.
 */
function spyInCharge({ state, program }: Turn): ScriptSpying | undefined {
  const token =
    state.run?.spy ??
    (program.tracks
      ? undefined
      : [...(state.paused ?? [])]
          .reverse()
          .find((held) => held.run.spy !== undefined)?.run.spy);
  if (token === undefined) return undefined;
  return (
    state.paused?.find((held) => held.spying?.token === token)?.spying ??
    state.tracks?.find((track) => track.spying?.token === token)?.spying
  );
}

/**
 * A step that asks the player something, in a run a spy started: the spy's
 * next answer is taken, as words, and given to `take`, which says whether
 * it will do. With no answer left, or one that won't do, the spy's run is
 * stopped. False when no spy is in charge or the step has nothing to ask,
 * and the step is to run as it does in a game.
 */
export function spyAnswers(
  turn: Turn,
  ask: () => string | undefined,
  take: (answer: string) => boolean,
): boolean {
  const spying = spyInCharge(turn);
  if (!spying || spying.over) return false;
  // (The step may have nothing to ask this time: then it runs as it does.)
  const question = ask();
  if (question === undefined) return false;
  const { token, answers = [], asked = [] } = spying;
  const [next, ...left] = answers;
  changeSpying(turn, token, (each) => ({
    ...each,
    ...(each.answers ? { answers: left } : {}),
    asked: asked.length < SCRIPT_LIST_MOST ? [...asked, question] : asked,
  }));
  // An answer is what the player would give: words, or what counts as them.
  const words =
    next === undefined || next === NOTHING || typeof next === "object"
      ? undefined
      : scriptValueText(next);
  if (answers.length === 0)
    stopSpied(turn, token, SCRIPT_SPY_ERRORS.unanswered);
  else if (words === undefined || !take(words))
    stopSpied(turn, token, SCRIPT_SPY_ERRORS.refused);
  return true;
}

/**
 * A spy's run can't go on, and is stopped where it is, with what it waits
 * for: the rule that waits for the spy hears why.
 */
function stopSpied(turn: Turn, token: string, error: string): void {
  const { state } = turn;
  const put = state.paused?.find((held) => held.run.spy === token);
  const spied = state.run?.spy === token ? state.run : put?.run;
  turn.parts.game.letGo?.(turn.own);
  turn.clearWaits();
  state.run = undefined;
  // What was put by for it goes too, down to the rule that waits for the spy.
  const waits = state.paused?.findIndex((held) => held.spying?.token === token);
  if (waits !== undefined && waits >= 0)
    state.paused = state.paused!.slice(0, waits + 1);
  spyOver(
    turn,
    spied ?? { rule: SCRIPT_SPIED_RULE, step: 0, counts: [], spy: token },
    error,
  );
}

/** One more `test if` a spy's rule came to, for the spy's `tests`. */
export function noteSpyTest(
  run: ScriptRun,
  passed: boolean,
  words: string,
  line: number | undefined,
): void {
  const tested = run.tested ?? [];
  if (tested.length >= SCRIPT_LIST_MOST) return;
  run.tested = [
    ...tested,
    {
      record: [
        ["happy", passed],
        ["words", words],
        ["line", line ?? NOTHING],
      ],
    },
  ];
}

/**
 * A spy's run is over: the rule that waits for it is told how it went, and
 * what a function gave back. It is one put by, or one on another track.
 */
export function spyOver(
  turn: Turn,
  run: ScriptRun,
  error?: string,
  gave?: ScriptValue,
): void {
  const { spy: token } = run;
  if (token === undefined) return;
  const over = {
    tests: run.tested ?? [],
    ...(error === undefined ? {} : { error }),
    ...(gave === undefined ? {} : { gave }),
  };
  changeSpying(turn, token, (spying) => ({ ...spying, over }));
}

/** Whether a spy's time is up: it may run for all of its last tick. */
function isLate(turn: Turn, spying: ScriptSpying): boolean {
  return turn.tick - spying.startTick > spying.ticks;
}

/**
 * The spies that rules put by are waiting for, in a script that runs one
 * rule at a time: one whose rule is gone is over, and one that has run too
 * long is stopped.
 */
export function settlePausedSpies(turn: Turn): void {
  const { state } = turn;
  for (const held of state.paused ?? []) {
    const { spying } = held;
    if (!spying || spying.over) continue;
    const { token } = spying;
    if (state.run?.spy === token) {
      if (!isLate(turn, spying)) continue;
      const { run } = state;
      turn.parts.game.letGo?.(turn.own);
      turn.clearWaits();
      state.run = undefined;
      spyOver(turn, run, SCRIPT_SPY_ERRORS.long);
      continue;
    }
    const put = state.paused?.find((other) => other.run.spy === token);
    if (put && !isLate(turn, spying)) continue;
    state.paused = state.paused?.filter((other) => other !== put);
    spyOver(
      turn,
      put?.run ?? { rule: -1, step: 0, counts: [], spy: token },
      put ? SCRIPT_SPY_ERRORS.long : SCRIPT_SPY_ERRORS.stopped,
    );
  }
}

/**
 * The spy the running rule waits for: when its rule is over, the spy is
 * filled in and the rule goes on. Side by side, this is also where a rule
 * that has run too long is stopped.
 */
export function settleSpying(turn: Turn): void {
  const { state } = turn;
  let { spying } = state;
  if (!spying) return;
  if (!spying.over) {
    const track = state.tracks?.find(
      (other) => other.run.spy === spying!.token,
    );
    if (track && !isLate(turn, spying)) return;
    state.tracks = state.tracks?.filter((other) => other !== track);
    spying = {
      ...spying,
      over: {
        tests: track?.run.tested ?? [],
        error: track ? SCRIPT_SPY_ERRORS.long : SCRIPT_SPY_ERRORS.stopped,
      },
    };
  }
  delete state.spying;
  const { variable, over, log, startTick, asked, answers } = spying;
  const spy = turn.variable(variable);
  turn.setVariable(
    variable,
    filled(isScriptRecord(spy) ? spy : { record: [] }, {
      ...over!,
      ...(asked ? { asked } : {}),
      ...(answers ? { answers } : {}),
    }),
  );
  if (log !== undefined)
    turn.report(
      `${log}: ${over!.error === undefined ? "done" : over!.error.toLowerCase()} after ${turn.since(startTick)}`,
    );
}
