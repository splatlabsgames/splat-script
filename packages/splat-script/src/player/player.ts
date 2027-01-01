/**
 * A player: runs a game's scripts, one turn of one script at a time. Made
 * once for a game, from its language and what its words do.
 */
import { isScriptCoreWord } from "../core-words";
import type { SplatScript } from "../language";
import {
  createScriptLog,
  createScriptTests,
  type ScriptLog,
  type ScriptTests,
} from "./log";
import type { ScriptPlayerOptions } from "./options";
import {
  ScriptPrograms,
  type ScriptProgram,
  type ScriptProgramWith,
} from "./program";
import { isScriptWindowWord, scriptWindowOf } from "../window";
import type { ScriptOwner, WordDef } from "../words";
import { beginState, runTurn } from "./run";
import { ScriptStateUpgradeError } from "./state";
import {
  createScriptStage,
  type ScriptCastMember,
  type ScriptStage,
  type ScriptStageOptions,
} from "./stage";
import { type PlayerParts, vocabularyParts } from "./turn";
import { windowParts } from "./window";
import type {
  ScriptEvent,
  ScriptGame,
  ScriptNotesOf,
  ScriptState,
  ScriptWorld,
} from "./types";

/** The most steps all the scripts stepped together run in one tick. */
const STEPS_TOGETHER = 5000;

export type ScriptPlayer<Game extends ScriptGame = ScriptGame> = {
  readonly splat: SplatScript;
  /** Where the scripts' `log` lines go: `player.log.listen(…)`. */
  readonly log: ScriptLog;
  /** Where the scripts' `test if …` lines go. */
  readonly tests: ScriptTests;
  /**
   * What the vocabulary has and the game gave the player nothing for, by
   * id. A script can write these, and nothing happens. Worth a test in your
   * game, so a new word can't be forgotten: each list should be empty.
   */
  missing(): { steps: string[]; checks: string[]; properties: string[] };
  /**
   * A whole cast of scripts run together, in the order given. The simplest
   * way to run scripts: the rest of this is for a game that keeps its
   * scripts' states itself. Throws a ScriptStopsGameError when a script has
   * a problem that stops the game (ScriptProblem.stops).
   */
  stage(
    cast: readonly ScriptCastMember<Game>[],
    options?: ScriptStageOptions<Game>,
  ): ScriptStage<Game>;
  /**
   * A script made ready to run; the same text for the same owner is read
   * only once. `given`: the scripts it shares functions with. One with a
   * problem that stops the game has it in `stops`, and does nothing: a game
   * that steps its scripts itself must not start then (SplatScript.stops
   * finds it out for a whole game first).
   */
  program(
    source: string,
    owner: ScriptOwner,
    given?: ScriptProgramWith,
  ): ScriptProgram;
  /**
   * One script's turn in one tick. `before` is its state after the turn
   * before, or undefined for a script that starts now. It never throws, and
   * never changes `before`.
   */
  step(
    program: ScriptProgram,
    before: ScriptState<Game> | undefined,
    world: ScriptWorld<Game>,
  ): { state: ScriptState<Game>; notes: ScriptNotesOf<Game> };
  /**
   * Runs `work`, in which a whole tick's scripts take their turns: the
   * steps they may run are shared out between them, so a game full of busy
   * scripts can't take all the time there is.
   */
  together<Result>(work: () => Result): Result;
  /**
   * A message reaching a script: it starts on the script's next turn, when
   * the script has a `when` for it.
   */
  hear(
    state: ScriptState<Game> | undefined,
    event: ScriptEvent<Game>,
  ): ScriptState<Game> | undefined;
  /** Whether the program with this key has a rule for a message. */
  hears(program: number, name: string): boolean;
};

