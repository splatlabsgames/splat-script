import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import type {
  ParsedScript,
  ScriptOwner,
  ScriptPartRole,
  SplatScript,
} from "../src/index";

import { runReadme } from "./support/readme";

// The README's code is run, so what it shows a host is what happens (the
// smoke check runs the same program against the package as npm gets it).

const HERE = path.dirname(fileURLToPath(import.meta.url));

test("the README's code does what the README says", async () => {
  const made = (await runReadme(
    path.join(HERE, "../README.md"),
    {
      "@splatlabsgames/splat-script": path.join(HERE, "../src/index.ts"),
      "@splatlabsgames/splat-script/player": path.join(
        HERE,
        "../src/player/index.ts",
      ),
      "@splatlabsgames/splat-script/migration": path.join(
        HERE,
        "../src/migration/index.ts",
      ),
    },
    [
      "read",
      "tidy",
      "colors",
      "examples",
      "politeNote",
      "ceiling",
      "carefulNote",
      "same",
      "happened",
      "robots",
      "cast",
      "again",
      "yardLog",
      "left",
      "lost",
      "opening",
      "screenLog",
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
    happened: string[];
    robots: SplatScript;
    cast: { source: string; owner: ScriptOwner }[];
    again: { tick: number };
    yardLog: string[];
    left: unknown;
    lost: string;
    opening: unknown;
    screenLog: string[];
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
      "  if my battery < 20",
      "    roll to the {Dock}",
      "  end",
      "  lift 2 metres",
      "  rol back 1 metre",
      "end",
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
  for (const { source, owner } of made.cast)
    assert.deepEqual(made.robots.parse(source, { owner }).problems, []);
  assert.deepEqual(made.happened, [
    "0s Rosie roll 3",
    "3.05s Lou lift 2",
    "{Lou} says: Going to charge",
    "{Lou} says: Charging",
    "4.5s Rosie roll -3",
  ]);
  assert.equal(made.again.tick, 200);
  assert.deepEqual(made.opening, {
    columns: 16,
    rows: 12,
    title: "Warehouse",
  });
  assert.deepEqual(made.screenLog, ["my width is 640"]);
  assert.deepEqual(made.yardLog, [
    "Back gate is shut, so I go by the other one",
  ]);
  assert.deepEqual(made.left, {
    steps: ["roll", "roll_to_dock", "lift"],
    checks: [],
    properties: ["battery"],
  });
  assert.equal(
    made.lost,
    "Nothing in this game is called {Lu}. Did you mean {Lou}?",
  );
});
