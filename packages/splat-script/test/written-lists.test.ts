import assert from "node:assert/strict";
import test from "node:test";

import { SPEC_IDS, SPEC_OWNERS } from "./fixtures/spec-game";
import { playVillage, village } from "./support/village-player";

const starting = (body: string, before = "") =>
  `${before}when I start\n${body}\nend`;

/** What the log has after `when I start` and these steps, as the Baker's. */
const logs = (body: string, before = "", seconds = 1) =>
  playVillage(
    [{ who: "Baker", owner: "person", source: starting(body, before) }],
    seconds,
  ).map(({ text }) => text);

const problems = (source: string) =>
  village
    .parse(source, {
      owner: SPEC_OWNERS.person,
      ids: SPEC_IDS,
      variableTypes: [],
    })
    .problems.map(
      ({ code, line, severity }) => `${severity} ${code} on ${line}`,
    );
const wrong = (body: string) => problems(starting(body));

test("a list in square brackets is a list", () => {
  assert.deepEqual(
    logs(
      [
        '  @v = ["Larry", "Moe"]',
        '  log "@v"',
        "  @n = the number of @v",
        '  log "@n"',
      ].join("\n"),
    ),
    ["Larry and Moe", "2"],
  );
});

test("a list of one, and one of none", () => {
  assert.deepEqual(
    logs(
      [
        '  @v = ["up"]',
        "  @n = the number of @v",
        '  add "down" to @v',
        '  log "@n: @v"',
        "  @none = []",
        "  @m = the number of @none",
        '  log "@m"',
      ].join("\n"),
    ),
    ["1: up and down", "0"],
  );
});

test("a list holds yes and no", () => {
  assert.deepEqual(
    logs(
      [
        "  @flags = [yes, no, yes]",
        "  @n = the number of @flags",
        '  log "@n (@flags.2)"',
        "  add no to @flags",
        "  @n = the number of @flags",
        '  log "@n"',
      ].join("\n"),
    ),
    ["3 no", "4"],
  );
  assert.deepEqual(wrong("  @flags = [yes, no]"), []);
});

test("a list in a list stays a list", () => {
  assert.deepEqual(
    logs(
      [
        "  @map = [[1, 0], [0, 1]]",
        "  @rows = the number of @map",
        '  log "@rows (@map.2.2) (@map.1.2)"',
        "  @a = [1, 2]",
        "  @b = [3, 4]",
        "  @both = [@a, @b]",
        "  @n = the number of @both",
        '  log "@n"',
      ].join("\n"),
    ),
    ["2 1 0", "2"],
  );
});

test("it goes over several lines, with a comma after the last", () => {
  assert.deepEqual(
    logs(
      [
        "  @months = [",
        '    "Jan",  # the first',
        '    "Feb",',
        "",
        '    "Mar",',
        "  ]",
        '  log "@months"',
      ].join("\n"),
    ),
    ["Jan, Feb and Mar"],
  );
});

test("sums, variables and functions in round brackets go in one", () => {
  assert.deepEqual(
    logs(
      [
        "  @a = 2",
        "  @v = [@a + 1, @a, (the bigger of 5, 9)]",
        '  log "@v"',
      ].join("\n"),
    ),
    ["3, 2 and 9"],
  );
});

test("the old list with bare commas reads as it did", () => {
  assert.deepEqual(logs(['  @v = "Larry", "Moe"', '  log "@v"'].join("\n")), [
    "Larry and Moe",
  ]);
});

test("what is wrong in one", () => {
  // One never closed takes the rest of the script, its "end" too: only it
  // is reported.
  assert.deepEqual(wrong('  @v = ["a", "b"'), [
    "error strict.open-written on 2",
  ]);
  assert.deepEqual(wrong('  @v = ["a",, "b"]'), [
    "error written.needs-value on 2",
  ]);
  assert.deepEqual(wrong("  @v = [true, false]"), [
    "error written.yes-no on 2",
  ]);
  assert.deepEqual(wrong('  @v = ["a" "b"]'), ["error written.one-value on 2"]);
  assert.deepEqual(wrong('  @v = ["a", 3]'), ["error list.mixed on 2"]);
  assert.deepEqual(wrong(['  @v = ["a", "b"]', "  @x = @v[2]"].join("\n")), [
    "error list.place-dot on 3",
  ]);
});

test("a list is a side of a check, on one line", () => {
  assert.deepEqual(
    logs(["  if [1, 2] == [1, 2]", '    log "same"', "  end"].join("\n")),
    ["same"],
  );
  assert.deepEqual(
    wrong(
      ["  if [1,", "    2] == [1, 2]", '    log "same"', "  end"].join("\n"),
    ),
    ["error strict.written-one-line on 2"],
  );
  assert.deepEqual(problems('when [1] == [1]\n  log "x"\nend'), [
    "error written.not-here on 1",
  ]);
});

test("at the top of a script it holds what is written out", () => {
  assert.deepEqual(
    logs(
      '  log "@friends (@grid.2.1) (@room.exits)"',
      'my @friends = ["Cooper", "Vix"]\nmy @grid = [\n  [1, 0],\n  [0, 1],\n]\nmy @room = {{ exits: ["up"] }}\n',
    ),
    ["Cooper and Vix 0 up"],
  );
  assert.deepEqual(problems('my @x = [@y, 2]\nwhen I start\n  log "x"\nend'), [
    "error list.setup-written on 1",
  ]);
});

test("add puts a list's values in, and a list of lists takes a list", () => {
  assert.deepEqual(
    logs(
      [
        "  @l = [1, 2]",
        "  @rows = [@l, @l]",
        "  add [3, 4] to @l",
        "  add [5, 6] to @rows",
        "  add yes to @l",
        '  log "@l"',
        '  log "@rows"',
        "  @flags = []",
        "  add yes to @flags",
        "  add no to @flags",
        '  log "@flags"',
      ].join("\n"),
    ),
    [
      "@l holds numbers, and yes is yes or no, so nothing was added",
      "1, 2, 3 and 4",
      "[1, 2], [1, 2] and [5, 6]",
      "yes and no",
    ],
  );
});

test("a list holds at most 1000 values, and is at most 10 deep", () => {
  const many = Array.from({ length: 1200 }, (_one, at) => at).join(", ");
  assert.deepEqual(
    logs(
      [`  @v = [${many}]`, "  @n = the number of @v", '  log "@n"'].join("\n"),
    ),
    ["1000"],
  );
  const deep = (levels: number) =>
    `  @v = ${"[".repeat(levels)}1${"]".repeat(levels)}`;
  assert.deepEqual(wrong(deep(10)), []);
  assert.deepEqual(wrong(deep(11)), ["error written.too-deep on 2"]);
});
