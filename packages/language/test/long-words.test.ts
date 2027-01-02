import assert from "node:assert/strict";
import test from "node:test";

import {
  blockSegments,
  blocksToScript,
  createSplatScript,
  formatScript,
  scriptLongQuotes,
  scriptMaskedLines,
  scriptRoles,
  scriptTestLines,
  scriptToBlocks,
  wordsToBlocks,
  type ScriptBlock,
} from "../src/index";
import { SPEC_GAME, SPEC_IDS, SPEC_OWNERS } from "./fixtures/spec-game";
import { playVillage, village } from "./support/village-player";

// Words between """ marks, which can go over several lines.

const Q = '"""';
const owner = SPEC_OWNERS.person;

const starting = (...steps: string[]) =>
  ["when I start", ...steps, "end"].join("\n");

/** What the log has after this script has started, as the Baker's. */
const logged = (source: string) =>
  playVillage([{ who: "Baker", owner: "person", source }], 1).map(
    ({ text }) => text,
  );

const problems = (source: string, splat = village) =>
  splat
    .parse(source, { owner, ids: SPEC_IDS, variableTypes: [] })
    .problems.map(
      ({ code, line, severity }) => `${severity} ${code} on ${line}`,
    );

/** The words a script gives @words, whatever their length. */
const words = (...steps: string[]) => {
  const parsed = village.parse(starting(...steps), {
    owner,
    ids: SPEC_IDS,
    variableTypes: [],
  });
  const step = parsed.rules[0]?.body[0];
  assert.deepEqual(parsed.problems, []);
  assert.ok(step && step.type === "command", "a step");
  return step.args.text;
};

test("words between the marks can hold quote marks, on one line", () => {
  assert.deepEqual(logged(starting(`  log ${Q}She said "hi".${Q}`)), [
    'She said "hi".',
  ]);
  // A quote mark right before the closing mark is one of the words.
  assert.deepEqual(
    logged(starting(`  log ${Q}"hi"${Q}`, `  log ${Q}a""b${Q}`)),
    ['"hi"', 'a""b'],
  );
  // On one line, the spaces just inside the marks are as in plain quotes:
  // left out, and kept for a function given its values with commas.
  assert.deepEqual(logged(starting(`  log ${Q} two ${Q}`)), ["two"]);
  assert.deepEqual(
    logged(
      starting(
        `  @parts = split "a b", ${Q} ${Q}`,
        `  @line = join @parts, ${Q} + ${Q}`,
        '  log "@line"',
      ),
    ),
    ["a + b"],
  );
});

test("words go over several lines, without the line breaks at their ends", () => {
  assert.equal(
    words(`  log ${Q}`, "    One.", "    Two.", `    ${Q}`),
    "One.\nTwo.",
  );
  assert.equal(words(`  log ${Q}One.`, `Two.${Q}`), "One.\nTwo.");
  // Only one line break is left out at each end.
  assert.equal(words(`  log ${Q}`, "", "    One.", "", `    ${Q}`), "\nOne.\n");
});

test("the spaces all their lines start with are left out", () => {
  assert.equal(
    words(`  log ${Q}`, "      One.", "        Two.", "      Three.", `  ${Q}`),
    "One.\n  Two.\nThree.",
  );
  // An empty line has no say in it, and stays.
  assert.equal(
    words(`  log ${Q}`, "    One.", "", "    Two.", `    ${Q}`),
    "One.\n\nTwo.",
  );
  // What follows the opening mark on its line is as it is written.
  assert.equal(words(`  log ${Q}One.`, `    Two.${Q}`), "One.\nTwo.");
});

test("spaces at the end of their lines are left out", () => {
  assert.equal(
    words(`  log ${Q}`, "    One.   ", "    Two.\t", `    ${Q}`),
    "One.\nTwo.",
  );
});