export function createScriptPlayer<Game extends ScriptGame = ScriptGame>(
  splat: SplatScript,
  options: ScriptPlayerOptions<Game> = {},
): ScriptPlayer<Game> {
  // Inside, a game's own types are only fields the player hands on.
  // aislop-ignore-next-line ai-slop/double-type-assertion -- a game's types can't be known here
  const given = options as unknown as ScriptPlayerOptions;
  const problems = optionProblems(splat, given);
  if (problems.length)
    throw new Error(
      `The Splat Script player for "${splat.vocabulary.name}" has ${problems.length === 1 ? "a problem" : `${problems.length} problems`}:\n` +
        problems.map((problem) => `- ${problem}`).join("\n"),
    );
  // The window's words are the language's, which does them itself.
  const window =
    scriptWindowOf(splat) && given.window
      ? windowParts(given.window)
      : undefined;
  const game: ScriptPlayerOptions = window
    ? {
        ...given,
        steps: { ...given.steps, ...window.steps },
        properties: { ...given.properties, ...window.properties },
      }
    : given;
  const parts: PlayerParts = {
    splat,
    game,
    checks: game.checks ?? {},
    properties: game.properties ?? {},
    things: game.things ?? {},
    // (A game with no step that lasts keeps no field for one.)
    waits: [
      ...(game.waits ?? []),
      ...(Object.values(game.steps ?? {}).some(
        (step) => typeof step === "object",
      )
        ? ["doing"]
        : []),
      ...(splat.features.has("files") ? ["asking"] : []),
    ],
    marks: game.marks ?? [],
    log: game.log ?? createScriptLog(),
    tests: game.tests ?? createScriptTests(),
    broken: new Set(),
    ...vocabularyParts(splat),
    together: undefined,
    cast: undefined,
  };
  const programs = new ScriptPrograms(splat, game.ownerMarks, game.sources);
  /** Programs whose script has gone wrong, so each is reported only once. */
  const wrong = new WeakSet<ScriptProgram>();

  const step = (
    program: ScriptProgram,
    before: ScriptState | undefined,
    world: ScriptWorld,
  ) => {
    // A script that has ended the game does nothing more.
    if (before?.ended)
      return { state: before, notes: game.notes?.(world) ?? {} };
    try {
      const done = runTurn(parts, program, before, world);
      if (done.state.ended) game.exit?.(done.state.ended, world);
      return done;
    } catch (error) {
      if (game.onError) game.onError(error, world);
      else if (!wrong.has(program)) {
        wrong.add(program);
        // (The language is built without a console of its own to name.)
        (
          globalThis as { console?: { error(...said: unknown[]): void } }
        ).console?.error(`${world.who ?? "A script"} could not run`, error);
      }
      return {
        // Keep the original save intact; a failed upgrade must never replay setup.
        state:
          error instanceof ScriptStateUpgradeError && before
            ? before
            : beginState(parts, program, world),
        notes: game.notes?.(world) ?? {},
      };
    }
  };

  const player: ScriptPlayer = {
    splat,
    log: parts.log,
    tests: parts.tests,
    missing: () => missingParts(splat, game),
    stage: (cast, given) => createScriptStage(player, parts, cast, given),
    program: (source, owner, given) => programs.program(source, owner, given),
    step,
    together(work) {
      // Already inside one, `work` shares it.
      if (parts.together) return work();
      parts.together = { left: STEPS_TOGETHER, stopped: new Set() };
      try {
        return work();
      } finally {
        parts.together = undefined;
      }
    },
    hear(state, event) {
      if (!state || !programs.hears(state.program, event.key)) return state;
      return { ...state, heard: [...(state.heard ?? []), event] };
    },
    hears: (program, name) => programs.hears(program, name),
  };
  // aislop-ignore-next-line ai-slop/double-type-assertion -- handed back with the game's own types
  return player as unknown as ScriptPlayer<Game>;
}

/** Whether a word is the language's to do, and not the game's. */
function isLanguagesOwn(splat: SplatScript, word: WordDef): boolean {
  return (
    word.own === true ||
    word.declares === true ||
    isScriptCoreWord(word.id) ||
    isScriptWindowWord(splat, word.id)
  );
}

/** What a game could give its player, and hasn't. */
function missingParts(splat: SplatScript, game: ScriptPlayerOptions) {
  const { checks = [], properties = [] } = splat.vocabulary;
  const without = (ids: readonly string[], given: object | undefined) =>
    ids.filter((id) => !Object.hasOwn(given ?? {}, id));
  return {
    steps: without(
      splat.words
        .filter(
          (word) =>
            word.kind !== "event" &&
            word.kind !== "mode" &&
            !isLanguagesOwn(splat, word),
        )
        .map((word) => word.id),
      game.steps,
    ),
    checks: without(
      checks.map((check) => check.id),
      game.checks,
    ),
    properties: without(
      properties.map((property) => property.key),
      game.properties,
    ),
  };
}

/**
 * What is wrong with a game's parts: a name its vocabulary doesn't have,
 * which nothing would ever call. A slip is found when the game starts, not
 * when a script does nothing.
 */
function optionProblems(
  splat: SplatScript,
  {
    steps,
    checks,
    properties,
    sources,
    files,
    exit,
    window,
  }: ScriptPlayerOptions,
): string[] {
  const { vocabulary } = splat;
  const problems: string[] = [];
  if (splat.features.has("import") && !sources)
    problems.push(
      `sources: the "import" feature is on, so say where a library's text comes from.`,
    );
  if (splat.features.has("files") && !files)
    problems.push(
      `files: the "files" feature is on, so say how a script's files are read and written.`,
    );
  if (splat.features.has("exit") && !exit)
    problems.push(
      `exit: the "exit" feature is on, so say how a script ends the game.`,
    );
  if (scriptWindowOf(splat) && !window)
    problems.push(
      `window: the "window" feature is on and the game has a window, so say what its settings do.`,
    );
  if (scriptWindowOf(splat)?.placed && window && !window.placed)
    problems.push(
      `window.placed: the game's window shows things at a place, so say where each is.`,
    );
  const words = new Map(splat.words.map((word) => [word.id, word]));
  for (const id of Object.keys(steps ?? {})) {
    const word = words.get(id);
    if (!word) problems.push(`steps: no word has the id "${id}".`);
    else if (word.kind === "event")
      problems.push(`steps: "${id}" is an event. Start it with turn.fire.`);
    else if (word.kind === "mode")
      problems.push(
        `steps: "${id}" is a mode. It is kept in the state's mode.`,
      );
    else if (isLanguagesOwn(splat, word))
      problems.push(`steps: the language does "${id}" itself.`);
  }
  // (A vocabulary's hooks can read checks it doesn't list.)
  if (!vocabulary.hooks?.checks) {
    const kinds = new Set(vocabulary.checks?.map((check) => check.id));
    for (const kind of Object.keys(checks ?? {}))
      if (!kinds.has(kind))
        problems.push(`checks: no check has the id "${kind}".`);
  }
  const keys = new Set(vocabulary.properties?.map((property) => property.key));
  for (const key of Object.keys(properties ?? {}))
    if (!keys.has(key))
      problems.push(`properties: no property has the key "${key}".`);
    else if (scriptWindowOf(splat) && key.startsWith("window."))
      problems.push(`properties: the language reads "${key}" itself.`);
  return problems;
}
