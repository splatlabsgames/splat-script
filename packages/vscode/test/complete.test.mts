import assert from "node:assert/strict";
import test from "node:test";

import { completionsAt, type Completion } from "../src/complete";
import { plainLineEnds } from "../src/language";
import { fileProblems } from "../src/problems";
import {
  CHECKS,
  checkPlaced,
  splat,
  wordPlaced,
  WORDS,
} from "./support/words.mts";

type Sources = Parameters<typeof completionsAt>[4];

/** What is offered where the "|" is. */
function offered(marked: string, sources?: Sources): Completion[] {
  const before = marked.slice(0, marked.indexOf("|")).split("\n");
  return completionsAt(
    splat,
    marked.replace("|", ""),
    before.length - 1,
    before.at(-1)!.length,
    sources,
  );
}

const labels = (marked: string, sources?: Sources) =>
  offered(marked, sources).map((each) => each.label);

/** A snippet with each part as it is filled in at first. */
function filled(snippet: string): string {
  return snippet
    .replace(/\$\{\d+\|((?:\\.|[^\\,|])*)(?:\\.|[^\\|])*\|\}/g, "$1")
    .replace(/\$\{\d+:((?:\\.|[^\\}])*)\}/g, "$1")
    .replace(/\$0/g, "")
    .replace(/\\([\\$},|])/g, "$1");
}

/** A script once something offered at the "|" is picked. */
function picked(marked: string, label: string, sources?: Sources): string {
  const item = offered(marked, sources).find((each) => each.label === label);
  assert.ok(item, `"${label}" is offered`);
  const lines = plainLineEnds(marked.replace("|", "")).split("\n");
  const at = marked.slice(0, marked.indexOf("|")).split("\n").length - 1;
  lines[at] =
    lines[at]!.slice(0, item.start) +
    filled(item.insert) +
    lines[at]!.slice(item.end);
  return lines.join("\n");
}

test("an example as a snippet is still the example", () => {
  for (const word of WORDS) {
    const top = word.kind === "event" || word.kind === "look";
    const item = offered(top ? "|" : "when I start\n  |\nend").find(
      (each) => each.label === word.example,
    );
    assert.ok(item, word.id);
    assert.equal(filled(item.insert).split("\n")[0], word.example);
    assert.deepEqual(
      fileProblems(
        splat,
        wordPlaced(word.id, filled(item.insert).split("\n")[0]!),
      ),
      [],
      word.id,
    );
    assert.ok(item.help?.help, `${word.id} has help`);
  }
});

test("every check is offered after an if, and reads", () => {
  const items = offered("when I start\n  if |\n    jump\n  end\nend");
  for (const check of CHECKS) {
    const label = check.example.replace(/^if /, "");
    const item = items.find((each) => each.label === label);
    assert.ok(item, check.id);
    assert.equal(filled(item.insert), label);
    assert.deepEqual(fileProblems(splat, checkPlaced(filled(item.insert))), []);
  }
});

test("every function of the language's is offered as a value, and reads", () => {
  for (const item of offered("when I start\n  @x = |\nend")) {
    if (item.start !== 7) continue;
    assert.deepEqual(
      fileProblems(splat, `when I start\n  @x = ${filled(item.insert)}\nend`),
      [],
      item.label,
    );
  }
});

test("what is written is replaced from where it starts", () => {
  assert.equal(
    picked("when I start\n  chase the|\nend", "chase the {Hero}"),
    "when I start\n  chase the {Hero}\nend",
  );
  assert.equal(
    picked(
      "when I start\n  if @a > 3 and the {Hero}|\n  end\nend",
      "the {Hero} is near",
    ),
    "when I start\n  if @a > 3 and the {Hero} is near\n  end\nend",
  );
  assert.equal(
    picked('when I start\n  @x = "a" then up|\nend', "upper case"),
    'when I start\n  @x = "a" then upper case\nend',
  );
});

