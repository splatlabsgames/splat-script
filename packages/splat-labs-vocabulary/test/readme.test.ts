import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import type { ParsedScript, ScriptProblem } from "@splatlabsgames/splat-script";

import { runReadme } from "../../splat-script/test/support/readme";

// The README's code is run, so what it shows is what happens (the smoke
// check runs the same program against the packages as npm gets them).

const HERE = path.dirname(fileURLToPath(import.meta.url));

test("the README's code does what the README says", async () => {
  const made = (await runReadme(
    path.join(HERE, "../README.md"),
    {
      "@splatlabsgames/splat-script": path.join(
        HERE,
        "../../splat-script/src/index.ts",
      ),
      "@splatlabsgames/splat-labs-vocabulary": path.join(
        HERE,
        "../src/index.ts",
      ),
    },
    ["read", "tidy", "forVillager", "forEnemy", "boxerNotes", "words"],
  )) as {
    read: ParsedScript;
    tidy: string;
    forVillager: ScriptProblem[];
    forEnemy: string;
    boxerNotes: ScriptProblem[];
    words: string[];
  };

  assert.deepEqual(
    made.read.problems.map(({ line, start, end, severity, code, message }) => ({
      line,
      start,
      end,
      severity,
      code,
      message,
    })),
    [
      {
        line: 5,
        start: 10,
        end: 19,
        severity: "warning",
        code: "amount.a-lot",
        message: "30 blocks is a lot. I'll use 12 blocks.",
      },
    ],
  );
  assert.deepEqual(made.read.rules[0]?.event, {
    word: "see_hero",
    args: {},
    line: 1,
  });
  assert.deepEqual(made.read.rules[0]?.body[3], {
    type: "command",
    word: "jump_direction",
    args: { choice: "left", blocks: 12 },
    line: 5,
  });
  assert.equal(
    made.tidy,
    [
      "when I see the {Hero}",
      '  say "Stop right there!"',
      "  chase the {Hero}",
      "",
      "  wait 2 seconds",
      "",
      "  jump left 30 blocks",
      "end",
    ].join("\n"),
  );
  assert.deepEqual(made.forVillager, []);
  assert.equal(
    made.forEnemy,
    '"when the {Hero} talks to me" is for villagers, not enemies.',
  );
  assert.deepEqual(made.boxerNotes, []);
  assert.deepEqual(made.words.slice(0, 2), ['when "alarm"', "when I start"]);
  assert.ok(made.words.includes("when the {Hero} talks to me"));
});
