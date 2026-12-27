import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import type { ParsedScript, ScriptPartRole } from "../src/index";

import { runReadme } from "./support/readme";

// The README's code is run, so what it shows a host is what happens (the
// smoke check runs the same program against the package as npm gets it).

const HERE = path.dirname(fileURLToPath(import.meta.url));

test("the README's code does what the README says", async () => {
  const made = (await runReadme(
    path.join(HERE, "../README.md"),
    { "@splatlabsgames/splat-script": path.join(HERE, "../src/index.ts") },
    [
      "read",
      "tidy",
      "colors",
      "examples",
      "politeNote",
      "ceiling",
      "carefulNote",
      "same",
    ],
  )) as {
    read: ParsedScript;
    tidy: string;
    colors: ScriptPartRole[][];
    examples: string[];
    politeNote: string;
    ceiling: string;
    carefulNote: string;
    same: boolean;
  };

  assert.deepEqual(
    made.read.problems.map((problem) => [
      problem.line,
      problem.code,
      problem.message,
    ]),
    [
      [6, "word.wrong-owner", '"lift 2 metres" is for lifters, not rollers.'],
      [7, "phrase.read-as", 'I read "rol" as "roll".'],
    ],
  );
  assert.equal(made.read.problems[1]?.suggestion, "roll back 1 metre");
  assert.deepEqual(made.read.rules[0]?.event, {
    word: "when_power_on",
    args: {},
    line: 1,
  });
  assert.deepEqual(made.read.rules[0]?.body[0], {
    type: "command",
    word: "roll",
    args: { choice: "forward", metres: 3 },
    line: 2,
  });
  assert.equal(
    made.tidy,
    [
      "when I power on",
      "  roll forward 3 metres",
      "",
      "  if my battery is under 20",
      "    roll to the {Dock}",
      "  end",
      "  lift 2 metres",
      "  rol back 1 metre",
    ].join("\n"),
  );
  assert.deepEqual(made.colors[1]?.slice(2, 6), [
    "step",
    "step",
    "step",
    "step",
  ]);
  assert.equal(made.examples[0], 'when "alarm"');
  assert.deepEqual(made.examples.slice(-2), [
    "roll forward 3 metres",
    "roll to the {Dock}",
  ]);
  assert.equal(made.politeNote, 'Did you mean "roll"? I read it that way.');
  assert.equal(made.ceiling, "The ceiling is 3 metres up.");
  assert.equal(made.carefulNote, "The ceiling is 3 metres up. Lift less.");
  assert.equal(made.same, true);
});