test("a word's choices are picked from a list", () => {
  const look = offered("|").find((each) => each.label === "my look = dark");
  assert.match(look!.insert, /^my look = \$\{1\|dark,.+\|\}$/);
  const item = offered("when I start\n  |\nend").find((each) =>
    each.label.startsWith("give a"),
  );
  assert.match(item!.insert, /"\$\{\d\|[^|]+,[^|]+\|\}"/);
});

test("rules go outside rules, and steps inside", () => {
  const top = labels("|\nwhen I start\n  jump\nend");
  assert.ok(top.includes("when I start"));
  assert.ok(top.includes("learn"));
  assert.ok(!top.includes("jump"));
  const inside = labels("when I start\n  |\nend");
  assert.ok(inside.includes("jump"));
  assert.ok(inside.includes("if"));
  assert.ok(!inside.includes("when I start"));
  assert.ok(!inside.includes("else"));
  assert.ok(!inside.includes("stop repeating"));
  assert.ok(labels("when I start\n  jump\nend\n|").includes("when I start"));
  // Unfinished, as a script is while it is written.
  assert.ok(labels("when I start\n  |").includes("jump"));
  assert.ok(labels("when I start\n  if @a\n    jump\n  |").includes("else"));
  assert.ok(
    labels("when I start\n  repeat\n    if @a\n      |").includes(
      "stop repeating",
    ),
  );
});

test("the shapes offered read once they are filled in", () => {
  for (const [marked, only] of [
    ["|", ["learn"]],
    [
      "when I start\n  @count = 1\n  |\nend",
      [
        "if",
        "repeat",
        "repeat until",
        "repeat for",
        "repeat all",
        "repeat forever",
      ],
    ],
  ] as const)
    for (const label of only) {
      const script = picked(marked, label);
      const errors = fileProblems(splat, script).filter(
        (each) => each.severity === "error",
      );
      assert.deepEqual(errors, [], script);
    }
});

test("the script's own functions, and a library's, are offered", () => {
  const script =
    'import "moves"\n\n# Turns round.\nlearn to dance with @n, @m\n  jump\nend\n\nwhen I start\n  |\nend';
  const sources = (name: string) =>
    name === "moves"
      ? "learn to skip about\n  jump\nend\nsecret learn to hide it\n  jump\nend"
      : undefined;
  const items = offered(script, sources);
  const dance = items.find((each) => each.label === "dance");
  assert.equal(dance?.insert, "dance with ${1:n}, ${2:m}");
  assert.equal(dance?.help?.help, "Turns round.");
  assert.ok(items.some((each) => each.label === "skip about"));
  assert.ok(!items.some((each) => each.label === "hide it"));
});

test("@variables and names in braces are offered where one starts", () => {
  const script = "when I start\n  @count = 1\n  greet the {Old well}\n  ";
  assert.deepEqual(labels(`${script}@|\nend`), ["count"]);
  assert.deepEqual(labels(`${script}@co|\nend`), ["count"]);
  const names = labels(`${script}chase the {|\nend`);
  assert.ok(names.includes("Hero"));
  assert.ok(names.includes("Old well"));
  // The editor has closed the brace, or it hasn't.
  for (const marked of ["{O|}", "{O|"])
    assert.equal(
      picked(`${script}chase the ${marked}\nend`, "Old well"),
      `${script}chase the {Old well}\nend`,
    );
});

test("nothing is offered in a comment or in quotes", () => {
  for (const marked of [
    "# wh|",
    "when I start # |",
    'when I start\n  say "ju|"\nend',
    'when I start\n  say "a \\" @|"\nend',
    'when I start\n  say """\n  ju|\n  """\nend',
  ])
    assert.deepEqual(labels(marked), [], marked);
  assert.ok(labels('when I start\n  say "#"\n  |\nend').length);
});

test("Windows line endings change nothing", () => {
  const script = "when I start\r\n  ju|\r\nend";
  assert.deepEqual(offered(script), offered(script.replace(/\r/g, "")));
});
