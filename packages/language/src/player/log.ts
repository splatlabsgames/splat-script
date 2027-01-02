/**
 * The script log and script tests: what lines with `log` in front, and
 * `test if …` lines, tell the one writing the script. Nothing is worked out
 * for either unless something listens, so they cost nothing in a game
 * people are playing.
 */

/** One line of the script log. */
export type ScriptLogLine = {
  /** Whose script wrote it (ScriptWorld.who). */
  who: string;
  text: string;
  /** The game's time when it was written, in seconds. */
  seconds: number;
  /**
   * The script asked for this line, with `log`. Absent: the player says it, of
   * what a step did or why it did nothing.
   */
  said?: true;
};

export type ScriptLogListener = (line: ScriptLogLine) => void;

export type ScriptLog = {
  /**
   * Sends every line to `listen` until the returned function is called.
   * One listener at a time: a new one takes over.
   */
  listen(listen: ScriptLogListener): () => void;
  /** Whether anything is listening, so a line can skip its work. */
  on(): boolean;
  write(line: ScriptLogLine): void;
  /**
   * A warning about the game rather than a step (two things with one ID),
   * written once while the log is on, however often it comes up.
   */
  warnOnce(key: string, line: ScriptLogLine): void;
};

export function createScriptLog(): ScriptLog {
  let listener: ScriptLogListener | undefined;
  const warned = new Set<string>();
  return {
    listen(listen) {
      listener = listen;
      warned.clear();
      return () => {
        if (listener === listen) listener = undefined;
      };
    },
    on: () => listener !== undefined,
    write: (line) => listener?.(line),
    warnOnce(key, line) {
      if (!listener || warned.has(key)) return;
      warned.add(key);
      listener(line);
    },
  };
}

/** What a `test if …` line found. */
export type ScriptTestResult = {
  /** Whose script ran it (ScriptWorld.who). */
  who: string;
  /** The test in words: its own name, or else its check as written. */
  text: string;
  passed: boolean;
  /** The game's time when it ran, in seconds. */
  seconds: number;
};

export type ScriptTestListener = (result: ScriptTestResult) => void;

export type ScriptTests = {
  /** Starts listening; call what it returns to stop. */
  listen(listen: ScriptTestListener): () => void;
  on(): boolean;
  write(result: ScriptTestResult): void;
};

export function createScriptTests(): ScriptTests {
  const listeners = new Set<ScriptTestListener>();
  return {
    listen(listen) {
      listeners.add(listen);
      return () => {
        listeners.delete(listen);
      };
    },
    on: () => listeners.size > 0,
    write(result) {
      for (const listen of listeners) listen(result);
    },
  };
}
