/** Explicit save migration, kept out of normal parsing and play. */
import { SCRIPT_PLAIN_WORD } from "../lexer";
import { SCRIPT_COMPILER_VERSION, type ScriptProgram } from "../player/program";
import type { ScriptGame, ScriptRun, ScriptState } from "../player/types";
import type { VocabularyWas } from "../vocabulary";
import { migrationExecutionMatches } from "./equivalence";

/** Names that changed, old to new. */
type Names = Readonly<Record<string, string>>;

/** What the players before this one called what is now `broadcasting`. */
const OLD_BROADCASTING = "triggering";
/** The names the language gave things in generation 2, old to new. */
const OLD_NAMES: Names = {
  trigger: "broadcast",
  stopTriggering: "stopMessage",
  stop_triggering: "stop_message",
  [OLD_BROADCASTING]: "broadcasting",
};
/**
 * The words that changed from generation 2 to 3, wherever they stand.
 * "trigger id" was the sender, and its ID as words: `{sender}`, "sender id".
 */
const CHANGED_WORDS =
  /trigger id|sender id|message target|trigger|broadcast|sender/gi;

/**
 * A program's steps with the words that changed between generations made
 * one word, so that two layouts differ only where their steps do. What the
 * words mean was compared when the script was converted.
 */
function sameWords(value: unknown, names: Names): unknown {
  if (Array.isArray(value))
    return value.map((entry) => sameWords(entry, names));
  if (typeof value === "string")
    return (names[value] ?? value)
      .replaceAll(SCRIPT_PLAIN_WORD, "")
      .replace(CHANGED_WORDS, "message");
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, sameWords(entry, names)]),
  );
}

/**
 * A program as the player of an older generation made it: today's shape,
 * but for what has a new name or is new.
 */
type OlderProgram = {
  key: number;
  owner: unknown;
  setup: unknown;
  rules: unknown;
  functions: readonly unknown[];
  rulesAt?: number;
  tracks: boolean;
  tellable: ReadonlyMap<string, { fn: number; params: string[] }>;
  allowed: ReadonlySet<string>;
};

/** A script's saved state as an older player left it. */
type OlderState = {
  program: number;
  compilerVersion?: number;
  [field: string]: unknown;
};

/** Compare the actual instruction layout, including function/rule indexes. */
function continuationLayout(program: OlderProgram, names: Names) {
  return sameWords(
    {
      owner: program.owner,
      setup: program.setup,
      // (Where a rule is found among the rules is new, and is no step.)
      rules: program.rules,
      // A rule's steps have a second place after the functions, for the lines
      // that start a rule. No older program has those, and no saved run is
      // in one.
      functions: program.functions.slice(
        0,
        program.rulesAt ?? program.functions.length,
      ),
      tracks: program.tracks,
      tellable: [...program.tellable].sort(([a], [b]) => a.localeCompare(b)),
    },
    names,
  );
}

/** A saved state's fields under the names they have now. */
function renamedState<Game extends ScriptGame>(
  state: ScriptState<Game>,
  after: ScriptProgram,
): ScriptState<Game> {
  const renameKeys = <Held extends object>(held: Held): Held =>
    Object.fromEntries(
      Object.entries(held).map(([key, entry]) => [
        key === OLD_BROADCASTING ? "broadcasting" : key,
        entry,
      ]),
    ) as Held;
  // A rule the game started at one thing had the thing as its sender. Now
  // the game is the sender, and the thing is what the rule happened at.
  const heard = new Set([...after.heard.values()].flat());
  const run = (held: ScriptRun<Game>): ScriptRun<Game> => {
    const { event, ...rest } = held;
    if (!event || heard.has(held.rule)) return held;
    const {
      key: _key,
      token: _token,
      values: _values,
      names: _names,
      sentBy: _sentBy,
      depth: _depth,
      ...at
    } = event;
    return { ...rest, at } as ScriptRun<Game>;
  };
  // A rule that is kept while it isn't its turn: its run, and its waits.
  const kept = <Kept extends { run: ScriptRun<Game> }>(held: Kept): Kept => ({
    ...renameKeys(held),
    run: run(held.run),
  });
  const next = renameKeys(state);
  return {
    ...next,
    ...(next.run ? { run: run(next.run) } : {}),
    ...(next.paused ? { paused: next.paused.map(kept) } : {}),
    ...(next.tracks ? { tracks: next.tracks.map(kept) } : {}),
    ...(next.effects
      ? {
          effects: next.effects.map((effect) =>
            (effect as { kind: string }).kind === "trigger"
              ? ({ ...effect, kind: "broadcast" } as typeof effect)
              : effect,
          ),
        }
      : {}),
  };
}

