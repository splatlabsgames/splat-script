/**
 * Starting rules: one for an event, one for a trigger heard, and what
 * another script told this one to do; and a paused rule going on.
 */
import { valuesByName } from "../read/statement-helpers";
import { explainCondition } from "./conditions";
import { settleSpying } from "./spies";
import type { ScriptStart } from "./options";
import type { ScriptInstruction } from "./program";
import { scriptLogValue } from "./reports";
import { SCRIPT_TOLD_RULE, type Turn } from "./turn";
import type { ScriptPaused, ScriptRun, ScriptTrack } from "./types";

type Fields = Record<string, unknown>;

/**
 * A rule starts. Where rules run side by side it goes on a track of its
 * own; otherwise it takes over from whatever was running.
 */
export function startRule(
  turn: Turn,
  rule: number,
  start: ScriptStart,
  detail?: string,
): void {
  const { state, program } = turn;
  const marks: Fields = {};
  for (const mark of turn.parts.marks) {
    const value = (start.marks as Fields | undefined)?.[mark];
    if (value !== undefined) marks[mark] = value;
  }
  const run: ScriptRun = {
    rule,
    step: 0,
    counts: [],
    ...marks,
    ...(start.brings ? { brings: start.brings } : {}),
    ...(start.event ? { event: start.event } : {}),
  };
  if (program.tracks) {
    if (turn.logging)
      logStart(
        turn,
        rule,
        state.tracks?.find((other) => other.run.rule === rule)?.run,
        detail,
      );
    // Its own earlier run stops; every other rule carries on. One that
    // another player set off, or that happened at another thing, is a run
    // of its own.
    const same = (other: ScriptRun) =>
      other.rule === rule &&
      other.event?.ref === start.event?.ref &&
      turn.parts.marks.every((mark) => (other as Fields)[mark] === marks[mark]);
    const track: ScriptTrack = { run };
    state.tracks = [
      ...(state.tracks ?? []).filter((other) => !same(other.run)),
      track,
    ];
    turn.runTrack(track);
    return;
  }
  if (turn.logging) logStart(turn, rule, state.run, detail);
  // What it was told to do is cut short: whoever told it hears which rule
  // took over.
  if (state.told?.started && state.run?.rule === SCRIPT_TOLD_RULE) {
    state.toldLast = {
      token: state.told.token,
      cut: `"${program.rules[rule]!.written}"`,
    };
    state.told = undefined;
  }
  takeOver(turn, run);
}

/** A run takes the place of all the script was doing, and starts at once. */
function takeOver(turn: Turn, run: ScriptRun): void {
  const { state } = turn;
  if (state.modeFor) {
    state.mode = state.modeFor.then;
    state.modeFor = undefined;
  }
  turn.clearWaits();
  // The rules it paused for a trigger stop too.
  state.paused = undefined;
  turn.parts.game.letGo?.(turn.own);
  state.run = run;
  turn.yielded = false;
  turn.execute();
}

/**
 * A rule starting, for the script log: a logged step it cuts short, a
 * logged rule it stops, and, when it's logged itself, what set it off.
 */
function logStart(
  turn: Turn,
  index: number,
  prior: ScriptRun | undefined,
  detail: string | undefined,
): void {
  const { rules } = turn.program;
  const rule = rules[index]!;
  const again = prior?.rule === index;
  if (prior?.pending)
    turn.report(
      `${prior.pending.text}: cut short after ${turn.since(prior.pending.startTick)}, "${rule.written}" ${again ? "started again" : "took over"}`,
    );
  const old = prior ? rules[prior.rule] : undefined;
  if (old?.log && !again)
    turn.report(`"${old.written}" stopped: "${rule.written}" took over`);
  if (!rule.log) return;
  const why =
    detail ??
    (rule.event === "becomes_true" && rule.args.condition
      ? explainCondition(turn, rule.args.condition, checkRun(index))
      : turn.parts.game.explain?.event?.(turn.own, rule.event));
  const after = !old
    ? ""
    : again
      ? " (started again)"
      : ` (took over from "${old.written}")`;
  turn.report(`${rule.written}${why ? `: ${why}` : ""}${after}`);
}