test("a # and a line of code in them are words", () => {
  const source = starting(
    `  log ${Q}`,
    "    # not a note",
    "    when I start",
    "    end # still words",
    `    ${Q} # a note`,
    '  log "after"',
  );
  assert.deepEqual(problems(source), []);
  assert.deepEqual(logged(source), [
    "# not a note\nwhen I start\nend # still words",
    "after",
  ]);
  // A mark in a note opens nothing.
  assert.deepEqual(
    logged(starting(`  # ${Q} in a note`, `  log "one" # ${Q}`)),
    ["one"],
  );
});

test("@names, code in brackets and the backslash work in them", () => {
  assert.deepEqual(
    logged(
      starting(
        '  @name = "Rosa"',
        `  log ${Q}`,
        "    Hi @name,",
        "    (@name then upper case) for \\@name",
        `    ${Q}`,
      ),
    ),
    ["Hi Rosa,\nROSA for @name"],
  );
});

test("they are a value wherever words in quotes are", () => {
  assert.deepEqual(
    logged(
      starting(
        `  @poem = ${Q}`,
        "    roses",
        "    violets",
        `    ${Q}`,
        "  @loud = @poem then upper case",
        '  log "@loud"',
        `  @padded = pad left ${Q}a`,
        `b${Q}, 5, "."`,
        '  log "@padded"',
        `  if @poem == ${Q}`,
        "      roses",
        "      violets",
        `      ${Q}`,
        '    log "same"',
        "  end",
      ),
    ),
    ["ROSES\nVIOLETS", "..a\nb", "same"],
  );
});

test("words that are never closed are one error, on their first line", () => {
  const source = starting(`  log ${Q}`, "    One.", '  log "two"');
  assert.deepEqual(problems(source), ["error strict.open-long-quote on 2"]);
  assert.deepEqual(logged(source), []);
  // Format leaves it be.
  assert.equal(formatScript(village, source, owner), source);
  // Without the strict check, the reader says the same.
  assert.deepEqual(
    village.lex(source).problems.map(({ code, line }) => `${code} on ${line}`),
    ["lex.open-long-quote on 2"],
  );
});

test("a trigger's name and a file's name stay on one line", () => {
  assert.deepEqual(
    problems(
      [
        "when I start",
        `  broadcast ${Q}a`,
        `  b${Q}`,
        "end",
        `when ${Q}a`,
        `b${Q}`,
        '  log "heard"',
        "end",
      ].join("\n"),
    ),
    [
      "error broadcast.name-one-line on 2",
      "error broadcast.name-one-line on 5",
    ],
  );
  const named = [
    "when I start",
    `  broadcast ${Q}alarm${Q}`,
    "end",
    `when ${Q}alarm${Q}`,
    '  log "heard"',
    "end",
  ].join("\n");
  assert.deepEqual(problems(named), []);
  assert.deepEqual(logged(named), ["heard"]);
  const filing = createSplatScript(SPEC_GAME, { features: ["files"] });
  assert.deepEqual(
    problems(starting(`  @a = the text of ${Q}a`, `.txt${Q}`), filing),
    ["error file.bad-name on 2"],
  );
  assert.deepEqual(
    problems(starting(`  @a = the text of ${Q}a.txt${Q}`), filing),
    [],
  );
});

test("their letters count toward what a value can hold", () => {
  const line = "x".repeat(99);
  const source = starting(
    `  @big = ${Q}`,
    ...Array.from({ length: 11 }, () => line),
    Q,
  );
  assert.deepEqual(problems(source), ["warning value.too-long on 2"]);
});