/** Validate the one-instruction continuation made by the player's toldCode. */
function validateToldContinuation<Game extends ScriptGame>(
  state: ScriptState<Game>,
  before: OlderProgram,
  after: ScriptProgram,
): void {
  const told = state.told;
  if (!told?.code) return;
  const [instruction] = told.code;
  if (
    told.code.length === 1 &&
    instruction?.op === "call" &&
    told.name !== undefined
  ) {
    const old = before.tellable.get(told.name);
    const next = after.tellable.get(told.name);
    const values = told.values ?? [];
    const names = told.names;
    const validNames =
      !names ||
      (names.length === values.length &&
        new Set(names).size === names.length &&
        names.every((name) => old?.params.includes(name)));
    const ordered = names
      ? old?.params.map((name) => values[names.indexOf(name)])
      : values;
    if (
      old &&
      next &&
      validNames &&
      ordered?.length === old.params.length &&
      (!names || names.length === old.params.length) &&
      migrationExecutionMatches(old, next) &&
      migrationExecutionMatches(instruction, {
        op: "call",
        ...old,
        values: ordered,
      })
    )
      return;
  }
  if (
    told.code.length === 1 &&
    instruction?.op === "do" &&
    told.command &&
    before.allowed.has(told.command.word) &&
    after.allowed.has(told.command.word) &&
    migrationExecutionMatches(instruction, { op: "do", ...told.command })
  )
    return;
  throw new Error(
    "The saved script contains unverified embedded told instructions; migrate that continuation explicitly.",
  );
}

/**
 * Upgrade only a proven identical instruction layout, from a program of
 * generation 1 or 2 (`before`, made by that generation's player) to today's.
 * Preserve every host field, pending effect, local, timer, message and wait
 * under the name it has now; no initializer is run again.
 * Layout changes need a separately reviewed frame translation, never a reset.
 * `was` is what the game's own words were called then (Vocabulary.was).
 */
export function migrateScriptState<Game extends ScriptGame = ScriptGame>(
  saved: OlderState,
  before: OlderProgram,
  after: ScriptProgram,
  was?: Pick<VocabularyWas, "ids">,
): ScriptState<Game> {
  // (An older state has today's fields, some under an older name.)
  const state = saved as ScriptState<Game>;
  if (
    state.compilerVersion === SCRIPT_COMPILER_VERSION &&
    state.program === after.key
  )
    return state;
  if (
    state.compilerVersion !== undefined &&
    ![1, 2].includes(saved.compilerVersion!)
  )
    throw new Error(
      "The saved script is not a legacy state for this migration.",
    );
  if (state.program !== before.key)
    throw new Error(
      "The saved script does not match the captured legacy program.",
    );
  // The language may have gained words since, but not lost one: some have
  // a new name, the language's own or the game's.
  const names = { ...OLD_NAMES, ...was?.ids };
  if (
    ![...before.allowed].every((word) =>
      after.allowed.has(names[word] ?? word),
    ) ||
    !migrationExecutionMatches(
      continuationLayout(before, names),
      continuationLayout(after, names),
    )
  )
    throw new Error(
      "Compiled instruction positions changed; the saved script needs a reviewed frame translation.",
    );
  validateToldContinuation(state, before, after);
  return {
    ...renamedState(state, after),
    program: after.key,
    programIdentity: state.programIdentity ?? before.key,
    compilerVersion: SCRIPT_COMPILER_VERSION,
  };
}