/** The run a check in a rule's "when" is made for, before the rule has one. */
export function checkRun(rule: number): ScriptRun {
  return { rule, step: -1, counts: [] };
}

/**
 * Triggers it heard start their `when "alarm"` rules, in the order heard.
 * Side by side each runs on its own track; otherwise the rule that was
 * running pauses and carries on after.
 */
export function startHeard(turn: Turn): void {
  const { state, program, parts } = turn;
  const { heard } = state;
  if (!heard?.length) return;
  state.heard = undefined;
  for (const event of heard) {
    // A script stepped before this one said "stop triggering".
    if (parts.together?.stopped.has(event.token)) continue;
    for (const rule of program.heard.get(event.key) ?? []) {
      const run: ScriptRun = { rule, step: 0, counts: [], event };
      if (turn.logging && program.rules[rule]?.log)
        turn.report(
          `${program.rules[rule].written}: set off by ${event.name}${event.values.length ? `, with ${event.values.map(scriptLogValue).join(", ")}` : ""}`,
        );
      if (program.tracks) {
        const track: ScriptTrack = { run };
        state.tracks = [...(state.tracks ?? []), track];
        turn.runTrack(track);
        continue;
      }
      if (state.run)
        state.paused = [
          ...(state.paused ?? []),
          turn.heldRun() as ScriptPaused,
        ];
      turn.clearWaits();
      state.run = run;
      turn.yielded = false;
      turn.execute();
      resumePaused(turn);
    }
  }
}

/** A `when "alarm"` that's done: the rule it paused carries on. */
export function resumePaused(turn: Turn): void {
  const { state } = turn;
  while (!state.run && state.paused?.length) {
    const paused = state.paused.at(-1)!;
    state.paused =
      state.paused.length > 1 ? state.paused.slice(0, -1) : undefined;
    turn.resume(paused);
    // The spy it waited for may be over: then it goes on at once.
    settleSpying(turn);
    turn.yielded = false;
    turn.execute();
  }
}

/**
 * What another script told it to do starts, taking over like a rule: its
 * function of that name if it has one, else the step.
 */
export function startTold(turn: Turn): void {
  const { state, program } = turn;
  const { told } = state;
  if (!told || told.started) return;
  const code = toldCode(turn);
  if (!code) {
    state.toldLast = { token: told.token, cut: "not knowing how" };
    state.told = undefined;
    return;
  }
  const asked = `${told.from} told me to "${told.said}"`;
  const run: ScriptRun = { rule: SCRIPT_TOLD_RULE, step: 0, counts: [] };
  // Side by side, it runs beside its rules: nothing is cut short.
  if (program.tracks) {
    turn.report(asked);
    state.told = { ...told, started: true, code };
    const track: ScriptTrack = { run };
    state.tracks = [
      ...(state.tracks ?? []).filter(
        (other) => other.run.rule !== SCRIPT_TOLD_RULE,
      ),
      track,
    ];
    turn.runTrack(track);
    return;
  }
  if (turn.logging) {
    const prior = state.run;
    if (prior?.pending)
      turn.report(
        `${prior.pending.text}: cut short after ${turn.since(prior.pending.startTick)}, ${asked}`,
      );
    const old = prior ? program.rules[prior.rule] : undefined;
    if (old?.log) turn.report(`"${old.written}" stopped: ${asked}`);
  }
  state.told = { ...told, started: true, code };
  takeOver(turn, run);
}

/** What it was told, as steps to run; undefined when it can't do it. */
function toldCode({
  state,
  program,
  parts,
}: Turn): ScriptInstruction[] | undefined {
  const told = state.told!;
  const known =
    told.name === undefined ? undefined : program.tellable.get(told.name);
  if (known) {
    // Values given by name ("with @times is 2, @words is "Hi"") go to the
    // function's @values of those names, in any order.
    const values = told.names
      ? valuesByName(
          parts.splat,
          { values: told.values ?? [], names: told.names },
          known.params,
          told.name ?? "",
        )
      : (told.values ?? []);
    if (Array.isArray(values) && known.params.length === values.length)
      return [{ op: "call", fn: known.fn, params: known.params, values }];
  }
  return told.command
    ? [{ op: "do", word: told.command.word, args: told.command.args }]
    : undefined;
}
