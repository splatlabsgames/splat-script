/**
 * Spies: `@spy = spy on when I start` makes a record of one of the script's
 * rules, and `trigger @spy`, in a rule for testing, starts that rule and
 * waits for it. When the rule is over, the record says how it went (the
 * specification's "Spies").
 */
import { SCRIPT_TEST_RULES } from "../core-words";
import type { ScriptArgs } from "../phrases";
import { scriptRuleKey } from "../read/statement-helpers";
import { scriptInside } from "../records";
import {
  isScriptRecord,
  NOTHING,
  SCRIPT_LIST_MOST,
  type ScriptRecord,
  type ScriptRecordValue,
} from "../values";
import type { Turn } from "./turn";
import type { ScriptPaused, ScriptRun, ScriptSpying } from "./types";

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

/**
 * `@spy = spy on when I start`: the spy, before anything has started it. Its
 * `rule` is the rule's first line as the rule itself has it.
 */
export function newSpy(turn: Turn, args: ScriptArgs): ScriptRecord {
  const rule = turn.program.rules.find(
    (each) =>
      scriptRuleKey({ word: each.event, args: each.args }) === args.spies,
  );
  return withNames(undefined, [
    ["rule", rule?.written ?? args.text ?? ""],
    ["timeout", SCRIPT_SPY_SECONDS],
    ["happy", false],
    ["error", NOTHING],
    ["tests", []],
  ]);
}

/** How a spy's rule went, in the spy. */
function filled(
  spy: ScriptRecord,
  tests: readonly ScriptRecord[],
  error?: string,
): ScriptRecord {
  return withNames(spy, [
    ["happy", error === undefined],
    ["error", error ?? NOTHING],
    ["tests", tests],
  ]);
}

/**
 * `trigger @spy`: the rule that the spy in @spy is on starts, and the rule that
 * said so waits until it is over. Where rules run side by side it goes on
 * a track of its own; otherwise the waiting rule is put by, as it is for
 * a `when "alarm"`.
 */
export function startSpy(
  turn: Turn,
  run: ScriptRun,
  variable: string,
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
  const written = scriptInside(spy, "rule");
  const rule = program.rules.findIndex(
    (each) => each.written === written && !SCRIPT_TEST_RULES.has(each.event),
  );
  if (rule < 0) {
    turn.setVariable(variable, filled(spy, [], SCRIPT_SPY_ERRORS.missing));
    if (log !== undefined) turn.report(`${log}: skipped, no such rule`);
    return;
  }
  const timeout = scriptInside(spy, "timeout");
  const seconds =
    typeof timeout === "number" && Number.isFinite(timeout)
      ? Math.max(0, timeout)
      : SCRIPT_SPY_SECONDS;
  const token = `${turn.token(run)}|spy`;
  const started: ScriptRun = { rule, step: 0, counts: [], spy: token };
  state.spying = {
    token,
    variable,
    startTick: turn.tick,
    ticks: turn.ticks(seconds),
    ...(log !== undefined && turn.logging ? { log } : {}),
  };
  if (program.tracks) {
    // Its own earlier run stops, as when the game starts it again.
    const same = (other: ScriptRun) =>
      other.rule === rule &&
      other.event?.ref === undefined &&
      turn.parts.marks.every(
        (mark) => (other as Record<string, unknown>)[mark] === undefined,
      );
    state.tracks = [
      ...(state.tracks ?? []).filter((other) => !same(other.run)),
      { run: started },
    ];
    // It has its go after this one's.
    turn.yielded = true;
    return;
  }
  state.paused = [...(state.paused ?? []), turn.heldRun() as ScriptPaused];
  turn.clearWaits();
  state.run = started;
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
 * A spy's rule is over: the rule that waits for it is told how it went.
 * It is one put by, or one on another track.
 */
export function spyOver(turn: Turn, run: ScriptRun, error?: string): void {
  const { state } = turn;
  const { spy: token } = run;
  if (token === undefined) return;
  const over = {
    tests: run.tested ?? [],
    ...(error === undefined ? {} : { error }),
  };
  // (A turn never changes the state before it: what is put by is shared.)
  state.paused = state.paused?.map((held) =>
    held.spying?.token === token
      ? { ...held, spying: { ...held.spying, over } }
      : held,
  );
  for (const track of state.tracks ?? [])
    if (track.spying?.token === token) track.spying = { ...track.spying, over };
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
  const { variable, over, log, startTick } = spying;
  const spy = turn.variable(variable);
  turn.setVariable(
    variable,
    filled(
      isScriptRecord(spy) ? spy : { record: [] },
      over!.tests,
      over!.error,
    ),
  );
  if (log !== undefined)
    turn.report(
      `${log}: ${over!.error === undefined ? "done" : over!.error.toLowerCase()} after ${turn.since(startTick)}`,
    );
}
