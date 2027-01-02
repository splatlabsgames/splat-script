/**
 * Changing a block's line (see blocks.ts): what each number may be, the
 * endings it can pick from, and the line written back with the change.
 * Every change is to the line's text, so a block keeps its indent and
 * comment, and the reader checks it as it would anything typed.
 */
import { blockTokenStart, type BlockLine } from "./blocks";
import { scriptIdKey } from "./ids";
import type { SplatScript } from "./language";
import {
  commentStart,
  lexScript,
  readPropertyVariable,
  readTheirVariable,
  SHARED_VARIABLE,
} from "./lexer";
import { groupLines, scriptLogLead } from "./lines";
import { scriptTokenVariables } from "./math";
import { variablesRead } from "./paths";
import { readScriptPhrase } from "./phrases";
import type { ScriptProblem } from "./problems";
import {
  SCRIPT_GLIDE_LIMITS,
  SCRIPT_MODE_FOR_LIMITS,
  SCRIPT_REPEAT_LIMITS,
  scriptArgLimits,
  scriptKindLimits,
  scriptWordOf,
  type ScriptArgLimits,
  type ScriptOwner,
} from "./words";

/** How a number slot can change: its limits, and how far − and + go. */
export type NumberSlot = ScriptArgLimits & { step: number };

/** The unit words of the language's own slots. */
const CORE_UNITS: readonly [string, readonly string[]][] = [
  ["seconds", ["second", "seconds", "sec", "secs", "s"]],
  ["percent", ["percent"]],
];

/** How far − and + move the language's own slots, when not by 1. */
const CORE_STEPS: readonly [string, number][] = [["seconds", 0.5]];

/** What one of the language's own slots starts as, when an ending adds it. */
const CORE_SLOT_STARTS: Readonly<Record<string, string>> = {
  seconds: "2 seconds",
  percent: "50%",
  value: "1",
  text: '"Hi!"',
  variable: "@score",
  answers: "yes or no",
};

/**
 * Words an ending can have besides those that make it one, in every game:
 * "for", "within", and "per" ("2 turns per second"). A game's units count
 * too.
 */
const CORE_FILLER_WORDS = [
  "for",
  "over",
  "within",
  "very",
  "times",
  "time",
  "per",
];

/** What changing a block's line knows of one game: all of it data. */
type EditTables = {
  /** Each slot's unit words, in the order a unit is looked up. */
  units: readonly [string, readonly string[]][];
  /** Slots written where their unit is another's: "jump … up 3 blocks". */
  placed: readonly [string, { line: string; after: string }][];
  /** Slots whose number can be written with no unit: "turn 90". */
  bare: readonly string[];
  /** How far − and + move each slot, when not by 1. */
  steps: ReadonlyMap<string, number>;
  /** What a slot of each kind starts as, when an ending adds it. */
  slotStarts: readonly [string, string][];
  /** The entities' IDs as a pattern writes them. */
  entityIds: ReadonlySet<string>;
  /** The entities' IDs as keys. */
  entityKeys: ReadonlySet<string>;
  /** Words an ending can have besides those that make it one. */
  fillerWords: ReadonlySet<string>;
};

function tablesOf(splat: SplatScript): EditTables {
  return splat.kept("block-edits", () => {
    const { vocabulary } = splat;
    const numbers = Object.entries(vocabulary.argKinds ?? {}).flatMap(
      ([kind, def]) => (def.type === "number" ? [[kind, def] as const] : []),
    );
    const units: [string, readonly string[]][] = [
      ...CORE_UNITS,
      ...numbers.flatMap(([kind, def]): [string, readonly string[]][] => {
        const words = def.units ?? def.unit;
        return words ? [[kind, words]] : [];
      }),
    ];
    const entities = vocabulary.entities ?? [];
    return {
      units,
      placed: numbers.flatMap(
        ([kind, def]): [string, { line: string; after: string }][] =>
          def.where ? [[kind, def.where]] : [],
      ),
      bare: numbers.flatMap(([kind, def]) => (def.bare ? [kind] : [])),
      steps: new Map([
        ...CORE_STEPS,
        ...numbers.flatMap(([kind, def]): [string, number][] =>
          def.step === undefined ? [] : [[kind, def.step]],
        ),
      ]),
      slotStarts: [
        ...Object.entries(CORE_SLOT_STARTS),
        ...numbers.flatMap(([kind, def]): [string, string][] =>
          def.example === undefined ? [] : [[kind, def.example]],
        ),
      ],
      entityIds: new Set(entities.map((entity) => entity.id)),
      entityKeys: new Set(entities.map((entity) => scriptIdKey(entity.id))),
      fillerWords: new Set([
        ...CORE_FILLER_WORDS,
        ...units.flatMap(([, words]) => words),
        ...(vocabulary.colors?.units ?? []),
      ]),
    };
  });
}

