import assert from "node:assert/strict";
import test from "node:test";

import {
  SCRIPT_BUILTINS,
  SCRIPT_FILE_BUILTINS,
  SCRIPT_FILTERS,
} from "@splatlabsgames/splat-script";

import { hoverAt } from "../src/hover";
import { helpMarkdown } from "../src/words";
import {
  CHECKS,
  checkPlaced,
  splat,
  wordPlaced,
  WORDS,
} from "./support/words.mts";

type Sources = Parameters<typeof hoverAt>[4];

/** The help on some words in a script, at their first letter, and what it is on. */
function on(source: string, words: string, sources?: Sources) {
  const lines = source.split("\n");
  const line = lines.findIndex((each) => each.includes(words));
  assert.ok(line >= 0, words);
  const found = hoverAt(
    splat,
    source,
    line,
    lines[line]!.indexOf(words),
    sources,
  );
  return (
    found && {
      words: lines[line]!.slice(found.start, found.end),
      help: found.help.map((each) => each.help),
      who: found.help.map((each) => each.who),
    }
  );
}

test("each word's own example shows its help", () => {
  const wrong = WORDS.filter(
    (word) =>
      !on(wordPlaced(word.id, word.example), word.example)?.help.includes(
        word.help,
      ),
  );
  assert.deepEqual(
    wrong.map((word) => word.id),
    [],
  );
});

test("each check's own example shows its help", () => {
  for (const check of CHECKS) {
    if (check.id === "join") continue; // Two checks: each has its own.
    const words = check.example.replace(/^if /, "");
    assert.ok(
      on(checkPlaced(check.example), words)?.help.includes(check.help),
      check.id,
    );
  }
});

test("each of the language's functions shows its help", () => {
  for (const word of [
    ...SCRIPT_BUILTINS,
    ...SCRIPT_FILE_BUILTINS,
    ...SCRIPT_FILTERS,
  ]) {
    const words = word.words
      .filter((each) => !/^(the|a)$/.test(each))
      .join(" ");
    const script = `when I start\n  ${word.example}\nend`;
    const line = word.example.search(
      new RegExp(`(?<!@)\\b${words.split(" ")[0]}\\b`),
    );
    assert.ok(line >= 0, word.id);
    const found = hoverAt(splat, script, 1, 2 + line);
    assert.deepEqual(
      found?.help.map((each) => each.help),
      [word.help],
      word.id,
    );
  }
});

test("a word is all of its line, and says whose it is", () => {
  const script =
    "when I see the {Hero} within 5 blocks # look out\n  chase the {Hero} for 2 seconds\nend";
  assert.equal(
    on(script, "I see")?.words,
    "when I see the {Hero} within 5 blocks",
  );
  assert.match(on(script, "I see")?.who[0] ?? "", /enemies/);
  assert.equal(on(script, "chase")?.words, "chase the {Hero} for 2 seconds");
  assert.equal(on(script, "look out"), undefined);
});

test("words that two kinds of owner have show both", () => {
  const found = on('when I get hit\n  log "x"\nend', "get hit");
  assert.ok(found && found.help.length > 1);
  assert.equal(new Set(found.who).size, found.who.length);
});

test("each check of an if has its own help", () => {
  const script =
    "when I start\n  if @count > 3 and the {Hero} is near\n    jump\n  end\nend";
  assert.equal(on(script, "@count")?.words, "@count > 3");
  assert.equal(on(script, "{Hero}")?.words, "{Hero} is near");
  assert.equal(on(script, "if")?.words, "if");
  assert.equal(on(script, "end")?.words, "end");
});

test("a function shows its learn line and the comment above it", () => {
  const script =
    'import "moves"\n\n# Not this.\n\n# Turns round\n# and round.\nlearn to dance with @n\n  jump\nend\n\nwhen I start\n  dance with 3\n  skip about\nend';
  const sources = (name: string) =>
    name === "moves" ? "learn to skip about\n  jump\nend" : undefined;
  const lines = script.split("\n");
  const at = lines.indexOf("  dance with 3");
  const found = hoverAt(splat, script, at, 3, sources);
  assert.deepEqual(found, {
    start: 2,
    end: 7,
    help: [
      {
        example: "learn to dance with @n",
        written: [],
        help: "Turns round\nand round.",
      },
    ],
  });
  assert.deepEqual(on(script, "skip about", sources)?.help, [
    "From the library “moves”.",
  ]);
});

test("where there is nothing to say, nothing is said", () => {
  for (const [script, line, character] of [
    ["", 0, 0],
    ["\n\n", 1, 0],
    ["# note", 0, 3],
    ["when I start\n  juggle\nend", 1, 4],
    ["when I start\n  jump\nend", 9, 0],
    ["when I start\n  jump\nend", 1, 0],
  ] as const)
    assert.equal(hoverAt(splat, script, line, character), undefined, script);
});

test("Windows line endings and emoji don't move the help", () => {
  const script = 'when I start\n  log "😀"\n  jump\nend';
  assert.deepEqual(
    hoverAt(splat, script.replace(/\n/g, "\r\n"), 2, 3),
    hoverAt(splat, script, 2, 3),
  );
});

test("help is plain words in Markdown", () => {
  const markdown = helpMarkdown({
    example: "chase the {Hero}",
    written: ["chase ‹id›"],
    help: "Go after *it*.",
    who: "enemies",
  });
  assert.equal(
    markdown,
    "```splatscript\nchase the {Hero}\n```\n\nGo after \\*it\\*.\n\nWritten: `chase ‹id›`\n\nFor enemies.",
  );
});
