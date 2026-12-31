import {
  SCRIPT_CORE_WORDS,
  type SplatScript,
} from "@splatlabsgames/splat-script";

/** A test in a script: its rules for `when testing` with one name. */
export type FoundTest = {
  /** None for a plain `when testing`. */
  name?: string;
  /** The line the first of its rules is on, counted from 1. */
  line: number;
};

/** The tests in a script, in the order they are written. */
export function testsIn(
  splat: Pick<SplatScript, "parse">,
  text: string,
): FoundTest[] {
  // Most scripts have none, and reading one takes longer than this.
  if (!/^[ \t]*(log[ \t]+)?when[ \t]+testing\b/im.test(text)) return [];
  const read = splat.parse(text.replace(/\r\n?/g, "\n"), {
    owner: { traits: {} },
  });
  const tests = new Map<string | undefined, FoundTest>();
  for (const { event } of read.rules) {
    if (event.word !== SCRIPT_CORE_WORDS.testing.id) continue;
    const name =
      typeof event.args.text === "string" ? event.args.text : undefined;
    if (!tests.has(name))
      tests.set(name, {
        ...(name === undefined ? {} : { name }),
        line: event.line,
      });
  }
  return [...tests.values()];
}

/** One `test if` line, and how it went. One in a library has no place. */
export type Check = {
  text: string;
  went: "passed" | "failed" | "unchecked" | "skipped";
  file?: string;
  line?: number;
};

export type Tested = {
  is: "tested";
  /** Files are written from the folder splat ran in. Lines count from 1. */
  file: string;
  tests: {
    name: string;
    file: string;
    line: number;
    /** It is no test, but the script's `before testing` or `after testing`. */
    around?: boolean;
    passed: boolean;
    why?: string;
    checks: Check[];
  }[];
};

export type Problem = {
  is: "problem";
  file: string;
  line?: number;
  column?: number;
  endColumn?: number;
  severity: string;
  message: string;
  suggestion?: string;
};

/** A line of what `splat test --json` writes. */
export type Report =
  Tested | Problem | { is: "line"; text: string } | { is: "end" };

const KINDS = ["tested", "problem", "line", "end"];

/** Reads a line. Undefined for what a newer splat may add, and for no JSON. */
export function reportFrom(line: string): Report | undefined {
  try {
    const report = JSON.parse(line) as Report | null;
    return report && KINDS.includes(report.is) ? report : undefined;
  } catch {
    return undefined;
  }
}

/** What to say about a check, when it isn't one that passed. */
export function saysOf(check: Check): string | undefined {
  if (check.went === "failed") return `This isn't true: ${check.text}`;
  if (check.went === "unchecked")
    return `The test never got to this: ${check.text}`;
  return undefined;
}

/** Whether splat is one from before it could tell an editor about its tests. */
export function isOldSplat(said: string): boolean {
  return /no option called --(json|line)\b/.test(said);
}

/** Puts pieces of text together, and hands on each line as it is whole. */
export function lineReader(each: (line: string) => void) {
  let rest = "";
  return {
    add(piece: string) {
      const lines = (rest + piece).split("\n");
      rest = lines.pop()!;
      lines.forEach(each);
    },
    end() {
      if (rest) each(rest);
      rest = "";
    },
  };
}