/**
 * The limits on the number at `start` on a block's line, from the words
 * around it: "for 2 seconds", "repeat 3 times", "5 blocks"…
 */
export function numberSlot(
  splat: SplatScript,
  line: BlockLine,
  start: number,
  word?: string,
): NumberSlot {
  const t = tablesOf(splat);
  const at = line.tokens.findIndex(
    (token) => blockTokenStart(line, token) === start,
  );
  const token = line.tokens[at];
  const named = (index: number) => {
    const part = line.tokens[index];
    return part?.type === "word" ? part.value : undefined;
  };
  // The top of a range, "for 2 to 4 seconds": the same slot as its bottom.
  const inRange =
    named(at - 1) === "to" && line.tokens[at - 2]?.type === "number";
  const before = inRange ? at - 2 : at;
  if (named(before - 1) === "for")
    return { ...SCRIPT_MODE_FOR_LIMITS, step: 0.5 };
  if (named(before - 1) === "over")
    return { ...SCRIPT_GLIDE_LIMITS, step: 0.5 };
  // "repeat until @count is 5", "repeat for @count from 1 to 50": their
  // numbers aren't how many times.
  if (named(0) === "repeat" && named(1) !== "until" && named(1) !== "for")
    return { ...SCRIPT_REPEAT_LIMITS, step: 1 };
  let kind: string | undefined =
    token?.type === "number" && token.percent ? "percent" : undefined;
  // The bottom of a range, "2 to 4 seconds", takes its unit from the top.
  const unit =
    named(at + 1) === "to" && line.tokens[at + 2]?.type === "number"
      ? named(at + 3)
      : named(at + 1);
  // A slot written where its unit is another's: a jump's "up 3 blocks" is
  // how high it goes.
  kind ??= t.placed.find(
    ([, where]) => named(before - 1) === where.after && named(0) === where.line,
  )?.[0];
  if (!kind && unit)
    kind = t.units.find(([, words]) => words.includes(unit))?.[0];
  const known = word ? scriptWordOf(splat, word) : undefined;
  // A number with no unit, on a word that takes one written so: "turn 90".
  kind ??= t.bare.find((each) =>
    known?.patterns.some((pattern) => pattern.includes(`{${each}}`)),
  );
  kind ??= "value";
  const limits = known
    ? scriptArgLimits(splat, known, kind)
    : scriptKindLimits(splat, kind);
  return { ...limits, step: t.steps.get(kind) ?? 1 };
}

/** A number as a script writes it: kept in its limits, and no "2.0". */
export function slotNumber(value: number, slot: NumberSlot): string {
  const kept = Math.min(slot.max, Math.max(slot.min, value));
  return String(Math.round(kept * 100) / 100);
}

/** A line with one of its slots written another way. */
export function withSlot(
  raw: string,
  slot: { start: number; end: number },
  text: string,
): string {
  return raw.slice(0, slot.start) + text + raw.slice(slot.end);
}

/**
 * Where a line's words are: after its indent and any "log" in front of
 * them, before any comment.
 */
function wordsRange(raw: string): { start: number; end: number } {
  const at = commentStart(raw);
  const code = (at < 0 ? raw : raw.slice(0, at)).trimEnd();
  const indent = code.length - code.trimStart().length;
  return {
    start: indent + scriptLogLead(code.slice(indent)),
    end: code.length,
  };
}

/** A block's line with "log " put in front of its words, or taken off. */
export function withLog(raw: string, on: boolean): string {
  const [first, ...rest] = raw.split("\n");
  const indent = first.length - first.trimStart().length;
  const lead = scriptLogLead(first.slice(indent));
  if (on === lead > 0) return raw;
  const changed = on
    ? `${first.slice(0, indent)}log ${first.slice(indent)}`
    : first.slice(0, indent) + first.slice(indent + lead);
  return [changed, ...rest].join("\n");
}

/** A line with its words changed, keeping its indent and comment. */
export function withWords(raw: string, words: string): string {
  const range = wordsRange(raw);
  return raw.slice(0, range.start) + words + raw.slice(range.end);
}

/** One line's tokens, read on their own. */
function readLine(splat: SplatScript, words: string) {
  const lexed = lexScript(splat, words);
  const [line] = groupLines(splat, lexed.tokens, lexed.lines);
  return lexed.problems.length || !line || line.broken ? undefined : line;
}