test("Format moves their lines together, and they say what they said", () => {
  const source = starting(
    `log ${Q}`,
    " One.",
    "   Two.",
    "",
    ` ${Q}, "more"`,
    '      log "after"',
  );
  const formatted = formatScript(village, source, owner);
  assert.equal(
    formatted,
    starting(
      `  log ${Q}`,
      "    One.",
      "      Two.",
      "",
      `    ${Q}, "more"`,
      '  log "after"',
    ),
  );
  assert.equal(formatScript(village, formatted, owner), formatted);
  const said = (script: string) =>
    village.lex(script).tokens.find((token) => token.type === "text");
  assert.equal(
    (said(formatted) as { value: string }).value,
    (said(source) as { value: string }).value,
  );
  // Spaces inside them aren't tidied, and code around them is.
  const tidy = starting(
    `  log   ${Q}a   b${Q}`,
    `  log ${Q}`,
    "    a   b",
    `    ${Q}`,
  );
  assert.equal(
    formatScript(village, tidy, owner),
    starting(`  log ${Q}a   b${Q}`, `  log ${Q}`, "    a   b", `    ${Q}`),
  );
});

test("the blocks view keeps them, and gives them no slot", () => {
  const source = starting(
    `  log ${Q}`,
    "    One.",
    "",
    "      Two.",
    `    ${Q}`,
    '  log "short"',
  );
  const { blocks } = scriptToBlocks(village, source, owner);
  assert.equal(blocksToScript({ blocks, trailing: [] }), source);
  const rule = blocks[0] as Extract<ScriptBlock, { kind: "rule" }>;
  const [long, short] = rule.body as Extract<ScriptBlock, { kind: "step" }>[];
  assert.deepEqual(
    blockSegments(village, long!.line, long!.word).segments.map(
      ({ type }) => type,
    ),
    ["words"],
  );
  assert.deepEqual(
    blockSegments(village, short!.line, short!.word).segments.map(
      ({ type }) => type,
    ),
    ["words", "text"],
  );
  // Pasted words keep an empty line that is inside them.
  const pasted = wordsToBlocks(
    village,
    [`log ${Q}`, "One.", "", "Two.", Q, "", 'log "short"'].join("\n"),
    owner,
  );
  assert.equal(pasted.length, 2);
  assert.equal(
    (pasted[0] as Extract<ScriptBlock, { kind: "step" }>).line.raw,
    [`log ${Q}`, "One.", "", "Two.", Q].join("\n"),
  );
});

test("a line inside them is colored as words", () => {
  const source = starting(`  log ${Q}`, "    Hi @name # x", `    ${Q} # note`);
  const roles = scriptRoles(village, source);
  const runs = (line: number) => [...new Set(roles[line]!)];
  assert.deepEqual(runs(1), ["plain", "log", "text"]);
  assert.deepEqual(runs(2), ["text", "variable"]);
  assert.deepEqual(runs(3), ["text", "plain", "comment"]);
});

test("what reads a script line by line is told where they are", () => {
  const lines = [`say ${Q}a # b`, "when I start", `end${Q}, "x" # c`, "end"];
  const quotes = scriptLongQuotes(lines);
  assert.deepEqual(
    quotes.map((line) => line.map(({ start, end }) => [start, end])),
    [[[4, 12]], [[0, 12]], [[0, 6]], []],
  );
  const masked = scriptMaskedLines(lines);
  assert.deepEqual(
    masked.map((line) => line.length),
    lines.map((line) => line.length),
  );
  assert.deepEqual(masked, [
    'say "      "',
    "            ",
    '      , "x" # c',
    "end",
  ]);
});

test("a test's name can be between the marks, on one line", () => {
  const named = starting(
    `  test ${Q}The "big" door is open${Q} if 1 == 1`,
    `  log ${Q}`,
    "    test if 2 == 2",
    `    ${Q}`,
  );
  assert.deepEqual(problems(named), []);
  assert.deepEqual(scriptTestLines(named), [
    { line: 2, text: 'The "big" door is open' },
  ]);
  const step = village.parse(named, { owner, ids: SPEC_IDS }).rules[0]?.body[0];
  assert.equal(
    step?.type === "command" ? step.args.text : "",
    'The "big" door is open',
  );
  assert.deepEqual(
    problems(starting(`  test ${Q}The door`, `  is open${Q} if 1 == 1`)),
    ["error test.name-one-line on 2"],
  );
});