/** Whether words read as `word`, with nothing wrong. */
function readsAs(
  splat: SplatScript,
  words: string,
  word: string,
  owner: ScriptOwner,
) {
  const line = readLine(splat, words);
  if (!line) return false;
  const problems: ScriptProblem[] = [];
  const call = readScriptPhrase(
    splat,
    line.tokens,
    { ...line.text, number: 1 },
    [scriptWordOf(splat, word).kind],
    owner,
    problems,
  );
  return call?.word === word && problems.length === 0;
}

/** Endings any word may take, when it reads with them. */
const ANY_ENDINGS = [
  "for 2 seconds",
  "slowly",
  "quickly",
  "over 2 seconds",
  "with ease-in",
  "with ease-out",
];

/** Words that make an ending worth offering to take off. */
const ENDING_WORDS = new Set(["slowly", "quickly", "with"]);

/** A way to add to a block's line, or take a part of it off. */
export type BlockEnding = { label: string; words: string };

/**
 * What a block's line can add ("within 3 blocks", "for 2 seconds") or take
 * off again. Each still reads as the same word, with no problems.
 */
export function blockEndings(
  splat: SplatScript,
  line: BlockLine,
  word: string,
  owner: ScriptOwner,
): { add: BlockEnding[]; remove: BlockEnding[] } {
  const t = tablesOf(splat);
  const range = wordsRange(line.raw);
  const words = line.raw.slice(range.start, range.end);
  const add: BlockEnding[] = [];
  const remove: BlockEnding[] = [];
  if (line.broken || !readsAs(splat, words, word, owner))
    return { add, remove };
  const lower = words.toLowerCase();
  const offer = (longer: string) => {
    const extra = longer.slice(words.length).trim();
    if (
      longer.toLowerCase().startsWith(`${lower} `) &&
      !add.some((ending) => ending.label === extra) &&
      readsAs(splat, longer, word, owner)
    )
      add.push({ label: extra, words: longer });
  };
  for (const pattern of scriptWordOf(splat, word).patterns) {
    if (!pattern.includes("{")) continue;
    let filled = pattern;
    for (const [kind, start] of t.slotStarts)
      filled = filled.replaceAll(`{${kind}}`, start);
    // "when I see {Hero}" is "when I see the {Hero}" written without "the".
    if (!filled.toLowerCase().startsWith(`${lower} `))
      filled = filled.replace(/\bthe (?=\{)/gi, "");
    // A slot still unfilled has nothing to start as. An entity's ID
    // ("{Hero}") is the pattern's own words.
    const unfilled = [...filled.matchAll(/\{(\w+)\}/g)].some(
      ([, name]) => !t.entityIds.has(name!),
    );
    if (unfilled || !filled.toLowerCase().startsWith(`${lower} `)) continue;
    // Keep the line's own words; add only what the pattern has after them.
    offer(words + filled.slice(words.length));
  }
  for (const ending of ANY_ENDINGS) offer(`${words} ${ending}`);

  const tokens = readLine(splat, words)?.tokens ?? [];
  for (let keep = tokens.length - 1; keep >= 1; keep -= 1) {
    const shorter = words.slice(0, tokens[keep]!.start).trimEnd();
    // Only an ending comes off: "for 2 seconds", "slowly", "3 blocks"; never
    // the word's own words ("chase {Hero}" keeps its "{Hero}").
    const cut = tokens.slice(keep);
    const worth =
      cut.every(
        (token) =>
          (token.type !== "word" &&
            !(
              token.type === "id" && t.entityKeys.has(scriptIdKey(token.value))
            )) ||
          ENDING_WORDS.has(token.value) ||
          t.fillerWords.has(token.value) ||
          token.value.startsWith("ease"),
      ) &&
      cut.some(
        (token) => token.type !== "word" || ENDING_WORDS.has(token.value),
      );
    if (!worth || !readsAs(splat, shorter, word, owner)) continue;
    if (!remove.some((ending) => ending.words === shorter))
      remove.push({
        label: words.slice(shorter.length).trim(),
        words: shorter,
      });
  }
  return { add, remove };
}

/** The @variables a script uses, by name, in the order they first appear. */
export function scriptVariables(splat: SplatScript, source: string): string[] {
  const names = new Set<string>();
  for (const name of scriptTokenVariables(
    lexScript(splat, source).tokens,
  ).flatMap(variablesRead))
    // "{Guard} @x" is the Guard's, not one of this script's, and "my
    // row" is worked out, not a @variable.
    if (!readTheirVariable(name) && !readPropertyVariable(name))
      names.add(
        name.startsWith(SHARED_VARIABLE)
          ? name.slice(SHARED_VARIABLE.length)
          : name,
      );
  return [...names];
}
